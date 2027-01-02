package app.tastelog.mobile

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.UUID

@Composable
private fun QuickRow(item: Title, action: String, enabled: Boolean, choose: () -> Unit) {
    val edition = remember(item) {
        if (item.type == "books" && item.originalWork.isNotBlank()) {
            val book = JSONObject(item.originalWork).optJSONObject("book")
            book?.optJSONObject("openLibrary")?.optString("edition")
        } else null
    }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp))
        .clickable(enabled=enabled, role=Role.Button, onClick=choose).padding(vertical=5.dp),
        verticalAlignment=Alignment.CenterVertically, horizontalArrangement=Arrangement.spacedBy(12.dp)) {
        Cover(item,Modifier.width(48.dp).aspectRatio(if(item.type=="music") 1f else 2f/3f))
        Column(Modifier.weight(1f)) {
            Text(item.title,fontWeight=FontWeight.SemiBold,maxLines=2,overflow=TextOverflow.Ellipsis)
            val desc = listOfNotNull(item.year, item.creator.ifBlank { null }, edition,
                item.genres.firstOrNull()).joinToString(" · ")
            Text(desc.ifEmpty { categoryName(item.type) },color=Soft,style=MaterialTheme.typography.bodySmall,
                maxLines=2,overflow=TextOverflow.Ellipsis)
        }
        Text(action,style=MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun ExistingRow(vm: Session, title: Title) {
    fun view() { vm.dismiss(); vm.show(Panel.Details(title.id)) }
    Column {
        QuickRow(title, "View", !vm.busy, ::view)
        Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically) {
            Text(if (title.historical) "Outside collection" else statusName(title.type,title.status),
                modifier=Modifier.weight(1f), style=MaterialTheme.typography.bodyMedium, color=Soft)
            if (!title.historical && title.musicKind!="artist") {
                TextButton(onClick={ vm.dismiss(); vm.open(Editor.Log(title)) },enabled=!vm.busy) { Text("Log existing") }
            }
        }
    }
}

@Composable internal fun AddSheet(vm: Session, library: Library, editor: EditorActions) {
    val initial = vm.addCategory
    val id = rememberSaveable { "manual:" + UUID.randomUUID() }
    var category by rememberSaveable { mutableStateOf(initial) }
    var name by rememberSaveable { mutableStateOf(vm.addQuery) }
    var year by rememberSaveable { mutableStateOf("") }
    var artist by rememberSaveable { mutableStateOf("") }
    var author by rememberSaveable { mutableStateOf("") }
    var status by rememberSaveable { mutableStateOf("backlog") }
    var format by rememberSaveable { mutableStateOf("Print") }
    var entity by rememberSaveable { mutableStateOf(vm.addLookup?.second?.substringBefore('/')?.takeIf { it in musicKinds } ?: "release-group") }
    var shared by rememberSaveable { mutableStateOf(vm.addLookup != null) }
    val imdb = vm.addLookup?.takeIf { it.first=="imdb" && category==initial }?.second
    val lookup = vm.addLookup.takeIf { shared && !(imdb!=null && category=="anime") }
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    val selection = remember(chosen) { chosen?.let { quickTitle(JSONObject(it)) } }
    var results by remember { mutableStateOf<List<Title>?>(null) }
    var notice by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var job by remember { mutableStateOf<Job?>(null) }
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    fun clearResults() {
        job?.cancel()
        loading = false
        notice = ""
        results = null
        chosen = null
    }
    fun search(row: Title? = null) {
        focus.clearFocus()
        val target = if (row == null) lookup else JSONObject(row.originalWork).let {
            it.getString("provider") to it.getString("providerId")
        }
        val query = runCatching { QuickQuery(category,name,entity,target) }.getOrNull()
        if (query == null) {
            notice = "Check the title or shared link."
            return
        }
        loading = true
        notice = ""
        job = scope.launch {
            try {
                val found = if (vm.preview) query.demo(id) else vm.transport.catalog(query,id)
                if (found.isEmpty()) {
                    notice = if (vm.preview) "No demo match. Try “Night” or enter a title manually."
                        else "No matches. Try another search or enter the title manually."
                } else if (target != null) chosen = found.single().originalWork
                else results = found
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (error: Exception) {
                if (!vm.preview && !vm.transport.hasSession) vm.authorizationLost()
                notice = when ((error as? ApiError)?.status) {
                    429 -> "Too many searches. Wait a moment or add manually."
                    401 -> "Session expired. Close this sheet and refresh."
                    503 -> "Catalog unavailable on this server. You can still add manually."
                    else -> "Couldn’t load catalog details. Retry or enter the title manually."
                }
            } finally { loading = false }
        }
    }
    val book = category=="books"
    val music = category=="music"
    val isArtist = if(selection != null) selection.musicKind=="artist" else music && entity=="artist"
    val creator = if (book) author else if (music) artist else ""
    val yearOk = year.isBlank() || (year.trim().toIntOrNull() ?: 0) in 1800..2200
    val manual = selection==null && results==null && lookup==null
    val matches = remember(library,category,name,selection,lookup) {
        val term = (selection?.title ?: name).trim()
        if (term.isBlank()) emptyList() else library.titles.filter { t ->
            t.type==category && (t.title.contains(term,true) || t.aliases.any { it.contains(term,true) })
        }.sortedByDescending { it.title.equals(term,true) }.take(3)
    }
    val existing = remember(library,selection,lookup) {
        if (selection!=null) quickExisting(library,selection)
        else if (imdb!=null) quickMatch(library.titles,category,imdb)
            ?: quickMatch(library.historyOnly,category,imdb)
        else if (lookup!=null) quickMatch(library.titles,category,lookup.second)
            ?: quickMatch(library.historyOnly,category,lookup.second)
        else null
    }
    val duplicate = remember(library,category,name,year,selection) {
        val label = (selection?.title ?: name).trim()
        val release = if (selection!=null) selection.year else year.trim().toIntOrNull()
        label.isNotEmpty() && library.titles.any { it.type==category && it.title.equals(label,true) &&
            (release==null || it.year==null || it.year==release) }
    }
    var separate by remember(name,category,year,selection,duplicate) { mutableStateOf(false) }
    val valid = category in library.categories && !loading && existing==null && (!duplicate || separate) &&
        (selection!=null || (manual && name.isNotBlank() && yearOk && (!music || isArtist || creator.isNotBlank())))
    val dirty = name != vm.addQuery || selection!=null || year.isNotEmpty() || artist.isNotEmpty() ||
        author.isNotEmpty() || status!="backlog" || format!="Print"
    EditorSheet(
        title = if(selection==null) "Add title" else "Review title",
        button = when {
            existing != null -> "Already saved"
            selection != null -> "Add privately"
            results != null -> "Choose a result"
            lookup != null -> "Review the match first"
            else -> "Add to library"
        },
        editor=editor, dirty=dirty, canSave=valid,
        submit={
            val work = if (selection != null) JSONObject(selection.originalWork).apply {
                if (book) put("format",format)
            } else quickWork(id,category,name,year.trim().toIntOrNull(),creator,format,entity)
            if(selection==null && imdb!=null) {
                work.put("id","manual:imdb:$category:$imdb")
                work.put("sourceUrl","https://www.imdb.com/title/$imdb/")
            }
            quickCommand(library,work,status).also { vm.rememberAdded(category) }
        }
    ) {
        if (category !in library.categories) {
            item { Hint("Enable this collection before adding a title.") }
            return@EditorSheet
        }
        if (selection != null) {
            item { QuickRow(selection,"Change",!editor.busy) { chosen=null } }
            if (selection.summary.isNotBlank()) item {
                Text(selection.summary,color=Soft,style=MaterialTheme.typography.bodyMedium,maxLines=4,overflow=TextOverflow.Ellipsis)
            }
        } else if (lookup != null) {
            item {
                Text(categoryName(category) + " · " + lookup.first)
                Hint(lookup.second)
            }
        } else {
            item {
                if (imdb!=null) Hint("IMDb · $imdb")
                Picker("Collection",category,library.categories,::categoryName) {
                    if (it != category) { clearResults(); category=it; status="backlog" }
                }
            }
            if (music) item { Picker("Music type",entity,musicKinds.keys.toList(),{ musicKinds.getValue(it) }) {
                clearResults(); entity=it
            } }
            item { Input("Title",name) { clearResults(); name=it } }
        }
        if (selection == null && existing==null) item {
            if (vm.offline) Hint("Offline · Add manually or reconnect to search the catalog.")
            FilledTonalButton(onClick={search()}, enabled=!editor.busy && !loading && (lookup!=null || name.trim().length in 2..200),
                modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
                if (loading) CircularProgressIndicator(Modifier.size(18.dp),strokeWidth=2.dp)
                else Icon(Icons.Rounded.Search,null,Modifier.size(19.dp))
                Spacer(Modifier.width(8.dp))
                Text(when { lookup!=null -> "Look up shared title"; vm.preview -> "Search demo catalog"; else -> "Search catalog" })
            }
            if (notice.isNotEmpty()) Hint(notice)
        }
        if (existing!=null) {
            item { Hint("Already in your library"); ExistingRow(vm,existing) }
        } else if ((selection!=null && duplicate || manual) && matches.isNotEmpty()) {
            item { Hint("In your library") }
            items(matches) { ExistingRow(vm,it) }
            if (duplicate) item { Toggle("Add a separate copy",separate) { separate=it } }
        }
        if (selection==null && !manual) item {
            TextButton(onClick={clearResults(); shared=false},enabled=!editor.busy) { Text("Enter manually") }
        }
        if (results!=null && selection==null) {
            items(results.orEmpty()) { hit ->
                val saved = remember(library,hit) { quickExisting(library,hit) }
                if (saved!=null) ExistingRow(vm,saved)
                else QuickRow(hit,"Review",!editor.busy && !loading) {
                    if (vm.preview || book || music) chosen=hit.originalWork else search(hit)
                }
            }
        }
        if (existing==null && (manual || selection!=null)) {
            if (book) item { Picker("Format",format,listOf("Print","Ebook","Audiobook"),{it}) { format=it } }
            if (manual && (book || (music && !isArtist))) item {
                Input(if(book) "Author (optional)" else "Artist",creator,limit=if(book) 200 else 300) {
                    if(book) author=it else artist=it
                }
            }
            if (manual) item {
                Input("Year (optional)",year,keyboard=KeyboardType.Number,limit=4,
                    issue=if(yearOk) null else "Enter a year from 1800 to 2200.") { year=it }
            }
            if (!isArtist) item { StatusPicker(category,status) { status=it } }
            item { Hint("This title will be private.") }
        }
    }
}
