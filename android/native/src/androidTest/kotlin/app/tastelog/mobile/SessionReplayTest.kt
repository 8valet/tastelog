package app.tastelog.mobile

import android.content.pm.ApplicationInfo
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.IOException
import java.security.KeyStore
import java.util.UUID
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Disposable emulator only. Every request terminates in this fixture before DNS. */
@RunWith(AndroidJUnit4::class)
class SessionReplayTest {
    @get:Rule val ui = createAndroidComposeRule<ComponentActivity>()
    private val app get() = ui.activity.application
    private val key = UUID.randomUUID()
    private val origin = "https://replay.fixture.invalid"
    private val work = "manual:paper-lake"
    private val server = Demo()
    private val receipts = linkedMapOf<String, String>()
    private lateinit var vault: Vault
    private lateinit var vm: Session
    @Volatile private var connected = true
    @Volatile private var expired = false

    private val http = OkHttpClient.Builder().addInterceptor { chain ->
        val request = chain.request()
        assertEquals("replay.fixture.invalid", request.url.host)
        if (!connected) throw IOException("Fixture offline")
        val response = Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
            .code(200).message("Synthetic owner")
        val action = request.method + " " + request.url.encodedPath
        if (action != "POST /api/library/auth") assertEquals("sb-replay-auth-token=test", request.header("Cookie"))
        val body = when (action) {
            "POST /api/library/auth" -> {
                response.header("Set-Cookie", "sb-replay-auth-token=test; Path=/; Secure; HttpOnly; Max-Age=3600")
                jsonObject("success" to true)
            }
            "GET /api/library" -> if (expired) jsonObject("owner" to false) else server.snapshot().apply {
                getJSONObject("state").put("applied", JSONArray(receipts.keys.toList()))
            }
            "POST /api/library" -> {
                val buffer = Buffer()
                requireNotNull(request.body).writeTo(buffer)
                val envelope = JSONObject(buffer.readUtf8())
                val id = envelope.getString("requestId")
                val command = envelope.getJSONObject("command")
                assertEquals(server.snapshot().getLong("revision"), envelope.getLong("revision"))
                assertFalse("Repeated write", receipts.containsKey(id))
                server.save(command)
                receipts[id] = command.getString("op")
                // Simulate a committed diary entry whose acknowledgment never arrives.
                if (command.getString("op") == "log") throw IOException("Dropped reply")
                jsonObject("owner" to true, "revision" to server.snapshot().getLong("revision"))
            }
            else -> error("Unexpected fixture operation")
        }
        response.body(body.toString().toResponseBody("application/json".toMediaType())).build()
    }.build()

    private fun perform(action: Session.() -> Unit) {
        ui.runOnUiThread { vm.action() }
        ui.waitUntil(15_000) { !vm.busy && !vm.restoring }
    }

    private fun reopen() {
        if (::vault.isInitialized) vault.deactivate()
        val application = app
        vault = Vault(application, key.toString())
        vm = ui.runOnUiThread { Session(application, vault) { Transport(DeviceSessions(application, key), http) } }
        perform { restore() }
    }

    @Before fun signedInThenDisconnected() {
        assumeTrue(app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        reopen()
        perform { login(this@SessionReplayTest.origin, "owner@fixture.invalid", "synthetic") }
        assertNotNull(vm.data)
        connected = false
        queue(Editor.Add, addCommand("books", "Paper Lake", 2024, "A. Test", "backlog", work))
    }

    @After fun clearFixture() {
        if (!::vault.isInitialized) return
        vault.clear()
        DeviceSessions(app, key).clear()
        KeyStore.getInstance("AndroidKeyStore").apply {
            load(null)
            deleteEntry("tastelog-mobile-session-v1-$key")
        }
    }

    private fun queue(editor: Editor, command: JSONObject) {
        val count = vm.unsent
        perform {
            open(editor)
            submit(command)
        }
        assertNull(vm.editor)
        assertTrue(vm.offline)
        assertEquals(count + 1, vm.unsent)
    }

    private fun book() = requireNotNull(vm.data).titles.single { it.id == work }

    private fun assertChanges() {
        val library = requireNotNull(vm.data)
        assertEquals("private", book().visibility)
        assertEquals("Reached the shore", book().notes)
        assertEquals(23.0, requireNotNull(book().position), 0.0)
        assertEquals("private", library.entries.single { it.id == "event:lake" }.visibility)
        val list = library.lists.single { it.id == "list:lake" }
        assertEquals(listOf(work), list.workIds)
        assertEquals("private", list.visibility)
    }

    @Test fun fivePrivateEditsSurviveReopenAndLostDiaryReply() {
        val base = requireNotNull(vm.data).revision
        queue(Editor.Edit(book()), editCommand(book(), "active", 4.0, true, "Reached the shore", 1, 0, null, null))
        queue(Editor.Reading(book()), readingCommand(book(), 23.0))
        queue(Editor.Log(book()), logCommand(book(), "2026-04-02", 4.0, "Private", id = "event:lake"))
        queue(Editor.EditList(null), listCommand(Shelf("list:lake", "Lake books", "", listOf(work))))
        val requests = OfflineCopy.restore(requireNotNull(vault.read(origin))).pending.map { it.id }
        assertEquals(5, requests.distinct().size)
        reopen()
        assertTrue(vm.offline)
        assertEquals(5, vm.unsent)
        assertTrue(receipts.isEmpty())
        assertChanges()

        connected = true
        perform { returned() }
        assertTrue(vm.offline)
        assertEquals(requests.take(4), receipts.keys.toList())
        assertEquals(origin, vault.pendingOrigin())
        reopen()
        assertEquals(requests, receipts.keys.toList())
        assertEquals(listOf("save","edit","reading-progress","log","list"), receipts.values.toList())
        assertEquals(base + 5, requireNotNull(vm.data).revision)
        assertEquals(0, vm.unsent)
        assertFalse(vm.offline || vm.blocked)
        assertNull(vault.pendingOrigin())
        assertChanges()

        connected = false
        reopen()
        assertTrue(vm.offline)
        assertEquals(0, vm.unsent)
        assertChanges()
    }

    @Test fun visitorReplyHidesCachedLibraryAndRecoveryRequiresOriginalOwnerOrigin() {
        connected = true
        expired = true
        perform { returned() }
        assertNull(vm.data)
        assertNull(vm.origin)
        assertNull(vm.artwork)
        assertNull(DeviceSessions(app, key).read())
        assertEquals(origin, vault.pendingOrigin())

        reopen()
        assertNull(vm.data)
        assertEquals(origin, vm.recovery)
        perform { login("https://other.fixture.invalid", "owner@fixture.invalid", "synthetic") }
        assertNull(vm.data)
        assertNull(vm.origin)
        assertEquals(origin, vault.pendingOrigin())

        expired = false
        perform { login(this@SessionReplayTest.origin, "owner@fixture.invalid", "synthetic") }
        assertTrue(vm.blocked)
        assertEquals(1, vm.unsent)
        assertTrue(receipts.isEmpty())
        perform { resolve(useServer = false) }
        assertEquals(listOf("save"), receipts.values.toList())
        assertEquals("private", book().visibility)
        assertEquals(0, vm.unsent)
        assertNull(vault.pendingOrigin())
    }
}
