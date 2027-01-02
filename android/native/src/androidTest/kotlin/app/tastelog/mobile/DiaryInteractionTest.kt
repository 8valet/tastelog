package app.tastelog.mobile

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/** In-memory demo only. Use a compact emulator (360 dp wide), never a signed-in build. */
@RunWith(AndroidJUnit4::class)
class DiaryInteractionTest {
    @get:Rule val app = createAndroidComposeRule<MainActivity>()

    private fun await(matcher: SemanticsMatcher): SemanticsNodeInteraction {
        app.waitUntil(timeoutMillis = 10_000) {
            app.onAllNodes(matcher).fetchSemanticsNodes().size == 1
        }
        return app.onNode(matcher)
    }

    private fun tap(text: String) =
        await(hasText(text) and hasClickAction() and isEnabled()).performClick()

    @Before fun openDemo() {
        await(hasText("Explore demo") and isEnabled()).performScrollTo().performClick()
        await(hasText("DEMO")).assertIsDisplayed()
    }

    @Test fun hiddenSearchLeavesBackToTheVisibleTab() {
        for ((tab, action) in listOf("Diary" to "Search diary", "Lists" to "Search lists")) {
            tap(tab)
            await(hasContentDescription(action)).performClick()
            await(hasContentDescription("Close search")).assertIsDisplayed()
            tap("Library")
            await(hasContentDescription("Quick edit mode")).assertIsDisplayed()
            app.runOnIdle { app.activity.onBackPressedDispatcher.onBackPressed() }
            await(hasText("Night Shelf")).assertIsDisplayed()

            tap(tab)
            await(hasContentDescription("Close search")).assertIsDisplayed()
            app.runOnIdle { app.activity.onBackPressedDispatcher.onBackPressed() }
            await(hasContentDescription(action)).assertIsDisplayed()
        }
    }

    @Test fun calendarOpensLoggedDayThenMonthAndClearsFilter() {
        tap("Diary")
        await(hasText("Winter Orchard")).assertIsDisplayed()
        await(hasContentDescription("Filter by date") and isEnabled()).performClick()
        await(hasText("Entries by category")).performScrollTo().assertIsDisplayed()

        // The demo logs Paper Skies yesterday, which can be in a different month or year.
        val today = LocalDate.now()
        val day = today.minusDays(1)
        if (YearMonth.from(day) != YearMonth.from(today)) {
            await(hasContentDescription("Previous active month") and isEnabled()).performScrollTo().performClick()
        }
        val label = day.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL)) + ", 1 entry"
        await(hasContentDescription(label) and hasClickAction()).performScrollTo().assertIsDisplayed()
            .performTouchInput { click() }
        val clear = hasContentDescription("Clear date") and hasClickAction()
        await(clear and hasText(day.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)))).assertIsDisplayed()
        app.onNodeWithText("Paper Skies").assertIsDisplayed()
        app.onNodeWithText("Winter Orchard").assertDoesNotExist()

        await(hasContentDescription("Monthly insights") and hasClickAction()).performClick()
        await(hasText("Show month") and hasClickAction()).performScrollTo().performClick()
        await(clear and hasText(day.format(DateTimeFormatter.ofPattern("MMMM yyyy")))).performClick()
        app.onNode(clear).assertDoesNotExist()
        await(hasText("Winter Orchard")).assertIsDisplayed()
    }

    @Test fun dragAcrossTwoTitlesAndSaveTheNewPrivateOrder() {
        tap("Lists")
        tap("Quiet Sundays")
        tap("Edit list")
        val fields = await(hasTestTag("editor-fields"))
        fields.performScrollToNode(hasText("Selected only (3)"))
        tap("Selected only (3)")
        fields.performScrollToNode(hasContentDescription("Drag Winter Orchard"))
        val first = await(hasContentDescription("Drag Sound of Slate")).assertIsDisplayed()
        val last = await(hasContentDescription("Drag Winter Orchard")).assertIsDisplayed()
        val distance = last.fetchSemanticsNode().boundsInRoot.center - first.fetchSemanticsNode().boundsInRoot.center
        assertTrue(distance.y > 0)
        first.performTouchInput { swipe(center, center + distance, durationMillis = 450) }
        await(hasContentDescription("Move Sound of Slate down") and isNotEnabled()).assertExists()
        app.onNodeWithContentDescription("Move Small Hours up").assertIsNotEnabled()
        app.onNodeWithTag("editor-save").assertIsEnabled().performClick()
        app.waitUntil(timeoutMillis = 10_000) {
            app.onAllNodesWithTag("editor-save").fetchSemanticsNodes().isEmpty()
        }
        await(hasText("3 titles · Private")).assertIsDisplayed()
        val order = listOf("Small Hours", "Winter Orchard", "Sound of Slate")
        val tops = order.map { await(hasText(it)).fetchSemanticsNode().boundsInRoot.top }
        assertTrue(tops.zipWithNext().all { (a, b) -> a < b })
    }
}
