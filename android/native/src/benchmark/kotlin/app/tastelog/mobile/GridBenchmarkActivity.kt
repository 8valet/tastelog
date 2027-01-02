package app.tastelog.mobile

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Bundle
import android.util.Base64
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.graphics.createBitmap
import java.io.ByteArrayOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Separate, offline APK. No server address, user data, or input extras are accepted. */
class GridBenchmarkActivity : ComponentActivity() {
    private val model by viewModels<Session>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val artwork = Vault(applicationContext, "benchmark")
        artwork.activate("https://fixture.invalid")
        model.switch(Section.LIBRARY)
        if (!model.preview) model.explore()
        setContent {
            DisposableEffect(artwork) { onDispose { artwork.deactivate() } }
            val titles by produceState<List<Title>>(emptyList()) {
                value = withContext(Dispatchers.Default) { gridFixture() }
            }
            MaterialTheme(colorScheme = Scheme) {
                CompositionLocalProvider(LocalArtwork provides artwork.active,
                    androidx.compose.material3.LocalContentColor provides Scheme.onBackground) {
                    Column(Modifier.fillMaxSize().safeDrawingPadding()) {
                        Box(Modifier.weight(1f)) {
                            if (titles.isNotEmpty() && model.preview) Collection(model, titles, mediaTypes)
                        }
                        Text("Offline scrolling test", Modifier.padding(16.dp), color = Soft)
                    }
                }
            }
        }
    }
}

private fun gridFixture(): List<Title> {
    val covers = List(28) { i ->
        val image = createBitmap(360, 540)
        val canvas = Canvas(image)
        canvas.drawColor(0xff142035.toInt() + i * 0x050302)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xffe0bf93.toInt() - i * 0x020302 }
        canvas.drawCircle(120f + i * 5f, 180f, 90f, ink)
        ink.textSize = 36f
        canvas.drawText("Orbit ${i+1}", 42f, 456f, ink)
        val bytes = ByteArrayOutputStream()
        check(image.compress(Bitmap.CompressFormat.JPEG, 90, bytes))
        image.recycle()
        JPEG_PREFIX + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
    }
    return List(1300) { n ->
        Title("fixture:$n", mediaTypes[n % mediaTypes.size], "Orbit ${n+1}",
            poster = if (n % 13 == 0) "" else covers[n % covers.size], rating = (n % 11) / 2.0)
    }
}
