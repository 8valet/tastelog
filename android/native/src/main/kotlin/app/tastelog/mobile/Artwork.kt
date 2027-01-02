package app.tastelog.mobile

import android.content.Context
import android.util.Base64
import android.util.LruCache
import coil.ImageLoader
import coil.decode.DataSource
import coil.decode.ImageSource
import coil.fetch.Fetcher
import coil.fetch.SourceResult
import coil.key.Keyer
import coil.request.CachePolicy
import coil.request.ImageRequest
import coil.request.Options
import java.io.IOException
import java.util.concurrent.TimeUnit
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.asResponseBody
import okio.Buffer

private val posterHosts = setOf(
    "image.tmdb.org", "cdn.myanimelist.net", "m.media-amazon.com", "images.igdb.com",
    "shared.fastly.steamstatic.com", "cdn.akamai.steamstatic.com", "steamcdn-a.akamaihd.net",
    "images.steamusercontent.com"
)

internal fun HttpUrl.coverAllowed() = isHttps && port == 443 && username.isEmpty() &&
    password.isEmpty() && host in posterHosts

internal const val JPEG_PREFIX = "data:image/jpeg;base64,"

// The immutable source string already lives in the owner snapshot. Compare references on
// the main thread instead of hashing megabytes of base64 on every new grid cell.
private class InlineJpeg(val source: String, val id: Long) {
    override fun hashCode() = System.identityHashCode(source)
    override fun equals(other: Any?) = other is InlineJpeg && source === other.source
}

// Supplying a request-level memoryCacheKey would bypass Coil's transformation and
// pixel-size keys. The same original may appear on a shelf and in several grid sizes.
private object InlineKey : Keyer<InlineJpeg> {
    override fun key(data: InlineJpeg, options: Options) = "inline-${data.id}"
}

private object JpegFetcher : Fetcher.Factory<InlineJpeg> {
    override fun create(data: InlineJpeg, options: Options, imageLoader: ImageLoader) = object : Fetcher {
        // Coil runs fetch() on its fetcher dispatcher, only after a decoded bitmap cache miss.
        override suspend fun fetch(): SourceResult {
            val bytes = Base64.decode(data.source.substring(JPEG_PREFIX.length), Base64.DEFAULT)
            return SourceResult(ImageSource(Buffer().write(bytes), options.context), "image/jpeg", DataSource.MEMORY)
        }
    }
}

/** Session-scoped image pipeline. Owner cookies and unencrypted disk caches never enter this client. */
internal class Artwork(private val app: Context, val vault: Vault, val origin: String) : Interceptor {
    // Cache request descriptions, never Views or Activities. Coil resolves the actual size and
    // lifecycle per AsyncImage. Limit retained source text as well as the number of requests.
    private var sequence = 0L
    private val requests = object : LruCache<Any, ImageRequest>(4 * 1024 * 1024) {
        override fun sizeOf(key: Any, value: ImageRequest): Int =
            maxOf(16_384, if (key is InlineJpeg) key.source.length * 2 else key.toString().length * 2)
    }

    internal fun request(source: String, inlineOnly: Boolean = false): ImageRequest? {
        if (source.isEmpty() || vault.active !== this) return null
        val key: Any = when {
            source.startsWith(JPEG_PREFIX) && source.length < 2_100_000 -> InlineJpeg(source, ++sequence)
            inlineOnly || source.startsWith("data:") -> return null
            else -> source
        }
        requests.get(key)?.let { return it }
        val builder = ImageRequest.Builder(app).diskCachePolicy(CachePolicy.DISABLED)
        if (key is InlineJpeg) {
            builder.data(key).fetcherFactory(JpegFetcher)
        } else {
            val url = source.toHttpUrlOrNull()?.takeIf { it.coverAllowed() } ?: return null
            builder.data(url.toString())
        }
        return builder.build().also { requests.put(key, it) }
    }

    private val images = lazy {
        val client = OkHttpClient.Builder()
            .cookieJar(CookieJar.NO_COOKIES).cache(null)
            .followRedirects(false).followSslRedirects(false)
            .callTimeout(18, TimeUnit.SECONDS)
            .addInterceptor(this).build()
        ImageLoader.Builder(app)
            .components { add(InlineKey) }
            .callFactory(client)
            .diskCache(null)
            .diskCachePolicy(CachePolicy.DISABLED)
            // The interceptor must run without a network to serve an encrypted cache hit.
            .networkObserverEnabled(false)
            .build()
    }
    val loader by images

    fun stop() {
        requests.evictAll()
        if (images.isInitialized()) loader.shutdown()
    }

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (vault.active !== this || request.method != "GET" || !request.url.coverAllowed()) {
            throw IOException("Artwork unavailable")
        }
        val url = request.url.toString()
        // A damaged cover is expendable. Recover via the allowlisted CDN without touching drafts.
        val saved = try { vault.cover(this, url) } catch (_: Exception) { null }
        if (saved != null) {
            val split = saved.indexOf(0)
            if (split in 1..64) {
                val type = saved.decodeToString(0, split).toMediaType()
                val payload = Buffer().write(saved, split + 1, saved.size - split - 1)
                return Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
                    .code(200).message("On device").header("Content-Type", type.toString())
                    .body(payload.asResponseBody(type)).build()
            }
        }
        if (vault.active !== this) throw IOException("Artwork session ended")
        val response = chain.proceed(request)
        val mime = response.body?.contentType()
        if (response.code != 200 || response.cacheControl.noStore || mime?.type != "image" ||
            mime.subtype !in setOf("jpeg", "png", "webp", "avif", "gif")) return response
        try {
            val prefix = "image/${mime.subtype}\u0000".toByteArray()
            val bytes = response.peekBody(Vault.MAX_COVER.toLong()).bytes()
            if (bytes.isNotEmpty() && bytes.size + prefix.size <= Vault.MAX_COVER) {
                vault.rememberCover(this, url, prefix + bytes)
            }
        } catch (_: Exception) {
            // Rendering may still succeed when the device has no space for cached artwork.
        }
        return response
    }
}
