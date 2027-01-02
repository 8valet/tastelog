package app.tastelog.mobile

import android.app.Notification
import android.app.NotificationManager
import android.content.pm.ApplicationInfo
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.ZonedDateTime
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Requires an explicitly opted-in, disposable package with its own notification permission. */
@RunWith(AndroidJUnit4::class)
class ReminderDeliveryTest {
    @get:Rule val ui = createAndroidComposeRule<ComponentActivity>()

    @Test fun scheduledAlarmPostsPrivateReminderAndCancellationClearsIt() {
        val app = ui.activity.application
        assumeTrue(app.packageName == "app.tastelog.mobile.testbed" &&
            app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        assertTrue(app.canNotify())
        assertEquals(-1, app.reminderMinute)
        val manager = requireNotNull(app.getSystemService(NotificationManager::class.java))
        val due = ZonedDateTime.now().plusSeconds(5).plusMinutes(1)
        val minute = due.hour * 60 + due.minute
        try {
            ui.runOnUiThread { app.scheduleReminder(minute) }
            val end = SystemClock.elapsedRealtime() + 135_000
            while (manager.activeNotifications.isEmpty() && SystemClock.elapsedRealtime() < end) {
                SystemClock.sleep(350)
            }
            val posted = manager.activeNotifications.singleOrNull()?.notification
            assertNotNull("Android did not deliver the reminder within 135 seconds", posted)
            requireNotNull(posted)
            assertEquals(Notification.VISIBILITY_SECRET, posted.visibility)
            assertEquals("TasteLog", posted.extras.getCharSequence(Notification.EXTRA_TITLE).toString())
            assertEquals("Take a moment for your diary.", posted.extras.getCharSequence(Notification.EXTRA_TEXT).toString())
            assertEquals(app.packageName, posted.contentIntent?.creatorPackage)
            assertEquals(minute, app.reminderMinute)
        } finally {
            ui.runOnUiThread { clearPhoneReminders(app) }
        }
        val end = SystemClock.elapsedRealtime() + 5_000
        while (manager.activeNotifications.isNotEmpty() && SystemClock.elapsedRealtime() < end) {
            SystemClock.sleep(100)
        }
        assertTrue(manager.activeNotifications.isEmpty())
        assertEquals(-1, app.reminderMinute)
    }
}
