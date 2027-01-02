package app.tastelog.mobile

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.StarHalf
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas as BitmapCanvas
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

@Composable
internal fun rememberGridRatings(size: Int): GridRatings {
    val density = LocalDensity.current
    val direction = LocalLayoutDirection.current
    val full = rememberVectorPainter(Icons.Rounded.Star)
    val half = rememberVectorPainter(Icons.AutoMirrored.Rounded.StarHalf)
    val border = rememberVectorPainter(Icons.Rounded.StarBorder)
    return remember(size, density, direction, full, half, border) {
        GridRatings(size, density, direction, full, half, border)
    }
}

/** One grid owns at most eleven small strips. No title or owner data is retained. */
@Stable
internal class GridRatings(
    private val sizeDp: Int,
    private val density: Density,
    private val direction: LayoutDirection,
    private val full: Painter,
    private val half: Painter,
    private val border: Painter
) {
    private val strips = arrayOfNulls<ImageBitmap>(11)
    private val rated = ColorFilter.tint(Paper)
    private val empty = ColorFilter.tint(Soft)
    private val width = with(density) { (5 * sizeDp).dp.roundToPx() }
    private val height = with(density) { sizeDp.dp.roundToPx() }
    private val side = minOf(width / 5f, height.toFloat())

    private fun strip(steps: Int): ImageBitmap {
        strips[steps]?.let { return it }
        val image = ImageBitmap(width, height)
        CanvasDrawScope().draw(density, direction, BitmapCanvas(image), Size(width.toFloat(), height.toFloat())) {
            val box = Size(side, side)
            repeat(5) { slot ->
                val remaining = steps - 2 * slot
                val painter = when {
                    remaining >= 2 -> full
                    remaining == 1 -> half
                    else -> border
                }
                val position = if (direction == LayoutDirection.Rtl) 4 - slot else slot
                translate(left = position * side) {
                    with(painter) { draw(box, colorFilter = if (remaining > 0) rated else empty) }
                }
            }
        }
        image.prepareToDraw()
        strips[steps] = image
        return image
    }

    @Composable
    fun Rating(value: Double) {
        // Match Stars for fractional ratings, including non-half values from older imports.
        val steps = when {
            !(value > 0.0) -> 0
            value >= 5.0 -> 10
            else -> value.toInt() * 2 + if (value % 1.0 == 0.0) 0 else 1
        }
        Canvas(Modifier.size((5 * sizeDp).dp, sizeDp.dp).clearAndSetSemantics {
            contentDescription = "$value out of 5 stars"
        }) {
            val available = minOf(size.width / 5f, size.height)
            if (available <= 0f) return@Canvas
            val image = strip(steps)
            if (available == side) drawImage(image)
            else scale(available / side, pivot = Offset.Zero) { drawImage(image) }
        }
    }
}
