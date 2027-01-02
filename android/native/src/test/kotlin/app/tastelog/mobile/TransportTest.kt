package app.tastelog.mobile

import java.io.IOException
import java.net.InetAddress
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class TransportTest {
    private val origin = "https://shelf.test:9443"
    private val login = """{"success":true}"""
    private val snapshot = """{"owner":true,"revision":4,"state":{"works":[],"records":[],"events":[],"lists":[]}}"""
    private val chunks = listOf(
        "sb-local-auth-token.0=first; Secure; Path=/; Max-Age=3600",
        "sb-local-auth-token.1=second; Path=/; Secure; Max-Age=3600"
    )

    private class Memory : SessionStore {
        var saved: ByteArray? = null
        override fun read() = saved
        override fun write(bytes: ByteArray) { saved = bytes }
        override fun clear() { saved = null }
    }

    @Test fun loopbackHttpsOwnerRoundTrip() {
        val ip = "127.0.0.1"
        val cert = HeldCertificate.Builder().addSubjectAlternativeName(ip).build()
        val host = HandshakeCertificates.Builder().heldCertificate(cert).build()
        val trust = HandshakeCertificates.Builder().addTrustedCertificate(cert.certificate).build()
        val http = OkHttpClient.Builder().sslSocketFactory(trust.sslSocketFactory(),trust.trustManager).build()
        val store = Memory()
        val demo = Demo()
        val first = demo.snapshot()
        val command = addCommand("movies","Past the Pier",2020,"","backlog")
        demo.save(command)
        val updated = demo.snapshot()
        val cookie = "sb-local-auth-token=fictional"
        fun reply(body: String) = MockResponse().setHeader("Content-Type", "application/json").setBody(body)
        MockWebServer().use { server ->
            server.useHttps(host.sslSocketFactory(),false)
            server.start(InetAddress.getByName(ip),0)
            val site = "https://$ip:${server.port}"
            server.enqueue(reply(login).addHeader("Set-Cookie","$cookie; Secure; HttpOnly; Path=/"))
            server.enqueue(reply(first.toString()))
            server.enqueue(reply(jsonObject("owner" to true,"revision" to updated.getLong("revision")).toString()))
            server.enqueue(reply(updated.toString()))
            server.enqueue(reply(login))
            runBlocking {
                val api = Transport(store,http)
                val before = parseLibrary(api.signIn(site,"reader@example.invalid","fictional"))
                api.save(before.revision,java.util.UUID.randomUUID().toString(), command)
                val after = parseLibrary(api.load())
                assertEquals(before.titles.size + 1,after.titles.size)
                assertEquals("private",after.titles.single { it.title=="Past the Pier" }.visibility)
                api.signOut()
            }
            assertNull(store.read())
            assertEquals(5,server.requestCount)
            listOf("POST","GET","POST","GET","DELETE").forEachIndexed { i,verb ->
                val sent = server.takeRequest()
                assertEquals(verb,sent.method)
                assertEquals(if(i==0||i==4) "/api/library/auth" else "/api/library",sent.path)
                assertEquals(site,sent.getHeader("Origin"))
                assertEquals(if(i==0) null else cookie,sent.getHeader("Cookie"))
                if(i==2) {
                    val sentCommand = JSONObject(sent.body.readUtf8()).getJSONObject("command")
                    assertEquals("save",sentCommand.getString("op"))
                    assertEquals(command.getJSONObject("work").getString("id"),sentCommand.getJSONObject("work").getString("id"))
                    assertEquals("private",sentCommand.getJSONObject("patch").getString("visibility"))
                }
            }
        }
    }

    private fun Request.reply(
        data: String, status: Int = 200, cookies: List<String> = emptyList(), mime: String = "application/json"
    ): Response = Response.Builder().request(this).protocol(Protocol.HTTP_1_1).code(status)
        .message("Fixture").body(data.toResponseBody(mime.toMediaType()))
        .apply { cookies.forEach { addHeader("Set-Cookie", it) } }.build()

    // Every request terminates at this interceptor before any DNS or socket access.
    private fun client(store: Memory, answer: (Request) -> Response): Transport {
        val http = OkHttpClient.Builder().addInterceptor(Interceptor { chain ->
            val request = chain.request()
            assertEquals(origin, request.header("Origin"))
            assertEquals("shelf.test", request.url.host)
            assertEquals(9443, request.url.port)
            answer(request)
        }).build()
        return Transport(store, http)
    }

    private suspend fun Transport.login() = signIn(origin, "owner@library.test", "test-only-password")

    private suspend fun expectStatus(status: Int, action: suspend () -> Unit) {
        try {
            action()
            fail("Expected HTTP status $status")
        } catch (e: ApiError) {
            assertEquals(status, e.status)
            assertFalse(e.message.contains("sensitive"))
        }
    }

    @Test fun acceptsOnlyBareHttpsOrigins() = runBlocking {
        assertEquals(origin, libraryOrigin("  HTTPS://SHELF.TEST:9443/ "))
        assertEquals("https://shelf.test", libraryOrigin("https://shelf.test:443"))
        listOf("http://shelf.test", "https://shelf.test:0", "https://shelf.test:66000",
            "https://a:b@shelf.test", "https://shelf.test/path", "https://shelf.test?q=1",
            "https://shelf.test#key", "https://shelf.test\\private", "https://shelf.test:",
            "https://shelf.test.", "https://shelf.test/%2f", "https://shelf.test/../"
        ).forEach { input -> expectStatus(400) { libraryOrigin(input) } }
    }

    @Test fun chunksRotateAndPersistWithoutCredentialsOrLibraryContent() = runBlocking {
        val memory = Memory()
        var calls = 0
        val auth = client(memory) { request ->
            if (calls++ == 0) {
                assertEquals("POST", request.method)
                assertEquals("/api/library/auth", request.url.encodedPath)
                assertNull(request.header("Cookie"))
                request.reply(login, cookies = chunks + listOf(
                    "sb-test-auth-token=bad; Path=/",
                    "sb-other-auth-token=bad; Secure; Path=/; Domain=elsewhere.test",
                    "extra-cookie=bad; Secure; Path=/"
                ))
            } else {
                assertEquals("GET", request.method)
                assertEquals("/api/library", request.url.encodedPath)
                assertEquals("sb-local-auth-token.0=first; sb-local-auth-token.1=second", request.header("Cookie"))
                request.reply(snapshot, cookies = listOf(
                    "sb-local-auth-token.0=; Max-Age=0; Path=/; Secure",
                    "sb-local-auth-token.1=; Max-Age=0; Path=/; Secure",
                    "sb-local-auth-token=replaced; Path=/; Secure"
                ))
            }
        }
        assertEquals(4L, auth.login().getLong("revision"))
        val bytes = memory.saved!!.decodeToString()
        for (excluded in listOf("owner@library.test", "test-only-password", "revision", "first", "second")) {
            assertFalse(bytes.contains(excluded))
        }
        val resumed = client(memory) { request ->
            assertEquals("sb-local-auth-token=replaced", request.header("Cookie"))
            request.reply(snapshot)
        }
        assertTrue(resumed.hasSession)
        assertEquals(origin, resumed.site)
        assertEquals(4L, resumed.load().getLong("revision"))
    }

    @Test fun visitorSnapshotInvalidatesTheOwnerAndBlocksFurtherCalls() = runBlocking {
        val memory = Memory()
        var requests = 0
        val auth = client(memory) { request ->
            when (++requests) {
                1 -> request.reply(login, cookies = chunks)
                2 -> request.reply(snapshot)
                else -> request.reply(snapshot.replace("true", "false"))
            }
        }
        auth.login()
        expectStatus(401) { auth.load() }
        assertFalse(auth.hasSession)
        assertNull(memory.saved)
        expectStatus(401) { auth.export(false) }
        assertEquals(3, requests)
    }

    @Test fun failedLoginNeverKeepsAPartialSession() = runBlocking {
        for (status in listOf(302, 401, 429, 500)) {
            val memory = Memory()
            val auth = client(memory) { it.reply("sensitive", status, chunks) }
            expectStatus(status) { auth.login() }
            assertNull(memory.saved)
        }
        val memory = Memory()
        val auth = client(memory) { it.reply(login, cookies = listOf("sb-local-auth-token=x; Path=/")) }
        expectStatus(502) { auth.login() }
        assertFalse(auth.hasSession)
    }

    @Test fun saveSendsTheSameRequestIdAndPreservesConflict() = runBlocking {
        val memory = Memory()
        var requests = 0
        val auth = client(memory) { request ->
            when (++requests) {
                1 -> request.reply(login, cookies = chunks)
                2 -> request.reply(snapshot)
                else -> {
                    assertEquals("POST", request.method)
                    val input = JSONObject(Buffer().apply { request.body!!.writeTo(this) }.readUtf8())
                    assertEquals(4L, input.getLong("revision"))
                    assertEquals("request-one", input.getString("requestId"))
                    assertEquals("edit", input.getJSONObject("command").getString("op"))
                    request.reply("sensitive", 409)
                }
            }
        }
        auth.login()
        expectStatus(409) { auth.save(4, "request-one", JSONObject().put("op", "edit")) }
        assertEquals(3, requests)
        assertNotNull(memory.saved)
    }

    @Test fun writeAcknowledgmentRotatesSessionAndRevocationPreventsAnotherWrite() = runBlocking {
        val memory = Memory()
        var requests = 0
        val auth = client(memory) { request ->
            when (++requests) {
                1 -> request.reply(login, cookies = listOf("sb-local-auth-token=initial; Secure; Path=/"))
                2 -> request.reply(snapshot)
                3 -> {
                    assertEquals("sb-local-auth-token=initial", request.header("Cookie"))
                    request.reply("""{"owner":true,"revision":5}""", cookies = listOf(
                        "sb-local-auth-token=refreshed; Secure; Path=/"
                    ))
                }
                4 -> {
                    assertEquals("sb-local-auth-token=refreshed", request.header("Cookie"))
                    request.reply("sensitive", 401)
                }
                else -> error("Signed-out client attempted a request")
            }
        }
        auth.login()
        val change = JSONObject().put("op", "edit")
        assertEquals(5L, auth.save(4, "request-one", change).getLong("revision"))
        expectStatus(401) { auth.load() }
        assertNull(memory.saved)
        expectStatus(401) { auth.save(5, "request-two", change) }
        assertEquals(4, requests)
    }

    @Test fun unreadableSessionIsClearedBeforeNetworkAccess() {
        val memory = Memory().apply { saved = "invalid".toByteArray() }
        val auth = client(memory) { error("Unexpected request") }
        assertNull(auth.site)
        assertFalse(auth.hasSession)
        assertNull(memory.saved)
    }

    @Test fun exportChecksTheRequestedFormatAndOfflineLogoutForgetsTheSession() = runBlocking {
        val memory = Memory()
        val auth = client(memory) { request ->
            when {
                request.method == "POST" -> request.reply(login, cookies = chunks)
                request.method == "DELETE" -> {
                    assertNull(memory.saved)
                    assertEquals("/api/library/auth", request.url.encodedPath)
                    assertTrue(request.header("Cookie")!!.contains("first"))
                    throw IOException("sensitive")
                }
                request.url.query == "format=csv" -> request.reply("one,two", mime = "text/csv")
                request.url.encodedPath == "/api/library/export" -> request.reply("sensitive", mime = "text/html")
                else -> request.reply(snapshot)
            }
        }
        auth.login()
        assertEquals("one,two", auth.export(true).decodeToString())
        expectStatus(502) { auth.export(false) }
        auth.signOut()
        assertFalse(auth.hasSession)
        assertNull(memory.saved)
    }
}
