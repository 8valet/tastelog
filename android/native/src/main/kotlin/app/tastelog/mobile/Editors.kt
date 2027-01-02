@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package app.tastelog.mobile

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.automirrored.rounded.StarHalf
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import java.math.BigDecimal
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.UUID

private val sheetColor = Color(0xFF151618)
private val secondaryInk = Color(0xFFB7BAC0)
private val editorShape = RoundedCornerShape(14.dp)
private val LocalSaving = compositionLocalOf { false }
private val statuses = listOf("backlog", "active", "completed", "wishlist", "paused", "dropped")

/** Dirty forms intercept the sheet's swipe, Back and scrim dismissal, including during an IME resize. */
@Composable
internal fun EditorSheet(
    title: String,
    button: String,
    editor: EditorActions,
    dirty: Boolean,
    canSave: Boolean,
    submit: () -> JSONObject,
    listState: LazyListState = rememberLazyListState(),
    body: LazyListScope.() -> Unit,
) {
    var discard by rememberSaveable { mutableStateOf(false) }
    var validation by remember { mutableStateOf<String?>(null) }
    val busy by rememberUpdatedState(editor.busy)
    val changed by rememberUpdatedState(dirty)
    fun allowExit(): Boolean {
        if (busy) return false
        if (changed) discard = true
        return !changed
    }
    val state = rememberModalBottomSheetState(
        skipPartiallyExpanded = true,
        confirmValueChange = { it != SheetValue.Hidden || allowExit() }
    )
    ModalBottomSheet(
        onDismissRequest = { if (allowExit()) editor.dismiss() },
        sheetState = state,
        containerColor = sheetColor,
        contentColor = Color.White,
        shape = RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp),
        dragHandle = null
    ) {
        CompositionLocalProvider(LocalSaving provides editor.busy) {
            val focus = LocalFocusManager.current
            Column(Modifier.fillMaxWidth().imePadding()) {
                Row(
                    Modifier.fillMaxWidth().padding(start = 20.dp, top = 10.dp, end = 8.dp, bottom = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                    IconButton(onClick = { if (allowExit()) editor.dismiss() }, enabled = !editor.busy) {
                        Icon(Icons.Rounded.Close, contentDescription = "Close")
                    }
                }
                // Keep the action outside the scrolling fields so it stays above the keyboard.
                LazyColumn(
                    Modifier.weight(1f, fill = false).fillMaxWidth().testTag("editor-fields"),
                    contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    state = listState,
                    content = body
                )
                Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp)) {
                    (editor.error ?: validation)?.let {
                        Text(
                            it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }.padding(bottom = 10.dp),
                            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error
                        )
                    }
                    Button(
                        onClick = {
                            focus.clearFocus()
                            validation = null
                            if (editor.blocked) {
                                editor.checkChanges()
                                return@Button
                            }
                            val command = try {
                                submit()
                            } catch (_: IllegalArgumentException) {
                                validation = "Check the values and try again."
                                return@Button
                            }
                            editor.save(command)
                        },
                        enabled = !editor.busy && (editor.blocked || canSave),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("editor-save"),
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black),
                        shape = editorShape
                    ) {
                        if (editor.busy) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                        else Text(if(editor.blocked) "Check for changes" else button,
                            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
        if (discard) {
            AlertDialog(
                onDismissRequest = { discard = false },
                title = { Text("Discard your changes?") },
                text = { Text("Your edits on this sheet haven’t been saved.") },
                confirmButton = {
                    TextButton(onClick = { discard = false; editor.dismiss() }, enabled = !editor.busy) { Text("Discard") }
                },
                dismissButton = { TextButton(onClick = { discard = false }) { Text("Keep editing") } }
            )
        }
    }
}

@Composable
private fun ContextRow(item: Title) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Cover(item, Modifier.width(46.dp).aspectRatio(if (item.type == "music") 1f else 2f / 3f).clip(RoundedCornerShape(6.dp)))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(item.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                maxLines = 2, overflow = TextOverflow.Ellipsis)
            Hint(listOfNotNull(categoryName(item.type), item.year?.toString()).joinToString(" · "))
        }
    }
}

