package app.tastelog.mobile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.PlaylistAdd
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*

@Composable private fun PageTop(vm: Session, label: String) {
    Row(Modifier.fillMaxWidth().padding(horizontal=6.dp, vertical=4.dp),
        verticalAlignment=Alignment.CenterVertically) {
        ActionIcon(Icons.AutoMirrored.Rounded.ArrowBack, "Back", click = vm::back)
        Text(label, color = Soft, fontSize = 14.sp)
    }
}

@Composable private fun Subhead(text: String) {
    Text(text, fontSize=19.sp, fontWeight=FontWeight.SemiBold, modifier=Modifier.padding(top=10.dp))
}

private fun logLabel(type: String) = when (type) {
    "tv", "anime" -> "Log an episode"
    "books", "comics" -> "Log a read"
    "games" -> "Log a game"
    "music" -> "Log a listen"
    else -> "Log a watch"
}

@Composable internal fun Details(vm: Session, item: Title?, lib: Library) {
    Column {
        PageTop(vm, when {
            item?.historical == true -> "Outside collection"
            item?.visibility=="public" -> "Public record"
            else -> "Private record"
        })
        if (item == null) {
            Text("This title is no longer in your library.", Modifier.padding(20.dp))
            return@Column
        }
        val t = item
        val entries = remember(lib, t.id) { lib.entries.filter { it.workId == t.id } }
        val lists = remember(lib, t.id) { lib.lists.filter { t.id in it.workIds } }
        val enabled = !vm.busy && !vm.blocked
        val related = remember(lib,t.id) { relatedTitles(t,lib) }
        LazyColumn(Modifier.fillMaxWidth(), contentPadding = PaddingValues(18.dp, 8.dp, 18.dp, 36.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)) {
            item { TitleArt(t,vm.preview) }
            if (!t.historical) item {
                val status = statusName(t.type,t.status)
                val progress = progressText(t)
                Column(Modifier.fillMaxWidth().background(Sheet,RoundedCornerShape(16.dp)).padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(listOf(status, progress).distinct().joinToString("  ·  "), fontSize=15.sp, fontWeight=FontWeight.Medium)
                    if ((t.type=="tv" || t.type=="anime") && t.episodes>0 && (t.episodeCount?:0)>0 && t.season==1 && t.seasonCount==1)
                        LinearProgressIndicator(progress={ (t.episodes.toFloat()/t.episodeCount!!).coerceIn(0f,1f) },modifier=Modifier.fillMaxWidth())
                    if (t.type=="books" && t.position!=null && t.total!=null && t.total>0)
                        LinearProgressIndicator(progress = { (t.position/t.total).toFloat().coerceIn(0f,1f) }, modifier=Modifier.fillMaxWidth())
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        if (t.musicKind!="artist") Button(onClick={vm.open(Editor.Log(t))},enabled=enabled,
                            contentPadding=PaddingValues(6.dp),modifier=Modifier.weight(1.3f).heightIn(min=48.dp)) {
                            Text(logLabel(t.type))
                        }
                        FilledTonalButton(onClick={vm.open(Editor.Edit(t))},enabled=enabled,
                            contentPadding=PaddingValues(6.dp),modifier=Modifier.weight(1f).heightIn(min=48.dp)) { Text("Quick edit") }
                    }
                    if (!vm.preview) OpenScreenTitle(t,vm.screenApp)
                    if (t.type=="books") OutlinedButton(onClick={vm.open(Editor.Reading(t))},enabled=enabled,
                        modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) { Text("Reading progress") }
                }
            }
            if (!t.historical) item {
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceEvenly){
                    TextButton(onClick={vm.open(Editor.Favorite(t))},enabled=enabled,modifier=Modifier.heightIn(min=48.dp)){
                        Icon(if(t.favorite==null) Icons.Rounded.StarBorder else Icons.Rounded.Star,null,Modifier.size(20.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if(t.favorite==null) "Favorite" else "Favorited")
                    }
                    TextButton(onClick={vm.open(Editor.Place(t))},enabled=enabled,modifier=Modifier.heightIn(min=48.dp)){
                        Icon(Icons.AutoMirrored.Rounded.PlaylistAdd,null,Modifier.size(21.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Save to list")
                    }
                }
            }
            if (t.notes.isNotBlank()) item {
                Subhead("My notes")
                ExpandableCopy(t.notes)
            }
            if (t.summary.isNotBlank()) item {
                Subhead("About")
                ExpandableCopy(t.summary)
            }
            if (lists.isNotEmpty()) {
                item { Subhead("On my lists") }
                items(lists,key={"list-"+it.id}) { list ->
                    Row(Modifier.fillMaxWidth().clickable(role=Role.Button){vm.show(Panel.ListPage(list.id))}.heightIn(min=48.dp),
                        verticalAlignment=Alignment.CenterVertically) {
                        Text(list.name,Modifier.weight(1f))
                        Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight,null,tint=Soft)
                    }
                }
            }
            item { Subhead(if(entries.isEmpty()) "Diary" else "Diary · ${entries.size}") }
            if (entries.isEmpty()) item { Text("No entries yet.",color=Soft) }
            items(entries,key={"entry-"+it.id}) { entry ->
                var reveal by remember(entry) { mutableStateOf(false) }
                Column(verticalArrangement=Arrangement.spacedBy(6.dp)) {
                    HorizontalDivider(color=Line)
                    Row(Modifier.padding(top=8.dp),verticalAlignment=Alignment.CenterVertically) {
                        Text(entry.date.ifBlank{"Undated"},Modifier.weight(1f))
                        Stars(entry.rating)
                    }
                    Text(entry.activity(t)+" · "+entry.visibility.replaceFirstChar { it.uppercase() },color=Soft,fontSize=14.sp)
                    if(entry.review.isNotBlank()) {
                        if (entry.spoiler && !reveal) TextButton(onClick={reveal=true}) { Text("Show spoiler") }
                        else ExpandableCopy(entry.review)
                    }
                }
            }
            if (related.isNotEmpty()) {
                item { Subhead("More from your library") }
                item { RelatedShelf(vm,related) }
            }
        }
    }
}

