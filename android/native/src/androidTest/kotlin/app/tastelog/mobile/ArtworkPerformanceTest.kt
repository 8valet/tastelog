package app.tastelog.mobile

import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import coil.decode.DataSource
import coil.request.CachePolicy
import coil.request.ErrorResult
import coil.request.SuccessResult
import java.io.ByteArrayOutputStream
import java.util.UUID
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/** Local generated JPEGs only. No remote image is fetched in this test. */
@RunWith(AndroidJUnit4::class)
class ArtworkPerformanceTest {
    @Test fun inlineArtworkReusesDecodedBitmapsWithinOneOwnerSession() = runBlocking {
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        assumeTrue(app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        val vault = Vault(app, UUID.randomUUID().toString())
        try {
            vault.activate("https://art.fixture.invalid")
            val art = checkNotNull(vault.active)
            val bitmap = Bitmap.createBitmap(120, 180, Bitmap.Config.ARGB_8888)
            bitmap.eraseColor(0xff303133.toInt())
            val bytes = ByteArrayOutputStream()
            check(bitmap.compress(Bitmap.CompressFormat.JPEG, 80, bytes))
            bitmap.recycle()
            val source = JPEG_PREFIX + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
            val request = checkNotNull(art.request(source))
            assertSame(request, art.request(source, inlineOnly = true))
            assertEquals(CachePolicy.DISABLED, request.diskCachePolicy)
            val sized = request.newBuilder().size(60, 90).build()
            val first = art.loader.execute(sized)
            assertTrue(first is SuccessResult)
            val repeat = art.loader.execute(sized) as SuccessResult
            assertEquals(DataSource.MEMORY_CACHE, repeat.dataSource)
            // A grid thumbnail must never replace the original or a different crop.
            val tile = GridTile(7f, 1f)
            val square = request.newBuilder().size(60, 60).transformations(tile).build()
            val album = art.loader.execute(square) as SuccessResult
            val cover = art.loader.execute(sized.newBuilder().transformations(tile).build()) as SuccessResult
            assertNotEquals(repeat.memoryCacheKey, cover.memoryCacheKey)
            assertNotEquals(album.memoryCacheKey, cover.memoryCacheKey)
            assertEquals(60, album.drawable.intrinsicHeight)
            assertEquals(90, cover.drawable.intrinsicHeight)
            assertFalse((cover.drawable as android.graphics.drawable.BitmapDrawable).bitmap.hasAlpha())
            assertEquals(DataSource.MEMORY_CACHE, (art.loader.execute(square) as SuccessResult).dataSource)
            assertEquals(DataSource.MEMORY_CACHE, (art.loader.execute(sized) as SuccessResult).dataSource)
            assertTrue(art.loader.execute(checkNotNull(art.request(JPEG_PREFIX + "bad!")).newBuilder()
                .size(60, 90).build()) is ErrorResult)
            assertNull(art.request("https://untrusted.fixture.invalid/cover"))
            val example = "https://image.tmdb.org/fixture/cover"
            assertNotNull(art.request(example))
            assertNull(art.request(example, inlineOnly = true))
            vault.deactivate()
            assertNull(art.request(source))
        } finally {
            vault.clear()
        }
    }
}