@Composable
internal fun Hint(message: String) {
    Text(message, style = MaterialTheme.typography.bodyMedium, color = secondaryInk)
}

@Composable
internal fun Input(
    label: String,
    text: String,
    modifier: Modifier = Modifier,
    keyboard: KeyboardType = KeyboardType.Text,
    limit: Int = 500,
    multiline: Boolean = false,
    issue: String? = null,
    change: (String) -> Unit
) {
    OutlinedTextField(
        value = text,
        onValueChange = { if (it.length <= limit || it.length < text.length) change(it) },
        enabled = !LocalSaving.current,
        modifier = modifier.fillMaxWidth().testTag("field-$label"),
        singleLine = !multiline,
        minLines = if (multiline) 2 else 1,
        maxLines = if (multiline) 5 else 1,
        label = { Text(label) },
        isError = issue != null,
        supportingText = if (issue == null) null else ({ Text(issue) }),
        keyboardOptions = KeyboardOptions(
            capitalization = if (keyboard == KeyboardType.Text) KeyboardCapitalization.Sentences else KeyboardCapitalization.None,
            keyboardType = keyboard, imeAction = if (multiline) ImeAction.Default else ImeAction.Done
        ),
        shape = editorShape
    )
}

@Composable
internal fun Picker(label: String, value: String, options: List<String>, text: (String) -> String, choose: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp)
                .clickable(enabled = !LocalSaving.current && options.isNotEmpty(), role = Role.Button) { expanded = true },
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            Text(text(value), color = secondaryInk, style = MaterialTheme.typography.bodyMedium)
            Icon(Icons.Rounded.KeyboardArrowDown, null, Modifier.padding(start = 6.dp), tint = secondaryInk)
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(text(option), fontWeight = if (option == value) FontWeight.Bold else FontWeight.Normal) },
                    onClick = { expanded = false; choose(option) }
                )
            }
        }
    }
}

@Composable
internal fun Toggle(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp)
            .toggleable(value = checked, enabled = !LocalSaving.current, role = Role.Switch, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, Modifier.weight(1f).padding(end = 10.dp), style = MaterialTheme.typography.bodyLarge)
        Switch(checked, onCheckedChange = null, enabled = !LocalSaving.current)
    }
}

private fun Double?.displayNumber() = this?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() }.orEmpty()
private fun String.decimal() = trim().replace(',', '.').toDoubleOrNull()?.takeIf { it.isFinite() }

@Composable
private fun StarsInput(label: String, rating: Double?, change: (Double?) -> Unit) {
    val score = rating ?: 0.0
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            Hint(if (rating == null) "Unrated" else rating.displayNumber() + " / 5")
        }
        Row(Modifier.fillMaxWidth()) {
            for (i in 1..5) {
                val icon = when {
                    score >= i -> Icons.Rounded.Star
                    score >= i - .5 -> Icons.AutoMirrored.Rounded.StarHalf
                    else -> Icons.Rounded.StarBorder
                }
                IconButton(
                    onClick = { change(i.toDouble()) },
                    enabled = !LocalSaving.current, modifier = Modifier.weight(1f).height(52.dp)
                ) {
                    Icon(icon, contentDescription = if (i == 1) "1 star" else "$i stars", modifier = Modifier.size(34.dp))
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
            TextButton(onClick = { change(if (score % 1.0 == 0.0) score - .5 else score + .5) },
                enabled = rating != null && !LocalSaving.current) {
                Text(if (score % 1.0 == 0.0) "Half star" else "Full star")
            }
            TextButton(onClick = { change(null) }, enabled = rating != null && !LocalSaving.current) { Text("Clear rating") }
        }
    }
}

@Composable
internal fun StatusPicker(type: String, value: String, choose: (String) -> Unit) {
    Picker("Status", value, statuses, { statusName(type, it) }, choose)
}


