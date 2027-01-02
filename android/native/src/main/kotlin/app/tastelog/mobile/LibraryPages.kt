package app.tastelog.mobile

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import kotlinx.coroutines.flow.collectLatest

/** Built once off the main thread for each committed or projected snapshot. */
internal class LibraryPages(val library: Library, val day: LocalDate = LocalDate.now()) {
    val index = buildMap {
        library.titles.forEach { put(it.id, it) }
        library.historyOnly.forEach { put(it.id, it) }
    }
    val visible = library.titles.filter { it.type in library.categories }
    val browse = BrowseIndex(visible)
    val home = homeContent(library, visible, day)
    val entries = visibleDiary(library, index)
    val diaryGroups = entries.groupBy { it.diaryDate()?.toString()?.take(7).orEmpty() }
}

/**
 * Keep a display list for each visited page. Changing placement via a layer property lets
 * RenderThread reuse existing content without laying out and drawing every visible cell.
 * Inactive pages stay outside the viewport and are excluded from focus and accessibility.
 */
@Composable internal fun LibraryTabs(vm: Session, pages: LibraryPages) {
    val focus = LocalFocusManager.current
    val visited = remember { mutableStateListOf(vm.section) }
    var selected by remember { mutableStateOf(vm.section) }
    val translation = remember { Animatable(0f) }
    LaunchedEffect(vm) {
        snapshotFlow { vm.section }.collectLatest { destination ->
            if (destination != selected) {
                // Show the new dock selection immediately. Start page work at the next
                // frame boundary so an expensive first visit can't hold up touch feedback.
                withFrameNanos { }
                if (!vm.searchFocus) focus.clearFocus()
                val direction = destination.ordinal.compareTo(selected.ordinal)
                if (destination !in visited) visited.add(destination)
                selected = destination
                translation.snapTo(direction.toFloat())
            }
            if (translation.value != 0f) translation.animateTo(0f, tween(155))
        }
    }
    val dir = if (androidx.compose.ui.platform.LocalLayoutDirection.current == LayoutDirection.Ltr) 1 else -1
    Box(Modifier.fillMaxSize().clipToBounds()) {
        visited.forEach { tab ->
            key(tab) {
                val access = if (selected == tab) Modifier else
                    Modifier.clearAndSetSemantics { }.focusProperties { canFocus = false }
                Box(Modifier.fillMaxSize().graphicsLayer {
                    alpha = if (tab == selected) 1f else 0f
                    translationX = if (tab == selected) dir * 12.dp.toPx() * translation.value else size.width * 2
                }.then(access)) {
                    LibraryTab(tab, vm, pages)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun LibraryTab(tab: Section, vm: Session, pages: LibraryPages) {
    val lib = pages.library
    when (tab) {
        Section.HOME -> key(vm.layout) {
            val content: @Composable () -> Unit = {
                if (vm.layout == "Bookshelf") Bookshelf(vm, lib, pages.visible, pages.home)
                else AlternateHome(vm, lib, pages.visible)
            }
            if (vm.preview || vm.blocked) content()
            else PullToRefreshBox(isRefreshing = vm.busy, onRefresh = vm::refresh) { content() }
        }
        Section.LIBRARY -> Collection(vm, pages.visible, lib.categories, pages.browse)
        Section.DIARY -> Diary(vm, pages)
        Section.LISTS -> Lists(vm, lib, pages.index)
    }
}
