package app.tastelog.mobile
import androidx.core.content.edit

import android.Manifest
import android.app.*
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.widget.RemoteViews
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import java.time.LocalTime
import java.time.ZonedDateTime

internal enum class Shortcut {
    ADD, SEARCH, DIARY;

    val action get() = "app.tastelog.mobile.shortcut.$name"

    fun launch(context: Context): PendingIntent = PendingIntent.getActivity(
        context, ordinal,
        Intent(context, MainActivity::class.java).setAction(action)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
}

// Only ever expose navigation. No library data or authenticated operations in RemoteViews.
class ShelfWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = RemoteViews(context.packageName, R.layout.shelf_widget).apply {
            setOnClickPendingIntent(R.id.shelf_add, Shortcut.ADD.launch(context))
            setOnClickPendingIntent(R.id.shelf_search, Shortcut.SEARCH.launch(context))
            setOnClickPendingIntent(R.id.shelf_diary, Shortcut.DIARY.launch(context))
        }
        manager.updateAppWidget(ids, views)
    }
}

@Composable internal fun PhoneActions(vm: Session) {
    val controls = LocalPhone.current
    val target = controls.shortcut ?: return
    LaunchedEffect(target, vm.busy) {
        if (vm.busy) return@LaunchedEffect
        controls.shortcut = null
        if (vm.editor != null || vm.received != null || vm.blocked) {
            vm.message = "Finish your current changes first."
            return@LaunchedEffect
        }
        when (target) {
            Shortcut.SEARCH -> vm.search()
            Shortcut.DIARY -> vm.switch(Section.DIARY)
            Shortcut.ADD -> vm.open(Editor.Add)
        }
    }
}

private const val ALARM = "app.tastelog.mobile.DIARY_REMINDER"
private const val CHANNEL = "diary-reminder"
private const val NOTICE = 741
internal const val DEFAULT_MINUTE = 20 * 60
internal val Context.deviceOptions get() = getSharedPreferences("phone-controls", Context.MODE_PRIVATE)
internal val Context.reminderMinute get() = deviceOptions.getInt("reminder", -1)

// Resolve the local calendar date again each day, including across daylight saving transitions.
internal fun nextReminder(now: ZonedDateTime, minute: Int): ZonedDateTime {
    val time = LocalTime.ofSecondOfDay(minute * 60L)
    fun onDay(days: Long) = now.toLocalDate().plusDays(days).atTime(time).atZone(now.zone)
    return onDay(0).takeIf { it.isAfter(now) } ?: onDay(1)
}

private fun Context.reminderIntent() = PendingIntent.getBroadcast(
    this, NOTICE, Intent(this, DiaryReminder::class.java).setAction(ALARM), PendingIntent.FLAG_IMMUTABLE
)

internal fun Context.canNotify(): Boolean {
    if (Build.VERSION.SDK_INT >= 33 &&
        checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
    val manager = getSystemService(NotificationManager::class.java) ?: return false
    return manager.areNotificationsEnabled() &&
        manager.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
}

internal fun Context.scheduleReminder(minute: Int) {
    require(minute in 0 until 1440)
    deviceOptions.edit { putInt("reminder", minute) }
    getSystemService(AlarmManager::class.java)?.setAndAllowWhileIdle(
        AlarmManager.RTC_WAKEUP, nextReminder(ZonedDateTime.now(), minute).toInstant().toEpochMilli(),
        reminderIntent()
    )
}

internal fun clearPhoneReminders(context: Context) {
    if (context.reminderMinute < 0) return
    context.deviceOptions.edit { remove("reminder") }
    context.getSystemService(AlarmManager::class.java)?.cancel(context.reminderIntent())
    context.getSystemService(NotificationManager::class.java)?.cancel(NOTICE)
}

class DiaryReminder : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val minute = context.reminderMinute
        if (minute !in 0 until 1440) return
        context.scheduleReminder(minute)
        if (intent.action != ALARM || !context.canNotify()) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(NotificationChannel(
            CHANNEL, "Diary reminders", NotificationManager.IMPORTANCE_LOW
        ))
        val notice = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.notification_books)
            .setContentTitle("TasteLog")
            .setContentText("Take a moment for your diary.")
            .setVisibility(Notification.VISIBILITY_SECRET)
            .setContentIntent(Shortcut.DIARY.launch(context))
            .setAutoCancel(true)
            .build()
        try {
            manager.notify(NOTICE, notice)
        } catch (_: SecurityException) {
            // Android can revoke notification permission between the check and delivery.
        }
    }
}
