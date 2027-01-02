package app.tastelog.mobile

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** All controls operate on in-memory fixtures. Never change device-wide text settings. */
@RunWith(AndroidJUnit4::class)
class AdaptiveControlsTest {
    @get:Rule val app = createAndroidComposeRule<ComponentActivity>()

    @Test fun doubleTextKeepsProfileCountsAndTabNamesWhole() {
        val library = parseLibrary(Demo().snapshot())
        val home = HomeContent(emptyList(), emptyMap(), emptyList(), 6, 6, emptyMap())
        var opened = false
        app.setContent {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 2f)) {
                MaterialTheme(colorScheme = Scheme) {
                    Column(Modifier.width(320.dp)) {
                        ShelfProfile(library, 18, home) { opened = true }
                        for (item in Section.entries) Box(Modifier.width(60.dp)) { DockCaption(item.caption) }
                    }
                }
            }
        }
        for (label in Section.entries.map { it.caption } + listOf("18 titles", "7 collections")) {
            val lines = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
            app.onNodeWithText(label).assertIsDisplayed()
                .performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(lines) }
            assertEquals(label, 1, lines.single().lineCount)
            assertTrue(label, !lines.single().didOverflowWidth)
        }
        app.onNodeWithText("6 entries this month").assertIsDisplayed().performClick()
        app.runOnIdle { assertTrue(opened) }
    }

    @Test fun largeTextKeepsBothHomeActionsReachableOnCompactPhones() {
        val calls = mutableListOf<String>()
        app.setContent {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 2f)) {
                MaterialTheme(colorScheme = Scheme) {
                    Box(Modifier.width(320.dp)) {
                        HomeToolbar(true, { calls.add("Search library") }, { calls.add("Settings") })
                    }
                }
            }
        }
        val labels = listOf("Search library", "Settings")
        app.onNodeWithText("DEMO").assertIsDisplayed()
        for (label in labels) {
            app.onNodeWithContentDescription(label).assertIsDisplayed()
                .assertWidthIsAtLeast(48.dp).assertHeightIsAtLeast(48.dp).performTouchInput { click() }
        }
        app.runOnIdle { assertEquals(labels, calls) }
    }

    @Test fun narrowCalendarExposesFullSizeActiveDaysWithCountsAndSelectedState() {
        val month = YearMonth.of(2028, 2)
        val data = DiaryMonth(month, mapOf(29 to 2, 28 to 1), 2, mapOf("books" to 3), null, 0, 0L, emptyList())
        val formatter = DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL)
        var selected = ""
        app.setContent {
            MaterialTheme(colorScheme = Scheme) {
                Box(Modifier.width(320.dp)) {
                    DiaryDays(data, "2028-02-28") { selected = it }
                }
            }
        }
        val first = app.onNodeWithContentDescription(month.atDay(28).format(formatter) + ", 1 entry")
        val second = app.onNodeWithContentDescription(month.atDay(29).format(formatter) + ", 2 entries")
        first.assertIsSelected().assertWidthIsAtLeast(48.dp).assertHeightIsAtLeast(48.dp)
        second.assertIsNotSelected().assertWidthIsAtLeast(48.dp).assertHeightIsAtLeast(48.dp)
        assertTrue(first.fetchSemanticsNode().boundsInRoot.bottom <= second.fetchSemanticsNode().boundsInRoot.top)
        second.performTouchInput { click() }
        app.runOnIdle { assertEquals("2028-02-29", selected) }
    }

    @Test fun accessibleReorderActionsRespectListBoundariesAndUnavailableItems() {
        val books = listOf(Title("a", "books", "Paper Tide"), Title("b", "books", "Glass Bay"))
        val shelf = Shelf("list:books", "Island books", "", listOf("a", "unavailable", "b"))
        val library = Library(1L, books, emptyList(), listOf(shelf), listOf("books"), emptyList(), "Shelf")
        val editor = EditorActions(false, null, {}, {}, false, {})
        app.setContent { MaterialTheme(colorScheme = Scheme) { ListSheet(library, shelf, editor) } }
        val fields = app.onNodeWithTag("editor-fields")
        fields.performScrollToNode(hasText("Selected only (3)"))
        app.onNodeWithText("Selected only (3)").performClick()
        fields.performScrollToNode(hasContentDescription("Drag Glass Bay"))
        fun handle() = app.onNodeWithContentDescription("Drag Paper Tide")
        fun actions() = handle().fetchSemanticsNode().config[SemanticsActions.CustomActions]
        handle().assert(hasStateDescription("Position 1 of 2"))
        val down = actions().single()
        assertEquals("Move down", down.label)
        app.runOnIdle { assertTrue(down.action()) }
        handle().assert(hasStateDescription("Position 2 of 2"))
        assertEquals("Move up", actions().single().label)
        app.onNodeWithContentDescription("Move Paper Tide down").assertIsNotEnabled()
        app.onNodeWithTag("editor-save").assertIsEnabled()
    }
}
