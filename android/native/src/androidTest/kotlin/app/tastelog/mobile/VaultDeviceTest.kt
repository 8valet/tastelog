package app.tastelog.mobile

import android.content.pm.ApplicationInfo
import android.database.sqlite.SQLiteDatabase
import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.io.IOException
import java.security.KeyStore
import java.util.UUID
import kotlin.random.Random
import okhttp3.Dns
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class VaultDeviceTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val name = UUID.randomUUID().toString()
    private val vault = Vault(context, name)
    private val path = File(context.noBackupFilesDir, "private-$name.db")
    private val origin = "https://owner.fixture.invalid:9443"
    private val other = "https://owner.fixture.invalid:9444"

    @Before fun syntheticOnly() {
        assumeTrue(context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        assumeTrue(vault.active == null)
    }

    @After fun cleanup() = vault.clear()

    @Test fun multiPageLibraryAndPendingEditsRemainAtomicAndPrivate() {
        assertNull(vault.pendingOrigin())
        val noise = Base64.encodeToString(Random(77).nextBytes(2_300_000), Base64.NO_WRAP)
        val doc = JSONObject().put("fixture", noise)
            .put("pending", JSONArray().put(JSONObject().put("note", "fictional pending note")))
        vault.write(origin, doc)
        val reopened = Vault(context, name)
        assertEquals(origin, reopened.pendingOrigin())
        assertNull(reopened.read(other))
        assertEquals(noise, reopened.read(origin)!!.getString("fixture"))
        assertTrue(path.length() > 2 * 1024 * 1024)
        val ciphertext = path.readBytes().decodeToString()
        assertFalse(ciphertext.contains("owner.fixture"))
        assertFalse(ciphertext.contains("fictional pending note"))

        // Abort after writing the pending flag but before the new document can be committed.
        SQLiteDatabase.openOrCreateDatabase(path, null).use { db ->
            db.execSQL("""CREATE TRIGGER fail_write BEFORE INSERT ON pages
                WHEN NEW.id LIKE 'doc-%' BEGIN SELECT RAISE(ABORT,'fixture'); END""")
        }
        assertTrue(runCatching { vault.write(origin, JSONObject()) }.isFailure)
        assertEquals(origin, reopened.pendingOrigin())
        assertEquals(1, reopened.read(origin)!!.getJSONArray("pending").length())
        SQLiteDatabase.openOrCreateDatabase(path, null).use { db ->
            db.execSQL("DROP TRIGGER fail_write")
            db.execSQL("DELETE FROM pages WHERE id LIKE 'doc-%' AND part=1")
        }
        assertTrue(runCatching { reopened.read(origin) }.isFailure)
        vault.write(origin, JSONObject().put("pending", JSONArray()))
        assertNull(vault.pendingOrigin())
        vault.clear()
        assertFalse(path.exists())
        val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        assertFalse(keys.containsAlias("tastelog-mobile-vault-v1-$name"))
        assertNull(reopened.read(origin))
    }

    @Test fun artworkIsRestrictedEncryptedAndSeparatedAcrossSessions() {
        val url = "https://image.tmdb.org/fixture/synthetic-image"
        val body = "synthetic encrypted artwork".toByteArray()
        var calls = 0
        fun load(path: String): ByteArray {
            val client = OkHttpClient.Builder()
                .dns(object : Dns {
                    override fun lookup(hostname: String) = error("No network permitted")
                })
                .addInterceptor(checkNotNull(vault.active))
                .addInterceptor { chain ->
                    calls++
                    val request = chain.request()
                    assertNull(request.header("Cookie"))
                    Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
                        .code(200).message("Fixture")
                        .header("Cache-Control", if (path.endsWith("/private")) "no-store" else "public")
                        .body(body.toResponseBody("image/png".toMediaType())).build()
                }.build()
            return client.newCall(Request.Builder().url(path).build()).execute().use { it.body!!.bytes() }
        }
        vault.activate(origin)
        assertArrayEquals(body, load(url))
        assertFalse(path.readBytes().decodeToString().contains("synthetic encrypted artwork"))
        vault.deactivate()
        vault.activate(origin)
        assertArrayEquals(body, load(url))
        assertEquals(1, calls)
        vault.activate(other)
        assertArrayEquals(body, load(url))
        assertEquals(2, calls)
        assertArrayEquals(body, load("$url/private"))
        assertArrayEquals(body, load("$url/private"))
        assertEquals(4, calls)
        for (bad in listOf("http://image.tmdb.org/x", "https://image.tmdb.org.fixture.invalid/x",
            "https://image.tmdb.org:9443/x", "https://test@image.tmdb.org/x")) {
            assertTrue(runCatching { load(bad) }.exceptionOrNull() is IOException)
        }
        assertEquals(4, calls)
        val stale = checkNotNull(vault.active)
        vault.rememberCover(stale, "oversized", ByteArray(Vault.MAX_COVER + 1))
        assertNull(vault.cover(stale, "oversized"))
        vault.clear()
        vault.rememberCover(stale, url, body)
        assertFalse(path.exists())
    }
}
