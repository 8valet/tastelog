package app.tastelog.mobile

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Run on a clean emulator. Each activity opens its own in-memory demo, with no sign-in. */
@RunWith(AndroidJUnit4::class)
class NativeFlowsTest {
    @get:Rule val app = createAndroidComposeRule<MainActivity>()

    private fun await(matcher: SemanticsMatcher): SemanticsNodeInteraction {
        app.waitUntil(timeoutMillis = 10_000) {
            app.onAllNodes(matcher).fetchSemanticsNodes().size == 1
        }
        return app.onNode(matcher)
    }

    private fun tap(text: String) = await(hasText(text) and hasClickAction() and isEnabled()).performClick()

    private fun waitForClose() {
        app.waitUntil(timeoutMillis = 10_000) {
            app.onAllNodesWithTag("editor-save").fetchSemanticsNodes().isEmpty()
        }
    }

    private fun save() {
        app.onNodeWithTag("editor-save").assertIsEnabled().performClick()
        waitForClose()
    }

    private fun openTitle(title: String, query: String) {
        tap("Library")
        app.onNodeWithText("Search your library", useUnmergedTree = true).assertExists()
        val input = app.onNode(hasSetTextAction())
        input.performTextInput(query)
        input.performImeAction()
        tap(title)
    }

    @Before fun openDemo() {
        await(hasText("Explore demo") and isEnabled()).performScrollTo().performClick()
        await(hasText("DEMO")).assertIsDisplayed()
        app.onNodeWithText("Night Shelf").assertIsDisplayed()
        app.onNodeWithText("Home").assertIsSelected()
    }

    @Test fun addFindRateAndLogMovie() {
        val title = "Lanterns at Noon"
        await(hasContentDescription("Add title") and isEnabled()).performClick()
        app.onNodeWithTag("editor-save").assertIsNotEnabled()
        app.onNodeWithTag("field-Title").performTextInput(title)
        save()

        await(hasContentDescription("Add title") and isEnabled())
        openTitle(title, "Lanterns")

        tap("Quick edit")
        app.onNodeWithContentDescription("4 stars").performClick()
        tap("Half star")
        app.onNodeWithText("3.5 / 5").assertExists()
        save()
        await(hasContentDescription("3.5 out of 5 stars")).assertExists()

        tap("Log a watch")
        app.onNodeWithContentDescription("5 stars").performClick()
        save()
        await(hasText("Log a watch") and hasClickAction() and isEnabled())
        // A private diary score must not replace the collection rating.
        app.onNodeWithContentDescription("3.5 out of 5 stars").assertExists()
        app.onNodeWithContentDescription("Back").performClick()
        tap("Diary")
        await(hasText(title)).assertIsDisplayed()
        tap(title)
        await(hasText(" · Private", substring = true)).assertExists()
    }

    @Test fun readingProgressValidatesPageCountAndSurvivesReopening() {
        openTitle("The Green Gate", "Green Gate")
        tap("Reading progress")
        val page = app.onNodeWithTag("field-Current page")
        page.assertTextContains("134")
        page.performTextReplacement("321")
        app.onNodeWithTag("editor-save").assertIsNotEnabled()
        page.performTextReplacement("135")
        save()
        tap("Reading progress")
        page.assertTextContains("135")
        app.onNodeWithTag("editor-save").assertIsNotEnabled()
    }

    @Test fun libraryKeepsScrollAndFilterWhenSwitchingTabsAndReturningFromDetails() {
        tap("Library")
        val last = "Small Hours"
        app.onNode(hasScrollToIndexAction()).performScrollToIndex(17)
        await(hasText(last)).assertIsDisplayed()
        tap("Diary")
        await(hasText("Diary") and hasClickAction() and isSelected())
        tap("Library")
        await(hasText(last)).assertIsDisplayed()
        tap("In progress")
        tap("High Season")
        await(hasContentDescription("Back")).performClick()
        await(hasText("In progress") and isSelected())
        await(hasText("High Season")).assertIsDisplayed()
    }