@Composable
fun EditSheet(item: Title, editor: EditorActions) {
    var status by rememberSaveable(item.id) { mutableStateOf(item.status) }
    var rating by rememberSaveable(item.id) { mutableStateOf(item.rating) }
    var liked by rememberSaveable(item.id) { mutableStateOf(item.liked) }
    var notes by rememberSaveable(item.id) { mutableStateOf(item.notes) }
    var season by rememberSaveable(item.id) { mutableStateOf(item.season.toString()) }
    var episodes by rememberSaveable(item.id) { mutableStateOf(item.episodes.toString()) }
    var hours by rememberSaveable(item.id) { mutableStateOf(item.hours.displayNumber()) }
    var chapter by rememberSaveable(item.id) { mutableStateOf(item.chapter?.toString().orEmpty()) }
    val seasonOk = (season.toIntOrNull() ?: 0) in 1..10000
    val episodeOk = (episodes.toIntOrNull() ?: -1) in 0..100000
    val hoursOk = hours.isBlank() || (hours.decimal() ?: -1.0) in 0.0..100000.0
    val chapterOk = (chapter.isBlank() && item.chapter == null) || (chapter.toIntOrNull() ?: -1) in 0..1000000
    val changed = status != item.status || rating != item.rating || liked != item.liked || notes != item.notes ||
        season != item.season.toString() || episodes != item.episodes.toString() ||
        hours != item.hours.displayNumber() || chapter != item.chapter?.toString().orEmpty()
    EditorSheet(
        title = "Quick edit", button = "Save changes", editor = editor, dirty = changed,
        canSave = changed && seasonOk && episodeOk && hoursOk && chapterOk,
        submit = {
            editCommand(item, status, rating, liked, notes, season.toInt(), episodes.toInt(), hours.decimal(), chapter.toIntOrNull())
        }
    ) {
        item { ContextRow(item) }
        if (item.musicKind != "artist") item { StatusPicker(item.type, status) { status = it } }
        item { StarsInput("My current rating", rating) { rating = it } }
        when (item.type) {
            "tv", "anime" -> item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Input("Season", season, Modifier.weight(1f), KeyboardType.Number, 5,
                        issue = if (seasonOk) null else "1 to 10,000") { season = it }
                    Input("Episode", episodes, Modifier.weight(1f), KeyboardType.Number, 6,
                        issue = if (episodeOk) null else "0 to 100,000") { episodes = it }
                }
            }
            "games" -> item {
                Input("Hours played", hours, keyboard = KeyboardType.Decimal, limit = 24,
                    issue = if (hoursOk) null else "Enter 0 to 100,000 hours.") { hours = it }
            }
            "comics" -> item {
                Input("Chapter", chapter, keyboard = KeyboardType.Number, limit = 7,
                    issue = if (chapterOk) null else "Enter 0 to 1,000,000.") { chapter = it }
            }
        }
        item { Toggle("Like privately", liked) { liked = it } }
        item { Input("Private notes", notes, limit = 20000, multiline = true) { notes = it } }
        item {
            Hint(if (item.visibility == "public") "Visitors can see the status and rating. Diary entries stay unchanged."
                 else "This record is private. Diary entries stay unchanged.")
        }
    }
}

@Composable
private fun DateRow(value: String, change: (String) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    val date = LocalDate.parse(value)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp)
            .clickable(enabled = !LocalSaving.current, role = Role.Button) { open = true },
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("Date", Modifier.weight(1f))
        Text(date.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)), color = secondaryInk)
        Icon(Icons.Rounded.CalendarMonth, null, Modifier.padding(start = 8.dp).size(22.dp), tint = secondaryInk)
    }
    if (open) {
        val picker = rememberDatePickerState(initialSelectedDateMillis = date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(enabled = picker.selectedDateMillis != null, onClick = {
                    picker.selectedDateMillis?.let { change(LocalDate.ofEpochDay(it / 86_400_000L).toString()) }
                    open = false
                }) { Text("Use date") }
            },
            dismissButton = { TextButton(onClick = { open = false }) { Text("Cancel") } }
        ) { DatePicker(state = picker) }
    }
}

