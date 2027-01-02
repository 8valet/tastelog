package app.tastelog.mobile

import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DragHandle
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LocalPinnableContainer
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Insert at the target rank, keeping inaccessible members in exactly the same slots. */
internal fun reorderTitles(ids: List<String>, visible: Set<String>, from: String, to: String): List<String> {
    if (from == to) return ids
    val order = ids.filterTo(arrayListOf()) { it in visible }
    val source = order.indexOf(from)
    val target = order.indexOf(to)
    if (source < 0 || target < 0) return ids
    order.add(target, order.removeAt(source))
    val moved = order.iterator()
    return ids.map { if (it in visible) moved.next() else it }
}

internal class ListDrag(private val list: LazyListState) {
    private var source by mutableStateOf<String?>(null)
    private var destination by mutableStateOf<String?>(null)
    private var movingDown by mutableStateOf(false)

    fun Modifier.highlight(id: String) = drawBehind {
        if (source == id) drawRect(Surface2)
        else if (destination == id) {
            val y = if (movingDown) size.height else 0f
            drawLine(Paper, Offset(0f, y), Offset(size.width, y), 3.dp.toPx())
        }
    }

    @Composable
    fun Handle(title: Title, enabled: Boolean, rank: Int, count: Int, drop: (String, String) -> Unit, move: (Int) -> Unit) {
        val onDrop by rememberUpdatedState(drop)
        val container = LocalPinnableContainer.current
        val scope = rememberCoroutineScope()
        Icon(Icons.Rounded.DragHandle, null,
            Modifier.size(48.dp).semantics(mergeDescendants = true) {
                contentDescription = "Drag ${title.title}"
                stateDescription = "Position ${rank + 1} of $count"
                if (!enabled) disabled()
                else customActions = buildList {
                    if (rank > 0) add(CustomAccessibilityAction("Move up") { move(-1); true })
                    if (rank < count - 1) add(CustomAccessibilityAction("Move down") { move(1); true })
                }
            }.pointerInput(title.id, enabled) {
                if (!enabled) return@pointerInput
                var y = 0f
                var start = 0
                var unpin: (() -> Unit)? = null
                var scroll: kotlinx.coroutines.Job? = null
                fun target() {
                    // Non-title fields use Compose's default non-string keys.
                    val row = list.layoutInfo.visibleItemsInfo.filter { it.key is String }
                        .minByOrNull { abs(y - it.offset - it.size / 2f) } ?: return
                    destination = row.key as String
                    movingDown = row.index > start
                }
                fun finish() {
                    scroll?.cancel()
                    unpin?.invoke()
                    unpin = null
                    source = null
                    destination = null
                }
                try {
                    detectDragGestures(
                        onDragStart = {
                            val row = list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == title.id }
                            if (row != null) {
                                val pin = container?.pin()
                                unpin = { pin?.release() }
                                source = title.id
                                start = row.index
                                y = row.offset + row.size / 2f
                                scroll = scope.launch {
                                    val edge = 36.dp.toPx()
                                    while (true) {
                                        delay(16)
                                        val info = list.layoutInfo
                                        val step = when {
                                            y < info.viewportStartOffset + edge -> -6.dp.toPx()
                                            y > info.viewportEndOffset - edge -> 6.dp.toPx()
                                            else -> 0f
                                        }
                                        if (step != 0f && list.scrollBy(step) != 0f) target()
                                    }
                                }
                            }
                        },
                        onDragCancel = ::finish,
                        onDragEnd = {
                            val to = destination
                            finish()
                            if (to != null && to != title.id) onDrop(title.id, to)
                        }
                    ) { change, amount ->
                        change.consume()
                        y += amount.y
                        target()
                    }
                } finally {
                    if (source == title.id) finish()
                }
            }.padding(12.dp), tint = if (enabled) Paper else Soft)
    }
}
