package app.tastelog.mobile

import androidx.activity.ComponentActivity
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.lifecycle.ViewModelProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Exercise actual flings and recycled covers on a compact, disposable emulator. */
@RunWith(AndroidJUnit4::class)
class CoverGridScrollTest {
    @get:Rule val app = createAndroidComposeRule<ComponentActivity>()

    @Test fun coverDragAndCancelledTouchLeaveLongPressForQuickEdit() {
        // Quick edit needs a loaded revision. Use only the in-memory fictional library.
        val vm = app.runOnUiThread { ViewModelProvider(app.activity)[Session::class.java] }
        app.runOnUiThread { vm.explore() }
        app.waitUntil(10_000) { vm.data != null && !vm.busy }
        val library = app.runOnUiThread {
            vm.switch(Section.LIBRARY)
            checkNotNull(vm.data)
        }
        app.setContent {
            MaterialTheme(colorScheme = Scheme) { Collection(vm, library.titles, library.categories) }
        }
        val grid = app.onNode(hasScrollToIndexAction())
        val title = library.titles.first()
        val cover = app.onNodeWithText(title.title)
        cover.assertIsDisplayed().performTouchInput {
            swipe(center, Offset(center.x, height * .1f), 180)
        }
        app.waitForIdle()
        assertTrue(grid.fetchSemanticsNode().config[SemanticsProperties.VerticalScrollAxisRange].value() > 0f)
        fun assertNoActivation() = app.runOnIdle {
            assertTrue(vm.panels.isEmpty())
            assertNull(vm.editor)
        }
        assertNoActivation()

        grid.performScrollToIndex(0)
        cover.assertIsDisplayed().performTouchInput {
            down(center)
            moveBy(Offset(0f, -2f))
            cancel()
        }
        assertNoActivation()
        cover.performTouchInput { longClick() }
        app.runOnIdle {
            assertEquals(Editor.Edit(title), vm.editor)
            assertTrue(vm.panels.isEmpty())
        }
    }

    @Test fun pinnedFilterPassesVerticalDragsToGridAndHandlesItsOwnTaps() {
        val titles = List(96) { n ->
            Title("drift:$n", "movies", "Drift $n", status = if (n % 2 == 0) "completed" else "active")
        }
        val vm = app.runOnUiThread {
            ViewModelProvider(app.activity)[Session::class.java].apply { switch(Section.LIBRARY) }
        }
        app.setContent { MaterialTheme(colorScheme = Scheme) { Collection(vm, titles, mediaTypes) } }

        val active = app.onNodeWithText("In progress")
        active.performClick()
        val grid = app.onNode(hasScrollToIndexAction())
        grid.performScrollToIndex(8)
        app.onNodeWithContentDescription("Jump to letter").assertIsDisplayed()
        val all = app.onNodeWithText("All").assertIsDisplayed()
        fun position() = grid.fetchSemanticsNode().config[SemanticsProperties.VerticalScrollAxisRange].value()
        val before = position()
        // Start on the filter and stay inside the screen, even with the search field collapsed.
        all.performTouchInput { swipe(center, Offset(center.x, center.y - height * 1.25f), 200) }
        app.waitForIdle()
        assertTrue("A vertical drag on the filter should move the covers", position() > before)
        active.assertIsSelected()

        // An actual touch exercises hit testing against the cover underneath the pinned row.
        all.performTouchInput { click() }
        all.assertIsSelected()
        app.onNodeWithText("Drift 0").assertIsDisplayed()
        app.runOnIdle { assertTrue(vm.panels.isEmpty()) }
    }

    @Test fun fastSwipesPreserveFilterAndRestoreTheCorrectFirstCover() {
        val titles = List(48) { n ->
            Title("orbit:$n", mediaTypes[n % mediaTypes.size], "Orbit $n",
                status = if (n % 2 == 0) "completed" else "active",
                rating = if (n == 1) 4.5 else null)
        }
        val vm = app.runOnUiThread {
            ViewModelProvider(app.activity)[Session::class.java].apply { switch(Section.LIBRARY) }
        }
        app.setContent { MaterialTheme(colorScheme = Scheme) { Collection(vm, titles, mediaTypes) } }

        val filter = app.onNodeWithText("In progress")
        filter.performClick()
        val first = app.onNodeWithText("Orbit 1")
        first.assertIsDisplayed()
        val grid = app.onNode(hasScrollToIndexAction())
        repeat(2) { grid.performTouchInput { swipeUp(durationMillis = 150) } }
        first.assertIsNotDisplayed()
        filter.assertIsSelected()

        // Allow for differences in fling distance across emulators and font scales.
        repeat(4) { grid.performTouchInput { swipeDown(durationMillis = 150) } }
        app.onNode(hasSetTextAction()).assertIsDisplayed()
        filter.assertIsSelected()
        first.assertIsDisplayed().assert(hasContentDescription("4.5 out of 5 stars"))
            .performTouchInput { click() }
        app.runOnIdle {
            assertEquals(listOf(Panel.Details(titles[1].id)), vm.panels)
        }
    }
}
