package app.tastelog.mobile

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.drawable.BitmapDrawable
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import androidx.core.graphics.createBitmap
import coil.compose.AsyncImage
import coil.size.Dimension
import coil.transform.Transformation

private object GridPlaceholder : Painter() {
    override val intrinsicSize: Size get() = Size.Unspecified
    override fun DrawScope.onDraw() = drawRoundRect(Surface2, cornerRadius = CornerRadius(7.dp.toPx()))
}

/** Crop and finish the tile once on Coil's transformation dispatcher. The memory
 * cache owns the final bitmap, so a swipe only draws a texture at its display size. */
internal class GridTile(private val radius: Float, private val stroke: Float) : Transformation {
    override val cacheKey = "grid-tile:$radius:$stroke"

    override suspend fun transform(input: Bitmap, size: coil.size.Size): Bitmap {
        val width = (size.width as? Dimension.Pixels)?.px ?: return input
        val height = (size.height as? Dimension.Pixels)?.px ?: return input
        val w = width.toFloat()
        val h = height.toFloat()
        val scale = maxOf(w / input.width, h / input.height)
        val crop = BitmapShader(input, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
        crop.setLocalMatrix(Matrix().apply {
            setScale(scale, scale)
            postTranslate((w - input.width * scale) * .5f, (h - input.height * scale) * .5f)
        })
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { shader = crop }
        // Only this grid uses these tiles. Flatten transparent pixels and the four
        // corners onto its solid background once, without altering the source image.
        val result = createBitmap(width, height, hasAlpha = false)
        result.eraseColor(Ink.toArgb())
        val canvas = Canvas(result)
        canvas.drawRoundRect(0f, 0f, w, h, radius, radius, paint)
        paint.shader = null
        paint.style = Paint.Style.STROKE
        paint.color = 0x24ffffff
        paint.strokeWidth = stroke
        val inset = stroke * .5f
        canvas.drawRoundRect(inset, inset, w-inset, h-inset, radius-inset, radius-inset, paint)
        return result
    }
}

@Composable internal fun GridCover(item: Title, modifier: Modifier, prints: GridPrintCache? = null) {
    val artwork = LocalArtwork.current
    val density = LocalDensity.current
    val request = remember(item.poster, artwork, density) {
        artwork?.request(item.poster)?.newBuilder()
            ?.transformations(with(density) { GridTile(7.dp.toPx(), kotlin.math.ceil(.5.dp.toPx())) })
            ?.allowConversionToBitmap(false)
            ?.build()
    }
    var failed by remember(request) { mutableStateOf(false) }
    if (request == null || artwork == null || failed) {
        Box(modifier.then(coverFrame)) { Print(item, cache = prints) }
        return
    }
    // Animated drawables keep their normal painter and rounded clip.
    var needsClip by remember(request) { mutableStateOf(false) }
    AsyncImage(
        model = request, contentDescription = null, imageLoader = artwork.loader,
        modifier = modifier.then(if (needsClip) coverFrame else Modifier.clearAndSetSemantics {}),
        contentScale = ContentScale.Crop, clipToBounds = false,
        filterQuality = if (needsClip) FilterQuality.Low else FilterQuality.None,
        placeholder = GridPlaceholder,
        onSuccess = { needsClip = it.result.drawable !is BitmapDrawable },
        onError = { failed = true }
    )
}