@Composable
fun LogSheet(item: Title, editor: EditorActions, advance: Boolean = false) {
    val id = rememberSaveable(item.id) { "event:" + UUID.randomUUID() }
    val today = rememberSaveable(item.id) { LocalDate.now().toString() }
    val episodic = item.type == "tv" || item.type == "anime"
    val game = item.type == "games"
    val next = (item.episodes + 1).coerceAtMost(100000).toString()
    var date by rememberSaveable(item.id) { mutableStateOf(today) }
    var rating by rememberSaveable(item.id) { mutableStateOf<Double?>(null) }
    var review by rememberSaveable(item.id) { mutableStateOf("") }
    var episode by rememberSaveable(item.id) { mutableStateOf(next) }
    var minutes by rememberSaveable(item.id) { mutableStateOf("30") }
    var session by rememberSaveable(item.id) { mutableStateOf(game) }
    val advanceEpisode = episodic && advance && item.visibility != "public"
    var update by rememberSaveable(item.id) { mutableStateOf(advanceEpisode) }
    val episodeOk = !episodic || (episode.toIntOrNull() ?: 0) in 1..100000
    val minutesOk = !session || (minutes.toIntOrNull() ?: 0) in 1..1440
    val dirty = date != today || rating != null || review.isNotEmpty() || update != advanceEpisode ||
        episode != next || minutes != "30" || session != game
    val action = when {
        episodic -> "Log an episode"
        game -> "Log a game"
        item.type == "music" -> "Log a listen"
        item.type == "books" || item.type == "comics" -> "Log a read"
        else -> "Log a watch"
    }
    EditorSheet(
        title = action, button = "Save entry", editor = editor, dirty = dirty,
        canSave = episodeOk && minutesOk && item.musicKind != "artist",
        submit = {
            logCommand(item, date, rating, review, episode = if (episodic) episode.toInt() else null,
                minutes = if (session) minutes.toInt() else null, diaryOnly = !update, id = id)
        }
    ) {
        item { ContextRow(item) }
        item { DateRow(date) { date = it } }
        if (episodic) item {
            Input("Season " + item.season + " · Episode", episode, keyboard = KeyboardType.Number, limit = 6,
                issue = if (episodeOk) null else "Enter an episode from 1 to 100,000.") { episode = it }
        }
        if (game) item {
            Picker("Activity", if (session) "Session" else "Finish", listOf("Session", "Finish"), { it }) {
                session = it == "Session"
            }
        }
        if (session) item {
            Input("Session length in minutes", minutes, keyboard = KeyboardType.Number, limit = 4,
                issue = if (minutesOk) null else "Enter 1 to 1,440 minutes.") { minutes = it }
        }
        item { StarsInput("Diary rating", rating) { rating = it } }
        item { Input("Review (optional)", review, limit = 20000, multiline = true) { review = it } }
        item { Toggle(if (episodic) "Update episode progress" else "Update collection status", update) { update = it } }
        item {
            val effect = when {
                !update -> "Your collection stays unchanged."
                item.visibility == "public" -> "The collection change will be visible to visitors."
                episodic -> "Your collection keeps the furthest episode."
                session -> "Your play time stays unchanged."
                else -> "The title will be marked " + statusName(item.type, "completed") + "."
            }
            Hint("The diary entry is private. $effect")
        }
    }
}

