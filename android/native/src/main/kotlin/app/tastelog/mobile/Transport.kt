package app.tastelog.mobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.net.URI
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.SSLException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

class ApiError(val status: Int, override val message: String, val unreachable: Boolean = false) : Exception(message)

private const val LIBRARY = "/api/library"
private const val AUTH = "$LIBRARY/auth"
private const val MAX_RESPONSE = 32_100_000L
private val sessionName = Regex("""sb-[a-zA-Z0-9_-]+-auth-token(?:\.\d+)?""")

internal fun libraryOrigin(input: String): String {
    val raw = input.trim()
    try {
        val uri = URI.create(raw)
        val host = uri.host
        val port = uri.port
        if (raw.length <= 320 && uri.scheme.equals("https", ignoreCase = true) &&
            host != null && !host.endsWith('.') && '%' !in host &&
            (port == -1 || port in 1..65535) &&
            uri.rawAuthority == host + (if (port == -1) "" else ":$port") &&
            uri.rawQuery == null && uri.rawFragment == null &&
            (uri.rawPath.isEmpty() || uri.rawPath == "/")
        ) {
            return raw.toHttpUrl().toString().removeSuffix("/")
        }
    } catch (_: IllegalArgumentException) {
        // Keep user input, including any pasted credentials, out of messages.
    }
    throw ApiError(400, "Enter just the HTTPS server address, for example https://shelf.example.")
}

private fun expired(): Nothing = throw ApiError(401, "Sign in again to open your private library.")
private fun invalidResponse(): Nothing = throw ApiError(502, "The server did not return the expected TasteLog data.")

/** Session values only. Passwords, responses and library documents never go into this store. */
internal interface SessionStore {
    fun read(): ByteArray?
    fun write(bytes: ByteArray)
    fun clear()
}

internal class DeviceSessions(context: Context, namespace: UUID? = null) : SessionStore {
    private val suffix = namespace?.let { "-$it" }.orEmpty()
    private val file = AtomicFile(File(context.noBackupFilesDir, "owner-session$suffix"))
    private val alias = "tastelog-mobile-session-v1$suffix"

    private fun key(): SecretKey {
        val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keys.getKey(alias, null) as? SecretKey)?.let { return it }
        val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(spec)
            generateKey()
        }
    }

    override fun read(): ByteArray? {
        val data = try {
            file.readFully()
        } catch (_: FileNotFoundException) {
            return null
        }
        require(data.size > 28)
        return Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, data, 0, 12))
            doFinal(data, 12, data.size - 12)
        }
    }

    override fun write(bytes: ByteArray) {
        val data = Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.ENCRYPT_MODE, key())
            check(iv.size == 12)
            iv + doFinal(bytes)
        }
        val output = file.startWrite()
        try {
            output.write(data)
            file.finishWrite(output)
        } catch (failure: IOException) {
            file.failWrite(output)
            throw failure
        }
    }

    override fun clear() = file.delete()
}

// A jar belongs to a single server including its port. Never share it with cover requests.
private class OwnerSession(val origin: String) {
    val cookies = mutableMapOf<String, Cookie>()

    fun receive(headers: List<String>) {
        val library = (origin + LIBRARY).toHttpUrl()
        for (header in headers) {
            val cookie = Cookie.parse(library, header) ?: continue
            if (!cookie.name.matches(sessionName) || !cookie.hostOnly || !cookie.secure ||
                cookie.path != "/" || !cookie.matches(library)) continue
            if (cookie.expiresAt <= System.currentTimeMillis() || cookie.value.isEmpty()) {
                cookies.remove(cookie.name)
            } else {
                cookies[cookie.name] = cookie
            }
        }
    }

    fun header(): String {
        val now = System.currentTimeMillis()
        return cookies.values.filter { it.expiresAt > now }.joinToString("; ") { it.name + "=" + it.value }
    }

    fun encode(): ByteArray = JSONObject()
        .put("site", origin)
        .put("cookies", JSONArray(cookies.values.map { it.toString() }))
        .toString().toByteArray()

    companion object {
        fun decode(bytes: ByteArray): OwnerSession {
            val stored = JSONObject(bytes.decodeToString())
            val values = stored.getJSONArray("cookies")
            return OwnerSession(libraryOrigin(stored.getString("site"))).apply {
                receive(List(values.length()) { values.getString(it) })
                require(header().isNotEmpty())
            }
        }
    }
}

class Transport internal constructor(private val store: SessionStore, client: OkHttpClient) {
    constructor(context: Context) : this(DeviceSessions(context.applicationContext), OkHttpClient())

    private val http = client.newBuilder()
        .followRedirects(false).followSslRedirects(false)
        .retryOnConnectionFailure(false)
        .cookieJar(CookieJar.NO_COOKIES).cache(null)
        .connectTimeout(10, TimeUnit.SECONDS).callTimeout(35, TimeUnit.SECONDS)
        .build()

    // Serialize responses so an old refresh cannot overwrite a later session or sign-out.
    private val lock = Mutex()
    @Volatile private var current = try {
        store.read()?.let { OwnerSession.decode(it) }
    } catch (_: Exception) {
        store.clear()
        null
    }

    val site: String? get() = current?.origin
    val hasSession: Boolean get() = current != null

    private fun persist(session: OwnerSession) {
        try {
            store.write(session.encode())
        } catch (_: Exception) {
            forget()
            throw ApiError(0, "Could not protect the sign-in on this device. Please sign in again.")
        }
        current = session
    }

