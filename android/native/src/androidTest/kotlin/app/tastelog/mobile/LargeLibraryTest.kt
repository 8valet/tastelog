package app.tastelog.mobile

import androidx.activity.ComponentActivity
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.lifecycle.ViewModelProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Synthetic phone-size fixture, including a long list description. Disposable emulator only. */
@RunWith(AndroidJUnit4::class)
class LargeLibraryTest {
    @get:Rule val app = createAndroidComposeRule<ComponentActivity>()
    private val seed = parseLibrary(Demo().snapshot())
    private val titles = List(1292) { n ->
        val type = mediaTypes[n%5]
        val name = if (n<1260) "Sample $n" else "Zephyr $n"
        Title("fiction:$n",type,name,year=2000+n%25,status="backlog")
    }

    @Test fun fourColumnsAndJumpWorkAcross1292Titles() {
        val vm = app.runOnUiThread { ViewModelProvider(app.activity)[Session::class.java] }
        app.setContent { MaterialTheme(colorScheme=Scheme) { Collection(vm,titles,mediaTypes.take(5)) } }
        app.onNodeWithContentDescription("Display and sorting").performClick()
        app.onNodeWithText("4").performClick()
        app.onNodeWithText("Show 1292 titles").performClick()
        app.waitForIdle()
        val a = app.onNodeWithText("Sample 0").fetchSemanticsNode().boundsInRoot.top
        val d = app.onNodeWithText("Sample 3").fetchSemanticsNode().boundsInRoot.top
        org.junit.Assert.assertEquals(a,d,1f)
        app.onNode(hasScrollToIndexAction()).performScrollToIndex(850)
        app.waitForIdle()
        app.onNodeWithContentDescription("Jump to letter").performClick()
        app.onNodeWithText("Z").performClick()
        app.waitForIdle()
        app.onNodeWithText("Zephyr 1260").assertIsDisplayed()
        app.onNodeWithContentDescription("Jump to letter").assertTextEquals("Z")
        app.runOnUiThread { vm.setColumns(3) }
    }

    @Test fun listPreviewLeavesRoomForTitles() {
        val vm = app.runOnUiThread { ViewModelProvider(app.activity)[Session::class.java] }
        val list = Shelf("list:test","A very long introduction","A new fictional description. ".repeat(36),
            seed.titles.map { it.id })
        app.waitUntil(10000) { !vm.busy }
        app.runOnUiThread { vm.explore() }
        app.waitUntil(10000) { vm.data != null }
        app.setContent { MaterialTheme(colorScheme=Scheme) { ListPage(vm,list,seed.titles.associateBy { it.id }) } }
        app.onNodeWithText("Read more").assertIsDisplayed()
        app.onNodeWithText("Paper Skies").assertIsDisplayed()
        app.onNodeWithText("Read more").performClick()
        app.onNodeWithText("Show less").performScrollTo().performClick()
    }
}