@Composable
fun ReadingSheet(item: Title, editor: EditorActions) {
    val percent = item.readingUnit == "percent"
    val audio = item.readingUnit == "seconds"
    val initial = item.position.displayNumber()
    var value by rememberSaveable(item.id) { mutableStateOf(initial) }
    val maximum = item.total?.toDouble() ?: 100000000.0
    val position = value.decimal()
    val valid = position != null && position in 0.0..maximum && (percent || position % 1.0 == 0.0)
    val label = when {
        percent -> "Percent read"
        audio -> "Position in seconds"
        else -> "Current page"
    }
    EditorSheet(
        title = "Reading progress", button = "Save progress", editor = editor,
        dirty = value != initial, canSave = valid && position != item.position,
        submit = { readingCommand(item, position) }
    ) {
        item { ContextRow(item) }
        item {
            Input(label, value, keyboard = if (percent) KeyboardType.Decimal else KeyboardType.Number, limit = 14,
                issue = if (valid || value.isEmpty()) null else "Enter a value between 0 and " + maximum.displayNumber() + ".") { value = it }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                val step = if (audio) 60 else 1
                val unit = if (audio) " s" else if (percent) "%" else ""
                TextButton(onClick = { value = ((position ?: 0.0) - step).coerceAtLeast(0.0).displayNumber() },
                    enabled = !editor.busy && valid && (position ?: 0.0) > 0) { Text("−$step" + unit) }
                TextButton(onClick = { value = "0" }, enabled = !editor.busy && position != 0.0) { Text("Reset") }
                TextButton(onClick = { value = ((position ?: 0.0) + step).coerceAtMost(maximum).displayNumber() },
                    enabled = !editor.busy && (valid || value.isEmpty()) && (position ?: 0.0) < maximum) { Text("+$step" + unit) }
            }
        }
        if (item.total != null && valid) item {
            LinearProgressIndicator(progress = { ((position ?: 0.0) / maximum).toFloat() }, modifier = Modifier.fillMaxWidth())
            if (!percent) Hint(if (audio) item.total.toString() + " seconds total" else item.total.toString() + " pages total")
        }
        item { Hint("Only your reading position changes. Your notes, quotes and diary stay intact.") }
    }
}