    @Test fun newListPreservesOrderAndPrivacy() {
        tap("Lists")
        tap("New list")
        val name = "Side by Side"
        val input = app.onNodeWithTag("field-List name")
        input.performTextInput(name)
        input.performImeAction()
        val fields = app.onNodeWithTag("editor-fields")
        for (choice in listOf("Winter Orchard", "Paper Skies", "Selected only (2)")) {
            fields.performScrollToNode(hasText(choice))
            tap(choice)
        }
        fields.performScrollToNode(hasContentDescription("Move Paper Skies up"))
        app.onNodeWithContentDescription("Move Paper Skies up").performClick()
        save()
        await(hasText(name)).assert(hasText("2 titles · Private")).performClick()
        await(hasText("Edit list")).assertExists()
        val first = app.onNodeWithText("Paper Skies").fetchSemanticsNode()
        val second = app.onNodeWithText("Winter Orchard").fetchSemanticsNode()
        org.junit.Assert.assertTrue(first.boundsInRoot.top < second.boundsInRoot.top)
    }

    @Test fun unsavedTitleCanBeKeptOrDiscarded() {
        val draft = "Unfinished Map"
        await(hasContentDescription("Add title") and isEnabled()).performClick()
        app.onNodeWithTag("field-Title").performTextInput(draft)
        // The IME can still be moving the sheet after the last keystroke.
        app.onNodeWithContentDescription("Close").performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        tap("Keep editing")
        app.onNodeWithTag("field-Title").assertTextContains(draft)
        app.onNodeWithContentDescription("Close").performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        tap("Discard")
        waitForClose()
        app.onNodeWithContentDescription("Add title").performClick()
        app.onNodeWithTag("field-Title").assertTextContains("")
        app.onNodeWithTag("editor-save").assertIsNotEnabled()
    }

    @Test fun gamesAddSearchReviewAndRemember() {
        tap("Library")
        await(hasContentDescription("Choose category")).performClick()
        tap("Games")
        await(hasContentDescription("Add title") and isEnabled()).performClick()
        await(hasText("Games") and hasText("Collection")).assertExists()
        app.onNodeWithTag("field-Title").performTextInput("Night")
        app.onNodeWithTag("field-Title").performImeAction()
        tap("Search demo catalog")
        val fields = app.onNodeWithTag("editor-fields")
        fields.performScrollToNode(hasText("Midnight Crossing"))
        tap("Midnight Crossing")
        await(hasText("Add privately")).assertIsEnabled()
        save()
        await(hasText("Midnight Crossing")).assertIsDisplayed()
        tap("Home")
        await(hasText("Night Shelf")).assertIsDisplayed()
        await(hasContentDescription("Add title") and isEnabled()).performClick()
        await(hasText("Collection") and hasText("Games")).assertExists()
    }

    @Test fun privateFavoritesAndListMembershipFromTitle() {
        openTitle("Lower Tide","Lower")
        tap("Favorite")
        tap("Add favorite")
        await(hasText("Favorited")).assertIsDisplayed()
        tap("Save to list")
        tap("Quiet Sundays")
        tap("Add to list")
        await(hasText("Save to list") and hasClickAction() and isEnabled()).performClick()
        await(hasText("Quiet Sundays") and hasContentDescription("Already on list")).assertExists()
    }

    @Test fun continueEpisodeAndCustomizeHome() {
        await(hasContentDescription("Log S1 E4 for High Season")).performClick()
        save()
        await(hasText("Log S1 E5")).assertIsDisplayed()
        await(hasContentDescription("Settings")).performClick()
        tap("Bookshelf sections")
        await(hasContentDescription("Move Continue down")).performScrollTo().performClick()
        await(hasContentDescription("Move Up next up")).assertIsNotEnabled()
        await(hasText("Reset order") and isEnabled()).performScrollTo()
            .performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        await(hasContentDescription("Move Continue up") and isNotEnabled()).assertExists()
    }

    @Test fun sharedLinkRequiresReviewAndNeverAutoSaves() {
        val send = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
            type="text/plain"
            putExtra(android.content.Intent.EXTRA_TEXT,"https://www.themoviedb.org/tv/456")
            setClass(app.activity,MainActivity::class.java)
            addFlags(android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        app.runOnUiThread { app.activity.startActivity(send) }
        tap("Open Quick Add")
        await(hasText("Look up shared title")).assertExists()
        app.onNodeWithTag("editor-save").assertIsNotEnabled()
        app.onNodeWithContentDescription("Close").performClick()
        waitForClose()
        await(hasText("18 titles",substring = true)).assertIsDisplayed()
    }
}
