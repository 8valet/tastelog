package app.tastelog.mobile

import android.app.TimePickerDialog
import android.os.Build
import android.text.format.DateFormat
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable internal fun PhoneSettings() {
    val controls = LocalPhone.current
    val context = LocalContext.current
    var picking by remember { mutableStateOf(false) }
    LaunchedEffect(controls) { controls.refreshReminder() }
    HorizontalDivider(color = Line)
    Text("Privacy and reminders", fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
    SettingToggle("App lock", if (Build.VERSION.SDK_INT >= 30)
        "Unlock with a fingerprint, face or screen lock when you return."
        else "Use your device screen lock when you return.", controls.gate.enabled) {
        if (it) controls.verify() else controls.disableLock()
    }
    controls.authHint?.let { Text(it, color = Soft) }
    val minute = controls.minute
    SettingToggle("Daily diary reminder", "A quiet local notification with no title details. Android may delay it.",
        minute >= 0) { if (it) picking = true else controls.schedule(-1) }
    if (minute >= 0) {
        val time = LocalTime.of(minute / 60, minute % 60).format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT))
        OutlinedButton(onClick = { picking = true }) { Text("Around $time · Change time") }
    }
    controls.hint?.let { Text(it, color = Soft) }
    if (picking) {
        DisposableEffect(context, minute) {
            val initial = if (minute < 0) DEFAULT_MINUTE else minute
            val picker = TimePickerDialog(context, { _, hour, min ->
                picking = false
                controls.schedule(hour * 60 + min)
            }, initial / 60, initial % 60, DateFormat.is24HourFormat(context))
            picker.setOnDismissListener { picking = false }
            picker.show()
            onDispose {
                picker.setOnDismissListener(null)
                picker.dismiss()
            }
        }
    }
    HorizontalDivider(color = Line)
    Text("Home screen shortcuts", fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
    Text("Long-press your home screen and choose Widgets → TasteLog shortcuts. Search, open your diary or add a title without showing your covers.", color = Soft, fontSize = 14.sp)
}

@Composable private fun SettingToggle(label: String, detail: String, checked: Boolean, change: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().toggleable(checked, role = Role.Switch, onValueChange = change),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(Modifier.weight(1f)) {
            Text(label)
            Text(detail, color = Soft, fontSize = 14.sp)
        }
        Switch(checked, onCheckedChange = null)
    }
}
