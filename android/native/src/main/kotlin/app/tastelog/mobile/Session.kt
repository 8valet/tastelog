package app.tastelog.mobile

import android.app.Application
import androidx.compose.runtime.*
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import coil.imageLoader
import kotlinx.coroutines.*
import org.json.JSONObject
import java.util.UUID

internal enum class Section(val caption: String) {
    HOME("Home"), LIBRARY("Library"), DIARY("Diary"), LISTS("Lists")
}

internal sealed interface Panel {
    data class Details(val workId: String) : Panel
    data class ListPage(val id: String) : Panel
    data object Settings : Panel
}

internal sealed interface Editor {
    data object Add : Editor
    data class Edit(val item: Title) : Editor
    data class Log(val item: Title, val advance: Boolean = false) : Editor
    data class Reading(val item: Title) : Editor
    data class EditList(val list: Shelf?, val include: Title? = null) : Editor
    data class Place(val item: Title) : Editor
    data class Favorite(val item: Title) : Editor
}

class EditorActions(
    val busy: Boolean,
    val error: String?,
    val save: (JSONObject) -> Unit,
    val dismiss: () -> Unit,
    val blocked: Boolean,
    val checkChanges: () -> Unit,
)

// Rebase a draft only when the server did not change the record it was based on.
internal fun Editor.unchanged(newer: Library): Boolean {
    fun same(t: Title) = t.type in newer.categories && newer.titles.any { it == t }
    return when (this) {
        Editor.Add -> true
        is Editor.Edit -> same(item)
        is Editor.Log -> same(item)
        is Editor.Reading -> same(item)
        is Editor.EditList -> (include == null || same(include)) && (list == null || newer.lists.any { it == list })
        is Editor.Place -> false
        is Editor.Favorite -> false
    }
}

