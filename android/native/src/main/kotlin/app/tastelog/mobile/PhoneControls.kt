package app.tastelog.mobile
import androidx.core.content.edit

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.hardware.biometrics.BiometricManager.Authenticators
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.view.View
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.RequiresApi
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// Only the preference persists. Each new activity must pass the gate again.
internal data class GateState(val enabled: Boolean, val locked: Boolean = enabled) {
    fun paused() = copy(locked = enabled)
    fun authenticated() = GateState(enabled = true, locked = false)
}

internal val LocalPhone = staticCompositionLocalOf<PhoneControls> { error("Missing phone controls") }

internal class PhoneControls : DefaultLifecycleObserver {
    private lateinit var activity: ComponentActivity
    private lateinit var confirmCredential: (Intent) -> Unit
    private lateinit var askNotification: (String) -> Unit
    private var auth: CancellationSignal? = null
    private var awaitingCredential = false
    private var waitingMinute: Int? = null
    var gate by mutableStateOf(GateState(false))
        private set
    var shortcut by mutableStateOf<Shortcut?>(null)
    var minute by mutableIntStateOf(-1)
        private set
    var hint by mutableStateOf<String?>(null)
        private set
    var authHint by mutableStateOf<String?>(null)
        private set

    fun attach(owner: ComponentActivity) {
        activity = owner
        gate = GateState(owner.deviceOptions.getBoolean("lock", false))
        val credential = owner.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            if (awaitingCredential) {
                awaitingCredential = false
                if (it.resultCode == Activity.RESULT_OK) approved()
                else authHint = "Verification canceled."
            }
        }
        confirmCredential = { credential.launch(it) }
        val notification = owner.registerForActivityResult(ActivityResultContracts.RequestPermission()) {
            val pending = waitingMinute
            waitingMinute = null
            if (pending != null) {
                if (it && owner.canNotify()) schedule(pending)
                else hint = "Allow notifications in Android settings to receive reminders."
            }
        }
        askNotification = { notification.launch(it) }
        owner.lifecycle.addObserver(this)
    }

    fun receive(intent: Intent) {
        shortcut = Shortcut.entries.firstOrNull { it.action == intent.action }
    }

    override fun onResume(owner: LifecycleOwner) {
        refreshReminder()
    }

    private fun maskContent() {
        if (gate.enabled && !gate.locked) {
            // Mask the existing frame synchronously, before the next Compose frame.
            activity.findViewById<View>(android.R.id.content)?.visibility = View.INVISIBLE
            gate = gate.paused()
        }
    }

    override fun onPause(owner: LifecycleOwner) = maskContent()

    override fun onStop(owner: LifecycleOwner) {
        // A successful prompt may race with the activity going into the background.
        maskContent()
        // A system credential activity on older Android releases stops our own activity.
        auth?.cancel()
        auth = null
    }

    fun revealGate() {
        activity.findViewById<View>(android.R.id.content)?.visibility = View.VISIBLE
    }

    fun disableLock() {
        if (gate.locked) return
        activity.deviceOptions.edit { remove("lock") }
        gate = GateState(false)
        authHint = null
    }

    private fun approved() {
        activity.deviceOptions.edit { putBoolean("lock", true) }
        authHint = null
        gate = gate.authenticated()
    }

    @Suppress("DEPRECATION")
    fun verify() {
        if (auth != null || awaitingCredential) return
        val manager = activity.getSystemService(KeyguardManager::class.java)
        authHint = null
        if (manager?.isDeviceSecure != true) {
            authHint = "Set up a screen lock in Android settings first."
            return
        }
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                prompt()
            } else {
                val request = manager.createConfirmDeviceCredentialIntent("Unlock TasteLog", null)
                if (request == null) authHint = "Device verification is unavailable."
                else {
                    awaitingCredential = true
                    confirmCredential(request)
                }
            }
        } catch (_: RuntimeException) {
            auth = null
            awaitingCredential = false
            authHint = "Device verification is unavailable."
        }
    }

    @RequiresApi(30)
    private fun prompt() {
        val signal = CancellationSignal()
        auth = signal
        activity.lifecycleScope.launch {
            try {
                val challenge = withContext(Dispatchers.IO) { newUnlockChallenge() }
                if (auth === signal && !signal.isCanceled) showPrompt(signal, challenge)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (auth === signal) {
                    auth = null
                    authHint = "Android could not prepare verification. Try again."
                }
            }
        }
    }

    @RequiresApi(30)
    private fun showPrompt(signal: CancellationSignal, challenge: UnlockChallenge) {
        BiometricPrompt.Builder(activity)
            .setTitle(if (gate.enabled) "Unlock TasteLog" else "Enable app lock")
            .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL)
            .build()
            .authenticate(BiometricPrompt.CryptoObject(challenge.signer), signal, activity.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    if (auth !== signal || signal.isCanceled) return
                    auth = null
                    val verified = try {
                        challenge.verify(result.cryptoObject?.signature)
                    } catch (_: Exception) {
                        false
                    }
                    if (verified) approved() else authHint = "Verification failed. Try again."
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    if (auth !== signal) return
                    auth = null
                    authHint = errString.toString()
                }
            })
    }

    fun refreshReminder() {
        minute = activity.reminderMinute
        if (minute >= 0) hint = if (activity.canNotify()) null
            else "Notifications are blocked in Android settings."
    }

    fun schedule(time: Int) {
        hint = null
        when {
            time < 0 -> {
                clearPhoneReminders(activity)
                minute = -1
            }
            activity.canNotify() -> {
                activity.scheduleReminder(time)
                minute = time
            }
            Build.VERSION.SDK_INT >= 33 -> {
                waitingMinute = time
                askNotification(Manifest.permission.POST_NOTIFICATIONS)
            }
            else -> hint = "Allow notifications in Android settings to receive reminders."
        }
    }
}

@Composable internal fun PhoneGate(phone: PhoneControls, content: @Composable () -> Unit) {
    val state = rememberSaveableStateHolder()
    if (phone.gate.locked) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Brand()
            Text("Your library is locked", style = MaterialTheme.typography.titleLarge)
            Button(onClick = phone::verify) { Text("Unlock TasteLog") }
            phone.authHint?.let { Text(it, color = Soft) }
        }
        SideEffect { phone.revealGate() }
    } else {
        CompositionLocalProvider(LocalPhone provides phone) {
            state.SaveableStateProvider("workspace", content)
        }
    }
}
