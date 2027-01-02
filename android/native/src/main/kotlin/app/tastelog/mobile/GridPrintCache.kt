package app.tastelog.mobile

import android.util.LruCache
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Keep only generated backgrounds in the grid. Labels stay live for font scaling. */
internal class GridPrintCache {
    private data class Key(val code: Int, val music: Boolean, val width: Int, val height: Int)
    private val backgrounds = object : LruCache<Key, ImageBitmap>(6 * 1024 * 1024) {
        override fun sizeOf(key: Key, value: ImageBitmap) = value.width * value.height * 4
    }

    @Composable fun Background(code: Int, music: Boolean, width: Int, height: Int) {
        val key = remember(code, music, width, height) { Key(code, music, width, height) }
        var bitmap by remember(key) { mutableStateOf(backgrounds.get(key)) }
        LaunchedEffect(key) {
            if (bitmap == null) {
                val rendered = withContext(Dispatchers.Default) {
                    val image = ImageBitmap(width, height)
                    // The illustration uses only relative coordinates, independent of font or density.
                    CanvasDrawScope().draw(Density(1f), LayoutDirection.Ltr,
                        androidx.compose.ui.graphics.Canvas(image), Size(width.toFloat(), height.toFloat())) {
                        drawPrint(code, music)
                    }
                    image.prepareToDraw()
                    image
                }
                backgrounds.put(key, rendered)
                bitmap = rendered
            }
        }
        Canvas(Modifier.fillMaxSize()) {
            val ready = bitmap
            if (ready == null) drawRect(Surface2) else drawImage(ready)
        }
    }
}
