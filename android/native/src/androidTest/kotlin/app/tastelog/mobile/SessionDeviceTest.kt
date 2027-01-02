package app.tastelog.mobile

import android.content.pm.ApplicationInfo
import androidx.activity.ComponentActivity
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.IOException
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SessionDeviceTest {
    @get:Rule val ui = createAndroidComposeRule<ComponentActivity>()

    @Test fun offlineEditorRestoresAndKeepsAConflictingDraftUntilExplicitDiscard() {
        val app = ui.activity.application
        assumeTrue(app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        val key = UUID.randomUUID()
        val store = DeviceSessions(app, key)
        val vault = Vault(app, key.toString())
        val server = Demo().snapshot()
        val site = "https://offline.fixture.invalid"
        val connected = AtomicBoolean(true)
        val writes = AtomicInteger(0)
        val http = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            assertEquals("offline.fixture.invalid", request.url.host)
            if (!connected.get()) throw IOException("Simulated loss of connection")
            val response = Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
                .code(200).message("Fixture")
            val json = when (request.method + " " + request.url.encodedPath) {
                "POST /api/library/auth" -> {
                    response.header("Set-Cookie","sb-local-auth-token=fixture; Path=/; Secure; HttpOnly; Max-Age=3600")
                    """{"success":true}"""
                }
                "GET /api/library" -> server.toString()
                "DELETE /api/library/auth" -> """{"success":true}"""
                else -> {
                    writes.incrementAndGet()
                    error("Conflicting change must never be sent")
                }
            }
            response.body(json.toResponseBody("application/json".toMediaType())).build()
        }.build()
        fun reopen() = ui.runOnUiThread { Session(app, vault) { Transport(store, http) }.also { it.restore() } }
        fun waitFor(vm: Session) = ui.waitUntil(15_000) { !vm.busy && !vm.restoring }
        try {
            val original = reopen()
            waitFor(original)
            ui.runOnUiThread { original.login(site, "test@fixture.invalid", "synthetic") }
            waitFor(original)
            val item = original.data!!.titles.first()
            connected.set(false)
            ui.runOnUiThread {
                original.open(Editor.Edit(item))
                original.submit(editCommand(item,"paused",null,false,"Phone notes",1,0,null,null))
            }
            waitFor(original)
            assertEquals(1, original.unsent)
            assertTrue(original.offline)
            vault.deactivate()
            val resumed = reopen()
            waitFor(resumed)
            assertEquals("Phone notes",resumed.data!!.titles.single { it.id == item.id }.notes)
            assertEquals(1,resumed.unsent)
            server.put("revision",server.getLong("revision")+1)
            server.getJSONObject("state").getJSONArray("records").objects()
                .first { it.getString("workId") == item.id }.put("notes","PC notes")
            connected.set(true)
            ui.runOnUiThread { resumed.refresh() }
            waitFor(resumed)
            assertTrue(resumed.conflict && resumed.blocked)
            ui.setContent { MaterialTheme(colorScheme=Scheme) { SyncBar(resumed) } }
            ui.onNodeWithText("Review").performClick()
            ui.onNodeWithText("Edit · " + item.title).assertExists()
            ui.onNodeWithText("Check and retry").performClick()
            waitFor(resumed)
            assertEquals(0,writes.get())
            assertEquals(1,resumed.unsent)
            ui.onNodeWithText("Review").performClick()
            ui.onNodeWithText("Use server copy…").performScrollTo().performClick()
            ui.onNodeWithText("Discard and reload").performClick()
            waitFor(resumed)
            assertEquals("PC notes",resumed.data!!.titles.single { it.id == item.id }.notes)
            assertEquals(0,resumed.unsent)
            ui.runOnUiThread { resumed.leave() }
            waitFor(resumed)
            assertNull(vault.read(site))
            assertNull(store.read())
        } finally {
            store.clear()
            vault.clear()
        }
    }
}
