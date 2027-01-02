package app.tastelog.mobile

import android.net.ConnectivityManager
import android.net.Network
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.math.abs

/** Limit to root screens. Horizontal shelves get first refusal from Compose's child gesture pass. */
@Composable internal fun Modifier.tabGestures(vm: Session, root: Boolean): Modifier {
    if (!root) return this
    val layoutDirection = androidx.compose.ui.platform.LocalLayoutDirection.current
    return pointerInput(vm, layoutDirection) {
        var distance = 0f
        detectHorizontalDragGestures(
            onDragStart = { distance = 0f },
            onHorizontalDrag = { _, dx -> distance += dx },
            onDragEnd = {
                if (abs(distance) > maxOf(size.width * .20f, 64.dp.toPx()) &&
                    vm.panels.isEmpty() && vm.editor == null && !vm.searchFocus) {
                    val next = if ((distance < 0) == (layoutDirection == LayoutDirection.Ltr)) 1 else -1
                    Section.entries.getOrNull(vm.section.ordinal + next)?.let(vm::switch)
                }
            }
        )
    }
}

/** Retry in the unlocked foreground only. A private VPN may recover without an Android network change. */
@Composable internal fun Reconnect(vm: Session) {
    if (vm.preview || vm.blocked || (!vm.offline && vm.unsent == 0)) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val context = LocalContext.current
    LaunchedEffect(vm, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val signal = Channel<Unit>(Channel.CONFLATED)
            val manager = context.getSystemService(ConnectivityManager::class.java)
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) { signal.trySend(Unit) }
            }
            val registered = runCatching { manager?.registerDefaultNetworkCallback(callback) }.isSuccess
            try {
                var timeout = 10_000L
                while (true) {
                    withTimeoutOrNull(timeout) { signal.receive() }
                    kotlinx.coroutines.delay(900)
                    if (!vm.busy && vm.editor == null && !vm.blocked && !vm.reviewingSync) vm.refresh()
                    timeout = minOf(timeout * 2, 120_000L)
                }
            } finally {
                if (registered) runCatching { manager?.unregisterNetworkCallback(callback) }
                signal.close()
            }
        }
    }
}

@Composable internal fun SyncBar(vm: Session) {
    var review by rememberSaveable { mutableStateOf(false) }
    DisposableEffect(vm, review) {
        vm.reviewingSync = review
        onDispose { vm.reviewingSync = false }
    }
    var discard by remember { mutableStateOf(false) }
    val export = rememberLauncherForActivityResult(CreateDocument("application/json")) { uri ->
        uri?.let(vm::exportEdits)
    }
    val count = vm.unsent
    val note = if (count == 1) "1 phone edit" else "$count phone edits"
    Row(Modifier.fillMaxWidth().background(Sheet).padding(start=16.dp,end=6.dp),
        verticalAlignment=Alignment.CenterVertically) {
        val label = when {
            vm.conflict -> "Sync paused · $note"
            count > 0 -> if (vm.busy) "Syncing · $note" else "$note pending"
            else -> "Offline · Saved copy"
        }
        Text(label,Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },fontSize=14.sp)
        TextButton(onClick={if (count>0) review=true else vm.refresh()},enabled=!vm.busy) {
            Text(if(count>0) "Review" else "Retry")
        }
    }
    if (review && count>0) AlertDialog(
        onDismissRequest={review=false},
        title={ Text(note) },
        text={
            Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(10.dp)) {
                Text(when {
                    vm.conflict -> vm.error ?: "Another device changed the library."
                    vm.offline -> "Saved on this phone. Sync resumes when TasteLog is open and connected."
                    else -> vm.error ?: "Waiting to sync."
                })
                if (vm.conflict) Text("Check and retry syncs only when the affected titles and lists are unchanged.")
                vm.edits.forEach { Text(it,color=Paper) }
                HorizontalDivider(color=Line)
                Text("A JSON copy includes private edits. Keep it somewhere safe.")
                OutlinedButton({export.launch("TasteLog-phone-edits.json")},enabled=!vm.busy) { Text("Export edits") }
                TextButton({discard=true},enabled=!vm.busy) { Text("Use server copy…") }
            }
        },
        dismissButton={TextButton({review=false}) { Text("Close") }},
        confirmButton={TextButton({review=false;vm.resolve(false)}, enabled=!vm.busy) {
            Text(if(vm.conflict) "Check and retry" else "Sync now")
        }}
    )
    if (discard && count>0) AlertDialog(
        onDismissRequest={discard=false},title={Text("Discard pending edits?")},
        text={Text("This replaces phone changes with the latest server copy. Changes already received by the server will stay there.")},
        dismissButton={TextButton({discard=false}){Text("Cancel")}},
        confirmButton={TextButton({discard=false;review=false;vm.resolve(true)},enabled=!vm.busy){Text("Discard and reload")}}
    )
}
