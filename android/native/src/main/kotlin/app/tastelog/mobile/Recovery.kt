package app.tastelog.mobile

import android.app.ActivityManager
import android.app.Application
import android.app.ApplicationExitInfo
import android.os.Build
import androidx.core.content.edit

// Read only Android's exit reason for our own process. Keep one timestamp, no stack traces,
// exception messages, title names or external crash reports. Older phones use the same atomic
// offline recovery path without guessing why the process ended.
internal fun previousFailure(app: Application): Boolean {
    if (Build.VERSION.SDK_INT < 30) return false
    return runCatching {
        val last = app.getSystemService(ActivityManager::class.java)
            ?.getHistoricalProcessExitReasons(app.packageName, 0, 1)?.firstOrNull() ?: return false
        if (last.reason !in setOf(
                ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE,
                ApplicationExitInfo.REASON_ANR
            )) return false
        val prefs = app.getSharedPreferences("phone-recovery", 0)
        if (prefs.getLong("seen", 0) >= last.timestamp) return false
        prefs.edit { putLong("seen", last.timestamp) }
        true
    }.getOrDefault(false)
}
