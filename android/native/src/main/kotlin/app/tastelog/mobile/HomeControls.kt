package app.tastelog.mobile

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable internal fun HomeControls(vm: Session) {
    if (vm.layout != "Bookshelf") return
    var expanded by rememberSaveable { mutableStateOf(false) }
    val shown = vm.homeSections
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth()
            .semantics { stateDescription = if (expanded) "Expanded" else "Collapsed" }
            .clickable(role = Role.Button) { expanded = !expanded }.heightIn(min = 56.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Bookshelf sections")
                Text("${shown.size} shown · Reorder or hide", color = Soft, fontSize = 14.sp)
            }
            Icon(if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, null)
        }
        if (expanded) {
            for (id in shown + (defaultHomeSections - shown.toSet())) key(id) {
                val label = homeLabel(id)
                val i = shown.indexOf(id)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    val canToggle = i < 0 || shown.size > 1
                    Row(Modifier.weight(1f).heightIn(min = 52.dp)
                        .toggleable(i >= 0, enabled = canToggle, role = Role.Checkbox) { visible ->
                            vm.setHomeSections(if (visible) shown + id else shown - id)
                        },
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Checkbox(checked = i >= 0, enabled = canToggle, onCheckedChange = null)
                        Text(label, fontSize = 15.sp)
                    }
                    if (i >= 0) {
                        ActionIcon(Icons.Rounded.ArrowUpward, "Move $label up", i > 0) {
                            vm.setHomeSections(moveHomeSection(shown, id, -1))
                        }
                        ActionIcon(Icons.Rounded.ArrowDownward, "Move $label down", i < shown.lastIndex) {
                            vm.setHomeSections(moveHomeSection(shown, id, 1))
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("Empty sections hide automatically.", Modifier.weight(1f), color = Soft, fontSize = 13.sp)
                TextButton(onClick = { vm.setHomeSections(defaultHomeSections) },
                    enabled = shown != defaultHomeSections) { Text("Reset order") }
            }
        }
    }
}
