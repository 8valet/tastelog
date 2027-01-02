package app.tastelog.mobile

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Clean emulator only. Never invokes a biometric dialog or grants notification permission. */
@RunWith(AndroidJUnit4::class)
class PhonePrivacyTest {
    @get:Rule val app = createAndroidComposeRule<MainActivity>()

    private fun waitFor(text: String) {
        app.waitUntil(timeoutMillis = 10_000) {
            app.onAllNodesWithText(text).fetchSemanticsNodes().size == 1
        }
    }

    @Test fun shortcutsCannotExposeContentWhenLockIsEnabled() {
        waitFor("Explore demo")
        app.onNodeWithText("Explore demo").performScrollTo().performClick()
        waitFor("Night Shelf")
        val options = app.activity.deviceOptions
        val previous = options.getBoolean("lock", false)
        assertEquals(-1, app.activity.reminderMinute)
        try {
            options.edit().putBoolean("lock", true).apply()
            app.activityRule.scenario.recreate()
            waitFor("Unlock TasteLog")
            Shortcut.DIARY.launch(app.activity).send()
            app.waitForIdle()
            app.onNodeWithText("Unlock TasteLog").assertIsDisplayed()
            app.onNodeWithText("Night Shelf").assertDoesNotExist()
            app.onNodeWithText("Diary").assertDoesNotExist()
        } finally {
            if (previous) options.edit().putBoolean("lock", true).apply()
            else options.edit().remove("lock").apply()
        }
    }
}