@Composable
fun ListSheet(library: Library, shelf: Shelf?, editor: EditorActions, include: Title? = null) {
    val id = rememberSaveable(shelf?.id) { shelf?.id ?: "list:" + UUID.randomUUID() }
    val originalIds = shelf?.workIds.orEmpty()
    var name by rememberSaveable(id) { mutableStateOf(shelf?.name.orEmpty()) }
    var description by rememberSaveable(id) { mutableStateOf(shelf?.description.orEmpty()) }
    // Up to 5,000 long IDs exceed Android's saved-state budget. Save indices into
    // the editor snapshot, retaining unavailable members and their relative order.
    val selectionSaver = remember(library, originalIds) {
        val keys = (originalIds + library.titles.map { it.id }).distinct()
        val lookup = keys.withIndex().associate { it.value to it.index }
        val snapshot = keys.hashCode()
        Saver<List<String>, IntArray>(
            save = { selection -> IntArray(selection.size + 1) { if (it == 0) snapshot else lookup.getValue(selection[it - 1]) } },
            restore = { indexes ->
                if (indexes.firstOrNull() != snapshot) null
                else (1 until indexes.size).map { keys[indexes[it]] }
            }
        )
    }
    var ids by rememberSaveable(id, stateSaver = selectionSaver) {
        mutableStateOf(if (include == null || include.id in originalIds) originalIds else originalIds + include.id)
    }
    var search by rememberSaveable(id) { mutableStateOf("") }
    var onlySelected by rememberSaveable(id) { mutableStateOf(false) }
    var confirmed by rememberSaveable(id) { mutableStateOf(false) }
    val publishing = shelf?.visibility == "public"
    val changed = name != shelf?.name.orEmpty() || description != shelf?.description.orEmpty() || ids != originalIds
    val available = remember(library.titles, library.categories) {
        library.titles.filter { it.type in library.categories }.associateBy { it.id }
    }
    val selected = remember(ids) { ids.toHashSet() }
    val visibleIds = remember(ids, available) { ids.filter { it in available } }
    val listState = rememberLazyListState()
    val drag = remember(listState) { ListDrag(listState) }
    val reordering = onlySelected && search.isBlank() && visibleIds.size > 1
    fun drop(from: String, to: String) {
        val reordered = reorderTitles(ids, available.keys, from, to)
        if (reordered != ids) {
            ids = reordered
            confirmed = false
        }
    }
    fun move(target: String, offset: Int) {
        val other = visibleIds.getOrNull(visibleIds.indexOf(target) + offset) ?: return
        drop(target, other)
    }
    val results = remember(available, ids, search, onlySelected) {
        val source = if (onlySelected) ids.mapNotNull { available[it] } else available.values
        val query = search.trim()
        source.filter { record ->
            query.isEmpty() || record.title.contains(query, true) || record.creator.contains(query, true) ||
                record.aliases.any { it.contains(query, true) }
        }
    }
    EditorSheet(
        title = if (shelf == null) "New list" else "Edit list",
        button = "Save list", editor = editor, dirty = changed, listState = listState,
        canSave = changed && name.isNotBlank() && (!publishing || confirmed),
        submit = {
            listCommand(shelf?.copy(name = name.trim(), description = description, workIds = ids)
                ?: Shelf(id, name.trim(), description, ids, "private"))
        }
    ) {
        item {
            Input("List name", name, limit = 150) { name = it; confirmed = false }
        }
        item {
            Input("Description (optional)", description, multiline = true, limit = 5000) { description = it; confirmed = false }
        }
        item {
            if (publishing) {
                Hint("Visitors can see this list and all its titles, including titles in your private collection.")
                Toggle("Publish these changes", confirmed) { confirmed = it }
            } else Hint("Only you can see this list.")
        }
        item {
            Input("Search your titles", search, keyboard = KeyboardType.Text) { search = it }
            Toggle("Selected only (" + ids.size + ")", onlySelected) { onlySelected = it }
            if (reordering) Hint("Drag a handle or use the arrows to reorder.")
            if (ids.size >= 5000) Hint("Lists can include up to 5,000 titles.")
            if (visibleIds.size > 1 && !onlySelected) Hint("Turn on Selected only to reorder titles.")
            if (visibleIds.size > 1 && onlySelected && search.isNotBlank()) Hint("Clear the search to reorder titles.")
        }
        if (results.isEmpty()) item {
            Hint(when {
                search.isNotBlank() -> "No matching titles."
                onlySelected -> "Turn off Selected only to choose titles."
                else -> "You can save an empty list and add titles later."
            })
        }
        itemsIndexed(results, key = { _, title -> title.id }) { rank, title ->
            val checked = title.id in selected
            val canSelect = !editor.busy && (checked || ids.size < 5000)
            Row(
                with(drag) { Modifier.fillMaxWidth().heightIn(min = 48.dp).highlight(title.id) }.toggleable(
                    value = checked, role = Role.Checkbox, enabled = canSelect,
                    onValueChange = { include ->
                        ids = ArrayList(ids).apply { if (include) add(title.id) else remove(title.id) }
                        confirmed = false
                    }
                ),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(if (reordering) 5.dp else 12.dp)
            ) {
                if (reordering) drag.Handle(title, !editor.busy, rank, visibleIds.size, ::drop) { move(title.id, it) }
                else Cover(title, Modifier.width(36.dp).aspectRatio(if (title.type == "music") 1f else 2f / 3f).clip(RoundedCornerShape(6.dp)))
                Column(Modifier.weight(1f)) {
                    Text(title.title, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Hint(listOfNotNull(categoryName(title.type), title.year?.toString()).joinToString(" · "))
                }
                if (reordering) {
                    Row {
                        IconButton(onClick = { move(title.id, -1) }, enabled = !editor.busy && title.id != visibleIds.first()) {
                            Icon(Icons.Rounded.KeyboardArrowUp, "Move ${title.title} up")
                        }
                        IconButton(onClick = { move(title.id, 1) }, enabled = !editor.busy && title.id != visibleIds.last()) {
                            Icon(Icons.Rounded.KeyboardArrowDown, "Move ${title.title} down")
                        }
                    }
                }
                Checkbox(checked = checked, onCheckedChange = null, enabled = canSelect)
            }
        }
    }
}
