package app.tastelog.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import org.json.JSONObject

internal fun favoriteCommand(lib: Library, item: Title): JSONObject {
    require(!item.historical && item.type in lib.categories && lib.titles.any { it.id == item.id })
    val next = if (item.favorite != null) null else {
        val ranks = lib.titles.filter { it.type == item.type }.mapNotNull { it.favorite }.toSet()
        val last = ranks.maxOrNull() ?: 0
        if (last < 10000) last + 1 else (1..10000).first { it !in ranks }
    }
    // A narrow record edit leaves existing ranks, visibility and the private like untouched.
    return jsonObject("op" to "edit", "workId" to item.id, "patch" to jsonObject("favorite" to next))
}

internal fun membershipCommand(shelf: Shelf, item: Title): JSONObject {
    require(!item.historical)
    val ids = if (item.id in shelf.workIds) shelf.workIds - item.id else shelf.workIds + item.id
    return listCommand(shelf.copy(workIds = ids))
}

@Composable private fun SaveProblem(editor: EditorActions) {
    editor.error?.let { Text(it, color=MaterialTheme.colorScheme.error, fontSize=14.sp) }
}

@Composable internal fun FavoritePrompt(lib: Library, t: Title, editor: EditorActions) {
    val add = t.favorite == null
    AlertDialog(
        onDismissRequest=editor.dismiss,
        title={Text(if (add) "Add to favorites?" else "Remove from favorites?")},
        text={
            Column(verticalArrangement=Arrangement.spacedBy(12.dp)) {
                Text(t.title, fontWeight=FontWeight.SemiBold, maxLines=3, overflow=TextOverflow.Ellipsis)
                Text(if (t.visibility=="public") "Visitors may see this change on your public record."
                    else "This title stays private. Your rating and Like stay the same.")
                SaveProblem(editor)
            }
        },
        confirmButton={
            Button(onClick={editor.save(favoriteCommand(lib,t))}, enabled=!editor.busy && !editor.blocked) {
                Text(if (add) "Add favorite" else "Remove")
            }
        },
        dismissButton={TextButton(onClick=editor.dismiss,enabled=!editor.busy){Text("Cancel")}}
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable internal fun PlaceSheet(vm:Session, lib:Library, t:Title, editor:EditorActions) {
    var query by rememberSaveable { mutableStateOf("") }
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    val selected = lib.lists.firstOrNull { it.id == chosen }
    val matches = remember(query,lib.lists) { lib.lists.filter { it.name.contains(query.trim(),true) } }
    val adding = selected != null && t.id !in selected.workIds
    val full = adding && selected!!.workIds.size >= 5000
    val canEdit = !editor.busy && !editor.blocked
    val busy by rememberUpdatedState(editor.busy)
    ModalBottomSheet(onDismissRequest=editor.dismiss, containerColor=Sheet,
        sheetState=rememberModalBottomSheetState(skipPartiallyExpanded=true,confirmValueChange={ !busy })) {
        Column(Modifier.fillMaxWidth().imePadding().padding(horizontal=18.dp).padding(bottom=18.dp),
            verticalArrangement=Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment=Alignment.CenterVertically) {
                Text("Save to list",fontSize=23.sp,fontWeight=FontWeight.Bold,modifier=Modifier.weight(1f))
                ActionIcon(Icons.Rounded.Close,"Close",enabled=!busy,click=editor.dismiss)
            }
            Text(t.title,maxLines=2,overflow=TextOverflow.Ellipsis,color=Soft)
            if (lib.lists.size>5) {
                OutlinedTextField(query,{query=it;chosen=null},label={Text("Find a list")},enabled=canEdit,
                    singleLine=true,modifier=Modifier.fillMaxWidth())
            }
            LazyColumn(Modifier.weight(1f,fill=false)) {
                item {
                    TextButton(onClick={ vm.dismiss();vm.open(Editor.EditList(null,t)) }, enabled=canEdit) {
                        Icon(Icons.Rounded.Add,null); Text("New private list")
                    }
                }
                items(matches,key={it.id}) { list ->
                    val member=t.id in list.workIds
                    Row(Modifier.fillMaxWidth().background(if(chosen==list.id) Surface2 else Sheet)
                        .clickable(role=Role.Button,enabled=canEdit){chosen=if(chosen==list.id)null else list.id}
                        .padding(vertical=12.dp,horizontal=8.dp),verticalAlignment=Alignment.CenterVertically,
                        horizontalArrangement=Arrangement.spacedBy(12.dp)){
                        Icon(if(member) Icons.Rounded.CheckCircle else Icons.Rounded.RadioButtonUnchecked,
                            if(member)"Already on list" else "Not on list",tint=if(member) Paper else Soft)
                        Column(Modifier.weight(1f)) {
                            Text(list.name,maxLines=2,overflow=TextOverflow.Ellipsis)
                            Text(list.visibility.replaceFirstChar { it.uppercase() }+" · "+list.workIds.size,
                                color=Soft,fontSize=13.sp)
                        }
                        if(chosen==list.id) Icon(Icons.Rounded.Check,"Selected")
                    }
                }
                if(matches.isEmpty() && query.isNotEmpty()) item {Text("No matching lists.", color=Soft)}
            }
            SaveProblem(editor)
            if(selected!=null) {
                if (full) Text("This list is full.", color=Soft)
                if (selected.visibility=="public") Text(if(adding)
                    "This list is public. Visitors will see the title even if its library record is private."
                    else "This removes the title and its caption from a public list.")
                if (!adding && t.id in selected.captions) Text("Removing this title also removes its list caption.")
                Button(onClick={editor.save(membershipCommand(selected,t))},
                    enabled=canEdit && !full, modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
                    Text(when { !adding -> "Remove from list"; selected.visibility=="public" -> "Add to public list"; else -> "Add to list" })
                }
            }
        }
    }
}
