package app.tastelog.mobile

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.util.Base64
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.ByteArrayOutputStream
import java.util.UUID
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class GridArtworkTest {
    @get:Rule val app = createAndroidComposeRule<ComponentActivity>()

    // A center crop contains only the stripe. A stretched or letterboxed image shows red.
    private fun stripe(color: Int): String {
        val source = Bitmap.createBitmap(360, 180, Bitmap.Config.ARGB_8888)
        source.eraseColor(android.graphics.Color.RED)
        Canvas(source).drawRect(112f, 0f, 248f, 180f, Paint().apply { this.color = color })
        val bytes = ByteArrayOutputStream()
        check(source.compress(Bitmap.CompressFormat.JPEG, 95, bytes))
        source.recycle()
        return JPEG_PREFIX + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
    }

    @Test fun inlineCoversFillRoundedFramesAndRebindWithoutStaleArt() {
        val vault = Vault(app.activity.applicationContext, UUID.randomUUID().toString())
        try {
            vault.activate("https://grid.fixture.invalid")
            val art = checkNotNull(vault.active)
            val green = stripe(android.graphics.Color.GREEN)
            val blue = stripe(android.graphics.Color.BLUE)
            val poster = mutableStateOf(green)
            app.setContent {
                CompositionLocalProvider(LocalArtwork provides art) {
                    Box(Modifier.size(80.dp, 120.dp).background(Ink).testTag("frame")) {
                        GridCover(Title("art:1","movies","Test",poster=poster.value), Modifier.fillMaxSize())
                    }
                }
            }
            for (current in listOf(green, blue, green)) {
                app.runOnIdle { poster.value = current }
                app.waitUntil(8_000) {
                    val pixels = app.onNodeWithTag("frame").captureToImage().toPixelMap()
                    val center = pixels[pixels.width/2, pixels.height/2]
                    if (current == blue) center.blue > .9f else center.green > .9f
                }
                val pixels = app.onNodeWithTag("frame").captureToImage().toPixelMap()
                val corner = pixels[0, 0]
                assertTrue(corner.toArgb() == Ink.toArgb())
                for (x in listOf(pixels.width/10, pixels.width*9/10)) {
                    for (y in listOf(pixels.height/10, pixels.height*9/10)) {
                        val sample = pixels[x,y]
                        assertTrue(if (current == blue) sample.blue > .9f else sample.green > .9f)
                    }
                }
            }
        } finally {
            vault.clear()
        }
    }
}
