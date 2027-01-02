package app.tastelog.mobile

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.Rule
import org.junit.Test

class TabGestureTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    @Test fun horizontalSwipeChangesTabsAndKeepsNavigationAccessible() {
        ui.waitUntil(15_000) { ui.onAllNodesWithText("Explore demo").fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText("Explore demo").performScrollTo().performClick()
        ui.waitUntil(15_000) { ui.onAllNodesWithText("Night Shelf").fetchSemanticsNodes().isNotEmpty() }
        ui.onNode(hasText("Lists") and hasClickAction()).performClick()
        ui.waitForIdle()
        ui.onNode(hasText("Lists") and hasClickAction()).assertIsSelected()
        ui.onRoot().performTouchInput {
            val y = height * .74f
            swipe(Offset(width*.16f,y),Offset(width*.84f,y),320)
        }
        ui.waitForIdle()
        ui.onNode(hasText("Diary") and hasClickAction()).assertIsSelected()
        ui.onNodeWithContentDescription("Filter by date").assertIsDisplayed()
        ui.onNodeWithContentDescription("Add title").assertHeightIsAtLeast(androidx.compose.ui.unit.Dp(48f))
    }
}