@Composable internal fun Settings(vm: Session, lib: Library) {
    val backup = rememberLauncherForActivityResult(CreateDocument("application/json")) { uri -> uri?.let { vm.export(it,false) } }
    val csv = rememberLauncherForActivityResult(CreateDocument("text/csv")) { uri -> uri?.let { vm.export(it,true) } }
    var confirm by remember { mutableStateOf(false) }
    val leave = if (vm.preview) "Exit demo" else "Sign out"
    Column {
        PageTop(vm, "Settings")
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp, 6.dp, 20.dp, 32.dp),
            verticalArrangement=Arrangement.spacedBy(14.dp)) {
            Text(lib.name.ifBlank { "My library" },fontSize=28.sp,fontWeight=FontWeight.Bold)
            Text(if (vm.preview) "Fictional library · Changes last until you exit the demo or the app process ends."
                else vm.origin.orEmpty(),color=Soft)
            HorizontalDivider(color=Line)
            Subhead("On this phone")
            Text("Home layout", color=Soft, fontSize=14.sp)
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                for (name in listOf("Bookshelf","Spotlight","Journal")) {
                    FilterChip(selected=vm.layout==name, onClick={vm.setHome(name)}, label={Text(name)})
                }
            }
            if(vm.layout=="Bookshelf") HomeControls(vm)
            HorizontalDivider(color=Line)
            Text("Library columns",color=Soft,fontSize=14.sp)
            Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                for(n in 2..4) FilterChip(selected=(if(vm.large) 2 else vm.columns)==n,
                    onClick={if(n==2)vm.displayLarge(true) else vm.setColumns(n)},label={Text("$n across")})
            }
            if (!vm.preview) {
                Picker("Open movies, TV and anime in",vm.screenApp,screenApps,{it},vm::chooseScreenApp)
                Text("Share a title link from Harbor or Stremio to review it here. Opening a title sends its catalog ID only when you tap.",color=Soft)
            }
            PhoneSettings()
            if (!vm.preview) {
                HorizontalDivider(color=Line)
                Subhead("Library data")
                Text("Private changes on this phone sync when you reopen the app or reconnect. Sign out to clear the local copy.",color=Soft)
                OutlinedButton(onClick=vm::refresh,enabled=!vm.busy,modifier=Modifier.fillMaxWidth()) { Text("Refresh library") }
                Text(if(vm.unsent>0) "Sync your phone edits before exporting the whole library."
                    else "Exports can include private records. Choose a secure destination.",color=Soft)
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton(onClick={backup.launch("TasteLog.json")},enabled=!vm.busy && vm.unsent==0,modifier=Modifier.weight(1f)){Text("Backup JSON")}
                    FilledTonalButton(onClick={csv.launch("TasteLog.csv")},enabled=!vm.busy && vm.unsent==0,modifier=Modifier.weight(1f)){Text("Export CSV")}
                }
            }
            HorizontalDivider(color=Line)
            TextButton(onClick={confirm=true},enabled=!vm.busy) { Text(leave) }
        }
    }
    if(confirm) AlertDialog(onDismissRequest={confirm=false},title={Text("$leave?")},
        text={Text(when {
            vm.preview -> "Your demo changes will be cleared."
            vm.unsent>0 -> "This deletes ${vm.unsent} pending changes from this phone. Sync or export them first if you want to keep them."
            else -> "This clears the offline copy. Your library stays on the server."
        })},
        confirmButton={TextButton(onClick={confirm=false;vm.leave()}){Text(leave)}},
        dismissButton={TextButton(onClick={confirm=false}){Text("Cancel")}})
}
