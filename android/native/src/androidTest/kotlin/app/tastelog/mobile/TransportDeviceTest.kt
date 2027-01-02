package app.tastelog.mobile

import android.content.pm.ApplicationInfo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.KeyStore
import java.util.UUID
import kotlinx.coroutines.runBlocking
import okhttp3.Dns
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class TransportDeviceTest {
    @Test fun encryptedSessionSurvivesReopeningAndIsRemovedOnSignOut() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assumeTrue(context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        // Both the Keystore alias and the file are unique to this test invocation.
        val namespace = UUID.randomUUID()
        val file = File(context.noBackupFilesDir, "owner-session-$namespace")
        val alias = "tastelog-mobile-session-v1-$namespace"
        val origin = "https://fixture.invalid:9443"
        val value = "synthetic-owner-token"
        val cookie = "sb-test-auth-token=$value"
        val calls = mutableListOf<String>()
        val http = OkHttpClient.Builder()
            .dns(object : Dns {
                override fun lookup(hostname: String) = error("The fixture must never resolve a host")
            })
            .addInterceptor { chain ->
                val request = chain.request()
                val action = request.method + " " + request.url.encodedPath
                calls.add(action)
                assertEquals(origin + request.url.encodedPath, request.url.toString())
                val response = Response.Builder().request(request)
                    .protocol(Protocol.HTTP_1_1).code(200).message("Fixture")
                val body = when (action) {
                    "POST /api/library/auth" -> {
                        assertNull(request.header("Cookie"))
                        response.header("Set-Cookie", "$cookie; Path=/; Secure; HttpOnly; Max-Age=3600")
                        """{"success":true}"""
                    }
                    "GET /api/library" -> {
                        assertEquals(cookie, request.header("Cookie"))
                        """{"owner":true,"revision":7,"state":{"works":[],"records":[],"events":[],"lists":[]}}"""
                    }
                    "DELETE /api/library/auth" -> {
                        assertEquals(cookie, request.header("Cookie"))
                        assertFalse(file.exists())
                        """{"success":true}"""
                    }
                    else -> error("Unexpected request")
                }
                response.body(body.toResponseBody("application/json".toMediaType())).build()
            }.build()
        fun reopen() = Transport(DeviceSessions(context, namespace), http)
        val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        try {
            reopen().signIn(origin, "test@fixture.invalid", "synthetic-password")
            assertTrue(keys.containsAlias(alias))
            val encrypted = file.readBytes()
            assertTrue(encrypted.size > 28)
            for (text in listOf("fixture.invalid", value, "synthetic-password")) {
                assertFalse(encrypted.decodeToString().contains(text))
            }
            val resumed = reopen()
            assertTrue(resumed.hasSession)
            assertEquals(origin, resumed.site)
            assertEquals(7L, resumed.load().getLong("revision"))
            resumed.signOut()
            assertFalse(file.exists())
            assertFalse(reopen().hasSession)
            assertEquals(listOf("POST /api/library/auth", "GET /api/library", "GET /api/library",
                "DELETE /api/library/auth"), calls)
        } finally {
            DeviceSessions(context, namespace).clear()
            if (keys.containsAlias(alias)) keys.deleteEntry(alias)
        }
    }
}