internal class Session(
    app: Application, private val vault: Vault, private val openTransport: () -> Transport
) : AndroidViewModel(app) {
    constructor(app: Application) : this(app, Vault(app), { Transport(app) })
    internal lateinit var transport: Transport
        private set
    private val options = app.getSharedPreferences("phone-display", 0)
    private var demo: Demo? = null
    private var pending: Pair<String, String>? = null
    private var changedOnServer = false
    private var editRevision = 0L
    private var lastFetch = 0L
    val preview get() = demo != null
    val origin get() = if (::transport.isInitialized) transport.site else null
    var screenApp by mutableStateOf(options.getString("screen-app",null)?.takeIf { it in screenApps } ?: screenApps.first())
        private set
    fun chooseScreenApp(app: String) {
        require(app in screenApps)
        screenApp=app
        options.edit { putString("screen-app",app) }
    }
    var layout by mutableStateOf(options.getString("home","Bookshelf") ?: "Bookshelf")
        private set
    var homeSections by mutableStateOf(
        options.getString("sections", null)?.split(',')?.filter { it in defaultHomeSections }
            ?.distinct()?.ifEmpty { defaultHomeSections } ?: defaultHomeSections
    )
        private set
    var columns by mutableIntStateOf(options.getInt("columns", 3).coerceIn(3,4))
        private set
    var browse by mutableStateOf(BrowseOptions())
    var addCategory = ""
        private set
    var addQuery = ""
        private set
    var addLookup: Pair<String,String>? = null
        private set
    private var lastAdd: String? = null
    private var demoLast: String? = null
    var received by mutableStateOf<SharedTitle?>(null)
        private set
    var large by mutableStateOf(options.getBoolean("large", false))
        private set
    var pages by mutableStateOf<LibraryPages?>(null)
        private set
    val data get() = pages?.library
    var section by mutableStateOf(Section.HOME)
        private set
    var panels by mutableStateOf<List<Panel>>(emptyList())
        private set
    var editor by mutableStateOf<Editor?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    var message by mutableStateOf<String?>(null)
    var connecting by mutableStateOf(false)
        private set
    var restoring by mutableStateOf(true)
        private set
    var offline by mutableStateOf(false)
        private set
    var blocked by mutableStateOf(false)
        private set
    var generation by mutableIntStateOf(0)
        private set
    var query by mutableStateOf("")
    var category by mutableStateOf("")
    var status by mutableStateOf("")
    var searchFocus by mutableStateOf(false)

    val artwork get() = vault.active

    override fun onCleared() {
        vault.deactivate()
        super.onCleared()
    }
    private var copy: OfflineCopy? = null
    var unsent by mutableIntStateOf(0)
        private set
    var recovery by mutableStateOf<String?>(null)
        private set
    var unreadable by mutableStateOf(false)
        private set
    var conflict by mutableStateOf(false)
        private set
    var reviewingSync = false
    var edits by mutableStateOf<List<String>>(emptyList())
        private set
    private var started = false

    // Called inside the unlocked activity. No background worker opens the owner's session.
    fun restore() {
        if (started) return
        started = true
        perform {
            try {
                val interrupted = withContext(Dispatchers.IO) {
                    transport = openTransport()
                    previousFailure(getApplication())
                }
                recovery = readCache { vault.pendingOrigin() }
                val site = origin
                if (site == null) {
                    connecting = recovery != null
                    if (connecting) error = "Sign in to the same server to recover your phone edits."
                    return@perform
                }
                connecting = true
                val cached = cached(site)
                vault.activate(site)
                if (cached != null) {
                    install(cached, write = false)
                    restoring = false
                    if (interrupted) {
                        blocked = true
                        error = "TasteLog closed unexpectedly. Review the saved copy before syncing."
                        return@perform
                    }
                }
                refreshCopy()
            } finally { restoring = false }
        }
    }

    private suspend fun <T> readCache(action: () -> T): T {
        try {
            return withContext(Dispatchers.IO) { action() }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            connecting = true
            unreadable = true
            throw ApiError(500, "The offline copy couldn’t be opened. Retry after unlocking this phone or forget the saved session.")
        }
    }

    private suspend fun cached(site: String): OfflineCopy? {
        if (recovery != null && recovery != site) {
            throw ApiError(403, "Sign in to the original server to recover your phone edits.")
        }
        return readCache { vault.read(site)?.let(OfflineCopy::restore) }
    }

    private suspend fun install(local: OfflineCopy, write: Boolean = true) {
        val site = origin ?: throw ApiError(401,"Sign in again.")
        val (library, descriptions) = withContext(Dispatchers.Default) {
            val projected = local.project()
            val notes = local.pending.map { change ->
                val command = change.command
                val id = command.optJSONObject("event")?.optString("workId")
                    ?: command.optJSONObject("work")?.optString("id") ?: command.optString("workId")
                val title = projected.titles.firstOrNull { it.id == id }?.title ?: "Title"
                when (command.getString("op")) {
                    "save" -> "Add · $title"
                    "reading-progress" -> "Reading · $title"
                    "log" -> "Diary · $title"
                    "list" -> "List · " + command.getJSONObject("list").getString("name")
                    else -> "Edit · $title"
                }
            }
            LibraryPages(projected) to notes
        }
        if (write) {
            try {
                withContext(Dispatchers.IO) { vault.write(site, local.document()) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                throw ApiError(507, "Couldn’t update the offline copy. Check free space and retry.")
            }
        }
        copy = local
        pages = library
        edits = descriptions
        unsent = local.pending.size
        recovery = site.takeIf { unsent > 0 }
        offline = false
        conflict = false
        blocked = false
        changedOnServer = false
        lastFetch = android.os.SystemClock.elapsedRealtime()
    }

    private suspend fun refreshCopy(merge: Boolean = false, discard: Boolean = false) {
        val local = copy
        val latest = transport.load()
        val next = if (discard || local == null || local.pending.isEmpty()) OfflineCopy(latest)
        else {
            val checked = withContext(Dispatchers.Default) { local.reconcile(latest, merge) }
            // Checkpoint a consented rebase, or the confirmed prefix of a partial sync, before
            // sending more commands. An interrupted retry then resumes from that revision.
            if (checked.pending.isNotEmpty() && checked.revision != local.revision) install(checked)
            withContext(Dispatchers.IO) {
                checked.sync(latest, post=transport::save, load=transport::load)
            }
        }
        if (local != null && local.pending.isEmpty() && next.revision == local.revision &&
            !changedOnServer && !blocked) {
            if (pages?.day != java.time.LocalDate.now()) {
                val current = checkNotNull(data)
                pages = withContext(Dispatchers.Default) { LibraryPages(current) }
            }
            lastFetch = android.os.SystemClock.elapsedRealtime()
            offline = false
            blocked = false
            return
        }
        val count = unsent
        install(next)
        if (count > 0) message = if (discard) "Loaded the server copy" else "Phone edits synced"
    }

    fun resolve(useServer: Boolean) {
        if (unsent == 0 || preview || editor != null) return
        perform {
            try {
                refreshCopy(merge = !useServer, discard = useServer)
            } catch (e: ApiError) {
                if (e.status != 409) throw e
                conflict = true
                blocked = true
                error = "The affected items couldn’t be safely merged. Export these edits before using the server copy."
                message = "Sync paused. Your phone edits are still here."
            }
        }
    }

    fun exportEdits(uri: android.net.Uri) {
        val pendingEdits = copy?.pending?.takeIf { it.isNotEmpty() } ?: return
        perform {
            withContext(Dispatchers.IO) {
                val bytes = jsonObject("edits" to org.json.JSONArray(pendingEdits.map { it.encode() }))
                    .toString(2).toByteArray()
                checkNotNull(getApplication<Application>().contentResolver.openOutputStream(uri, "wt")).use { it.write(bytes) }
            }
            message = "Phone edits exported"
        }
    }
    fun setHome(value: String) {
        layout = value
        options.edit { putString("home", value) }
    }

    @JvmName("changeHomeSections")
    fun setHomeSections(value: List<String>) {
        homeSections = value.distinct().filter { it in defaultHomeSections }.ifEmpty { defaultHomeSections }
        options.edit { putString("sections", homeSections.joinToString(",")) }
    }

    @JvmName("changeColumns")
    fun setColumns(n: Int) {
        columns = n.coerceIn(3,4)
        large = false
        options.edit { putInt("columns", columns); putBoolean("large",false) }
    }

    fun resetFilters() {
        category = ""; status = ""; query = ""
        browse = BrowseOptions()
    }

    fun receive(target: SharedTitle?) { received = target }

    fun reviewReceived() {
        val share = received ?: return
        if (busy || editor != null || blocked || share.type !in data?.categories.orEmpty()) return
        open(Editor.Add)
        addCategory = share.type
        addQuery = share.query
        addLookup = if (share.id.isEmpty()) null else share.provider to share.id
        received = null
    }

    fun rememberAdded(type: String) {
        if (type in data?.categories.orEmpty()) lastAdd = type
    }

    fun displayLarge(value: Boolean) {
        large = value
        options.edit { putBoolean("large",value) }
    }

    fun switch(tab: Section) {
        panels = emptyList()
        section = tab
        searchFocus = false
    }

    fun search() {
        switch(Section.LIBRARY)
        resetFilters()
        searchFocus = true
    }

    fun show(panel: Panel) {
        // Related titles and list links may lead back to an earlier screen.
        val known = panels.indexOf(panel)
        panels = if (known < 0) panels + panel else panels.take(known+1)
    }
    fun back() { if (panels.isNotEmpty()) panels = panels.dropLast(1) else switch(Section.HOME) }
    fun connect(value: Boolean) {
        if (!busy) { connecting = value; error = null; offline = false }
    }

    private fun reset() {
        if (data != null) received = null
        vault.deactivate()
        pages = null
        copy = null
        unsent = 0
        edits = emptyList()
        conflict = false
        generation++
        demo = null
        pending = null
        editor = null
        message = null
        demoLast = null
        lastAdd = null
        addLookup = null
        addQuery = ""
        addCategory = ""
        resetFilters()
        switch(Section.HOME)
        connecting = false
        offline = false
        changedOnServer = false
        blocked = false
        getApplication<Application>().imageLoader.memoryCache?.clear()
    }

    fun authorizationLost() {
        if (data != null && !preview && !transport.hasSession) perform { throw ApiError(401,"Sign in again.") }
    }

    private fun perform(action: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        viewModelScope.launch {
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (problem: ApiError) {
                when {
                    data != null && !preview && (problem.status == 401 || !transport.hasSession) -> {
                        clearPhoneReminders(getApplication())
                        if (unsent == 0) withContext(Dispatchers.IO) { runCatching { vault.clear() } }
                        reset()
                        connecting = true
                        error = "Session expired. Sign in again."
                    }
                    unsent > 0 && editor == null -> {
                        offline = problem.unreachable
                        conflict = problem.status == 409
                        blocked = conflict || problem.status in listOf(400,403,413,422)
                        error = if (conflict) "Another device changed the library." else problem.message
                    }
                    problem.status == 409 -> {
                        blocked = true
                        error = "Your library changed on another device. Check for changes to keep this draft."
                    }
                    else -> {
                        offline = problem.unreachable || (data == null && problem.status == 0)
                        if (changedOnServer) {
                            blocked = true
                            error = "Saved. Refresh to see the latest library."
                        } else error = problem.message
                    }
                }
            } catch (_: Exception) {
                if (changedOnServer) blocked = true
                error = if (changedOnServer) "Saved. Refresh to see the latest library."
                    else "Couldn’t read this library. Check the server and try again."
            } finally { busy = false }
        }
    }

    private suspend fun accept(snapshot: JSONObject) {
        pages = withContext(Dispatchers.Default) { LibraryPages(parseLibrary(snapshot)) }
        lastFetch = android.os.SystemClock.elapsedRealtime()
        blocked = false; offline = false; changedOnServer = false
    }

    fun explore() = perform {
        reset()
        val demoLibrary = withContext(Dispatchers.Default) { Demo() }
        demo = demoLibrary
        accept(demoLibrary.snapshot())
    }

    fun login(server: String, email: String, password: String) = perform {
        val site = libraryOrigin(server.trim())
        if (unreadable) throw ApiError(500, "Forget the unreadable saved session before signing in.")
        val old = cached(site)
        val snapshot = transport.signIn(site, email.trim(), password)
        reset()
        connecting = true
        if (old != null && old.pending.isNotEmpty()) {
            vault.activate(site)
            install(old, write = false)
            blocked = true
            conflict = true
            error = "Review your pending phone edits after signing in again."
        } else {
            withContext(Dispatchers.IO) { vault.clear() }
            vault.activate(site)
            install(OfflineCopy(snapshot))
        }
    }

    fun leave() = perform {
        val demoOnly = preview
        try {
            if (!demoOnly) {
                clearPhoneReminders(getApplication())
                try { if (::transport.isInitialized) transport.signOut() }
                finally {
                    withContext(Dispatchers.IO + NonCancellable) { vault.clear() }
                    recovery = null
                    unreadable = false
                }
            }
        } finally { reset() }
    }

    fun refresh() {
        if (editor != null || preview || data == null) return
        perform { refreshCopy() }
    }

    fun returned() {
        if (data != null && !blocked && !reviewingSync &&
            (offline || unsent>0 || android.os.SystemClock.elapsedRealtime()-lastFetch > 15000)) refresh()
    }

    fun open(newEditor: Editor) {
        if (busy || blocked || editor != null) return
        editRevision = data?.revision ?: return
        if (newEditor == Editor.Add) {
            val recent = if (preview) demoLast else options.getString("lastCategory", null)
            addCategory = initialCategory(data!!.categories, if(section==Section.LIBRARY) category else "", recent)
            addQuery = ""
            addLookup = null
            lastAdd = null
        }
        error = null
        editor = newEditor
    }

    fun dismiss() {
        if (busy) return
        error = if (blocked) "Refresh before editing this library." else null
        editor = null
        pending = null
    }

    fun checkChanges() {
        val draft = editor ?: return
        if (!blocked || preview) return
        perform {
            val snapshot = transport.load()
            val newer = withContext(Dispatchers.Default) { parseLibrary(snapshot) }
            if (draft.unchanged(newer) && data?.categories == newer.categories) {
                install(OfflineCopy(snapshot))
                editRevision = newer.revision
                pending = null
                blocked = false
                offline = false
                error = "Draft kept. Review your changes before saving."
            } else {
                error = "This item or its collection changed. Copy any edits you want to keep, then close and refresh."
            }
        }
    }

    fun submit(command: JSONObject) {
        if (editor==null || blocked || data?.revision!=editRevision) return
        perform {
            val local = demo
            if (local != null) {
                withContext(Dispatchers.Default) { local.save(command) }
            } else {
                // Reuse the request ID if the reply to this exact save was lost.
                val key = command.toString()
                val request = pending?.takeIf { it.first==key }?.second ?: UUID.randomUUID().toString()
                pending = key to request
                val current = checkNotNull(copy)
                val library = checkNotNull(data)
                var defer = offline || unsent > 0
                if (!defer) {
                    try {
                        transport.save(editRevision,request,command)
                    } catch (failure: ApiError) {
                        if (!failure.unreachable || !canDefer(command, library)) throw failure
                        defer = true
                    }
                }
                if (defer) {
                    install(current.enqueue(request,command,library))
                    offline = true
                }
            }
            if (editor == Editor.Add) lastAdd?.let { category ->
                if (local != null) demoLast = category
                else options.edit { putString("lastCategory", category) }
            }
            pending = null
            editor = null
            when {
                local != null -> {
                    accept(local.snapshot())
                    message = "Saved in demo"
                }
                unsent > 0 -> message = "Saved on this phone"
                else -> {
                    changedOnServer = true
                    refreshCopy()
                    message = "Saved"
                }
            }
        }
    }

    fun export(uri: android.net.Uri, csv: Boolean) {
        if (preview || data == null || unsent > 0) return
        perform {
            val bytes = transport.export(csv)
            withContext(Dispatchers.IO) {
                checkNotNull(getApplication<Application>().contentResolver.openOutputStream(uri, "wt")).use { it.write(bytes) }
            }
            message = if (csv) "Collection exported" else "Backup saved"
        }
    }
}