    private fun forget() {
        current = null
        store.clear()
    }

    private suspend fun <T> serialized(action: () -> T): T = withContext(Dispatchers.IO) {
        lock.withLock {
            try {
                action()
            } catch (e: ApiError) {
                throw e
            } catch (_: SSLException) {
                throw ApiError(0, "Could not verify the server’s HTTPS connection. Check the address and certificate.")
            } catch (_: IOException) {
                throw ApiError(0, "Could not reach TasteLog. Check the connection and refresh before retrying.", unreachable = true)
            } catch (_: JSONException) {
                invalidResponse()
            }
        }
    }

    suspend fun signIn(site: String, email: String, password: String): JSONObject = serialized {
        val session = OwnerSession(libraryOrigin(site))
        val credentials = JSONObject().put("email", email.trim()).put("password", password)
        val result = json(request(session, AUTH, "POST", credentials))
        if (result.opt("success") != true || session.header().isEmpty()) invalidResponse()
        val library = snapshot(session)
        persist(session)
        library
    }

    suspend fun load(): JSONObject = serialized { snapshot(current ?: expired()) }

    /** Submit only typed searches and verified IDs to this owner's catalog routes. */
    internal suspend fun catalog(query: QuickQuery, localId: String): List<Title> = serialized {
        val session = current ?: expired()
        val result = json(request(session, query.path(session.origin)))
        query.titles(result, localId)
    }

    suspend fun save(revision: Long, requestId: String, command: JSONObject): JSONObject = serialized {
        val payload = JSONObject().put("revision", revision).put("requestId", requestId).put("command", command)
        owner(json(request(current ?: expired(), LIBRARY, "POST", payload)))
    }

    suspend fun export(csv: Boolean): ByteArray = serialized {
        val path = LIBRARY + "/export" + (if (csv) "?format=csv" else "")
        request(current ?: expired(), path, csv = csv)
    }

    suspend fun signOut() = serialized {
        val session = current
        // Erase before the network call, including if Android kills the app while offline.
        forget()
        if (session != null && session.header().isNotEmpty()) {
            try {
                request(session, AUTH, "DELETE", JSONObject())
            } catch (_: Exception) {
                // Local removal still completes if the session has expired or the network is down.
            }
        }
        Unit
    }

    private fun snapshot(session: OwnerSession): JSONObject {
        val result = json(request(session, LIBRARY))
        // A signed-out read is a successful visitor response. Never treat it as owner data.
        if (result.opt("owner") == false) {
            if (session === current) forget()
            expired()
        }
        val state = owner(result).getJSONObject("state")
        for (key in listOf("works", "records", "events", "lists")) state.getJSONArray(key)
        return result
    }

    private fun json(bytes: ByteArray) = JSONObject(bytes.decodeToString())

    private fun owner(data: JSONObject): JSONObject {
        if (data.opt("owner") != true || data.optLong("revision", -1L) < 0) invalidResponse()
        return data
    }

    private fun request(
        session: OwnerSession, path: String, method: String = "GET",
        payload: JSONObject? = null, csv: Boolean = false
    ): ByteArray {
        val loggingIn = method == "POST" && path == AUTH
        val body = payload?.toString()?.toRequestBody("application/json".toMediaType())
        if (body != null && body.contentLength() > 6_000_000L) throw ApiError(413, "This change is too large to upload.")
        val mime = if (csv) "text/csv" else "application/json"
        val request = Request.Builder().url(session.origin + path)
            .header("Origin", session.origin)
            .header("Accept", mime)
            .header("Cache-Control", "no-store")
            .apply {
                if (!loggingIn) {
                    val values = session.header()
                    if (values.isEmpty()) {
                        if (session === current) forget()
                        expired()
                    }
                    header("Cookie", values)
                }
            }
            .method(method, body).build()

        return http.newCall(request).execute().use { response ->
            val status = response.code
            if (status in 300..399) {
                throw ApiError(status, "Use the final HTTPS address of the TasteLog server. Redirects are disabled.")
            }
            if (status == 401) {
                if (loggingIn) throw ApiError(401, "Check the owner email and password for this server.")
                if (session === current) forget()
                expired()
            }
            val headers = response.headers("Set-Cookie")
            if (headers.isNotEmpty()) {
                session.receive(headers)
                if (session === current) {
                    if (session.header().isEmpty()) {
                        forget()
                        expired()
                    }
                    persist(session)
                }
            }
            if (status != 200) throw ApiError(status, when (status) {
                400, 422 -> "Check the details and try again."
                403 -> "Access was refused. Verify the server address and owner account."
                404 -> "Could not find the TasteLog API at this address."
                409 -> "Your library changed on another device. Refresh and review the latest version."
                413 -> "This change is too large to upload."
                429 -> "Too many requests. Wait a moment and try again."
                else -> "The server is unavailable. Refresh before trying again."
            })
            val data = response.body ?: invalidResponse()
            val type = data.contentType() ?: invalidResponse()
            if (type.type + "/" + type.subtype != mime) invalidResponse()
            val source = data.source()
            if (data.contentLength() > MAX_RESPONSE || source.request(MAX_RESPONSE + 1)) {
                throw ApiError(413, "This library exceeds the download limit.")
            }
            source.readByteArray()
        }
    }
}
