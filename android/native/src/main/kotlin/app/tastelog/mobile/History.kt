@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package app.tastelog.mobile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.List
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable
private fun HistoryHeader(title: String, actions: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp, top = 10.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f).semantics { heading() }, fontSize = 28.sp,
            fontWeight = FontWeight.Bold, letterSpacing = (-.8).sp)
        actions()
    }
}

@Composable
private fun HistorySearch(
    vm: Session, tab: Section, label: String, text: String, change: (String) -> Unit, close: () -> Unit
) {
    // Retained search fields keep their query when another tab owns navigation.
    val active = vm.section == tab && vm.panels.isEmpty() && vm.editor == null
    val focus = remember { FocusRequester() }
    val manager = LocalFocusManager.current
    TextField(
        value = text, onValueChange = change, singleLine = true,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 6.dp).focusRequester(focus),
        placeholder = { Text(label) }, shape = RoundedCornerShape(16.dp),
        leadingIcon = { Icon(Icons.Rounded.Search, null, tint = Soft) },
        colors = TextFieldDefaults.colors(focusedContainerColor = Surface2, unfocusedContainerColor = Sheet,
            focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { manager.clearFocus() }),
        trailingIcon = { ActionIcon(Icons.Rounded.Close, "Close search", click = close) }
    )
    LaunchedEffect(Unit) { if (active) focus.requestFocus() }
    BackHandler(enabled = active, onBack = close)
}

internal fun Entry.activity(item: Title): String = when (kind) {
    "listen" -> "Listened"
    "session" -> minutes?.let { "Played · $it min" } ?: "Played"
    "episodes" -> "S$season · Ep $episodeFrom" + (if (episodeTo == episodeFrom) "" else "–$episodeTo")
    "season" -> "Season $season"
    else -> statusName(item.type, "completed")
}

@Composable
internal fun Diary(vm: Session, pages: LibraryPages) {
    val index = pages.index
    var search by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var period by rememberSaveable { mutableStateOf<String?>(null) }
    var calendar by rememberSaveable { mutableStateOf<String?>(null) }
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    val scroll = rememberLazyListState()
    val entries = pages.entries
    val matching = remember(entries, index, query) {
        val term = query.trim()
        if (term.isEmpty()) entries else entries.filter { entry ->
            val item = index.getValue(entry.workId)
            item.title.contains(term, true) || item.creator.contains(term, true) ||
                item.aliases.any { it.contains(term, true) } || (!entry.spoiler && entry.review.contains(term, true)) ||
                entry.date.contains(term)
        }
    }
    val latestMonth = remember(matching) {
        matching.firstNotNullOfOrNull { it.diaryDate() }?.let { YearMonth.from(it).toString() }
    }
    val groups = remember(pages, matching, period) {
        if (matching === entries && period == null) pages.diaryGroups
        else matching.filter { it.date.startsWith(period.orEmpty()) }
            .groupBy { it.diaryDate()?.toString()?.take(7).orEmpty() }
    }
    fun showPeriod(value: String?) {
        calendar = null
        period = value
        scroll.requestScrollToItem(0)
    }
    fun filter(text: String) {
        query = text
        scroll.requestScrollToItem(0)
    }
    Column(Modifier.fillMaxSize().imePadding()) {
        HistoryHeader("Diary") {
            ActionIcon(Icons.Rounded.CalendarMonth, "Filter by date", latestMonth != null) {
                calendar = period?.take(7) ?: latestMonth
            }
            if (!search) ActionIcon(Icons.Rounded.Search, "Search diary") { search = true }
        }
        if (search) HistorySearch(vm, Section.DIARY, "Search titles or reviews", query, ::filter) { search = false; filter("") }
        period?.let {
            val label = if (it.length == 7) YearMonth.parse(it).format(DateTimeFormatter.ofPattern("MMMM yyyy"))
            else LocalDate.parse(it).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM))
            FilledTonalButton(onClick = { showPeriod(null) }, modifier = Modifier.padding(start = 18.dp).heightIn(min = 48.dp)) {
                Text(label)
                Icon(Icons.Rounded.Close, "Clear date", Modifier.padding(start = 10.dp).size(18.dp))
            }
        }
        LazyColumn(Modifier.fillMaxSize(), state = scroll, contentPadding = PaddingValues(bottom = 24.dp)) {
            if (groups.isEmpty()) item {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (entries.isEmpty()) {
                        Text("Your diary is empty", fontWeight = FontWeight.SemiBold, fontSize = 19.sp)
                        Text("Open a title to log your first entry.", color = Soft)
                        FilledTonalButton(onClick = vm::search) { Text("Find a title") }
                    } else {
                        Text("No matching entries.", color = Soft)
                        TextButton(onClick = { search = false; filter(""); showPeriod(null) }) { Text("Clear filters") }
                    }
                }
            }
            groups.forEach { (month, events) ->
                item("month/$month") {
                    val label = if (month.isBlank()) "Undated" else LocalDate.parse(events.first().date)
                        .format(DateTimeFormatter.ofPattern("MMMM yyyy"))
                    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Text(label, Modifier.weight(1f).padding(vertical = 12.dp).semantics { heading() },
                            fontWeight = FontWeight.SemiBold, fontSize = 20.sp, letterSpacing = (-.5).sp)
                        if (month.isNotBlank()) TextButton(onClick = { calendar = month }) {
                            Icon(Icons.Rounded.BarChart, "Monthly insights", Modifier.size(18.dp))
                            Text("Insights", Modifier.padding(start = 5.dp))
                        }
                    }
                }
                items(events, key = { it.id }) { entry ->
                    DiaryRow(entry, index.getValue(entry.workId)) { opened = entry.id }
                }
            }
        }
    }
    calendar?.let { initial ->
        val months = remember(matching, index) { diaryMonths(matching, index) }
        if (months.isNotEmpty()) DiaryCalendar(months, initial, period, index, query.isNotBlank(),
            { calendar = null }, ::showPeriod)
    }
    if (opened != null) entries.find { it.id == opened }?.let { event ->
        DiaryDetail(event, index.getValue(event.workId), { opened = null }) {
            opened = null
            vm.show(Panel.Details(event.workId))
        }
    }
}

@Composable
private fun DiaryRow(entry: Entry, item: Title, open: () -> Unit) {
    val date = entry.diaryDate()
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClickLabel = "Read entry", onClick = open)
        .padding(horizontal = 18.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.widthIn(min = 32.dp, max = 50.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(date?.dayOfMonth?.toString() ?: "—", fontSize = 21.sp, fontWeight = FontWeight.Medium)
            if (date != null) Text(date.format(DateTimeFormatter.ofPattern("EEE")), color = Soft, fontSize = 12.sp)
        }
        Cover(item, Modifier.width(48.dp).aspectRatio(if (item.type == "music") 1f else 2f / 3f))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(item.title, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(categoryName(item.type) + " · " + entry.activity(item), fontSize = 13.sp, color = Soft)
            Stars(entry.rating)
            if (entry.review.isNotBlank()) Text(if (entry.spoiler) "Spoiler hidden" else entry.review,
                maxLines = 2, overflow = TextOverflow.Ellipsis, color = Soft, fontSize = 14.sp, lineHeight = 19.sp)
        }
        Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, Modifier.size(18.dp), tint = Soft)
    }
    HorizontalDivider(Modifier.padding(start = 18.dp, end = 18.dp), color = Line)
}

@Composable
private fun DiaryDetail(entry: Entry, item: Title, dismiss: () -> Unit, viewTitle: () -> Unit) {
    var revealed by remember(entry.id) { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = dismiss, containerColor = Sheet) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)) {
            val date = entry.diaryDate()?.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG)) ?: "Undated"
            Text(date + if (entry.visibility == "public") " · Public" else " · Private", color = Soft)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Cover(item, Modifier.width(74.dp).aspectRatio(if (item.type == "music") 1f else 2f / 3f))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(item.title, fontWeight = FontWeight.Bold, fontSize = 22.sp)
                    Text(entry.activity(item), color = Soft)
                    Stars(entry.rating, 18)
                }
            }
            if (entry.review.isNotBlank()) {
                if (entry.spoiler) FilledTonalButton(onClick = { revealed = !revealed }) {
                    Text(if (revealed) "Hide spoiler" else "Show spoiler")
                }
                if (!entry.spoiler || revealed) Text(entry.review, lineHeight = 24.sp)
            }
            Button(onClick = viewTitle, modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp)) { Text("View title") }
        }
    }
}

private fun Shelf.summary(count: Int): String = listOfNotNull(
    if (count == 1) "1 title" else "$count titles",
    if (ranked == true) "Ranked" else null,
    if (visibility == "public") "Public" else "Private"
).joinToString(" · ")

@Composable
private fun ShelfPreview(works: List<Title>) {
    Box(Modifier.size(90.dp, 78.dp), contentAlignment = Alignment.Center) {
        if (works.isEmpty()) {
            Icon(Icons.AutoMirrored.Rounded.List, null, Modifier.size(30.dp), tint = Soft)
        }
        works.take(3).forEachIndexed { i, item ->
            val step = i - (minOf(3, works.size) - 1) / 2f
            Cover(item, Modifier.offset(x = step * 20.dp).width(49.dp)
                .aspectRatio(if (item.type == "music") 1f else 2f / 3f))
        }
    }
}

@Composable
internal fun Lists(vm: Session, lib: Library, index: Map<String, Title>) {
    val scroll = rememberLazyListState()
    var search by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    val matches = remember(lib, query) {
        val term = query.trim()
        if (term.isEmpty()) lib.lists else lib.lists.filter { it.name.contains(term, true) || it.description.contains(term, true) }
    }
    fun filter(text: String) {
        query = text
        scroll.requestScrollToItem(0)
    }
    Column(Modifier.fillMaxSize().imePadding()) {
        HistoryHeader("Lists") {
            if (!search && lib.lists.isNotEmpty()) ActionIcon(Icons.Rounded.Search, "Search lists") { search = true }
            Button(onClick = { vm.open(Editor.EditList(null)) }, enabled = !vm.busy && !vm.blocked,
                modifier = Modifier.padding(end = 8.dp).heightIn(min = 48.dp), contentPadding = PaddingValues(horizontal = 15.dp)) {
                Icon(Icons.Rounded.Add, null, Modifier.size(19.dp))
                Spacer(Modifier.width(6.dp))
                Text("New list")
            }
        }
        if (search) HistorySearch(vm, Section.LISTS, "Search lists", query, ::filter) { search = false; filter("") }
        LazyColumn(Modifier.fillMaxSize(), state = scroll, contentPadding = PaddingValues(18.dp, 12.dp, 18.dp, 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (matches.isEmpty()) item {
                Text(if (lib.lists.isEmpty()) "Create your first list to group titles from across your library."
                    else "No matching lists.", color = Soft)
            }
            items(matches, key = { it.id }) { shelf ->
                val members = remember(shelf, index, lib.categories) {
                    shelf.workIds.mapNotNull { id -> index[id]?.takeIf { it.type in lib.categories } }
                }
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Sheet)
                    .clickable(role = Role.Button) { vm.show(Panel.ListPage(shelf.id)) }
                    .padding(horizontal = 12.dp, vertical = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    ShelfPreview(members)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(shelf.name, fontSize = 18.sp, lineHeight = 22.sp,
                            fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(shelf.summary(members.size), fontSize = 13.sp, color = Soft)
                        if (shelf.description.isNotBlank()) Text(shelf.description, color = Soft,
                            fontSize = 14.sp, lineHeight = 19.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                    Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, Modifier.size(18.dp), tint = Soft)
                }
            }
        }
    }
}

@Composable
internal fun ListPage(vm: Session, shelf: Shelf?, index: Map<String, Title>) {
    val scroll = rememberLazyListState()
    val categories = vm.data?.categories.orEmpty()
    val members = remember(shelf, index, categories) {
        // Hiding a category must not change the numbers on a ranked list.
        shelf?.workIds.orEmpty().mapIndexedNotNull { rank, id ->
            index[id]?.takeIf { it.type in categories }?.let { IndexedValue(rank, it) }
        }
    }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(start = 6.dp, top = 4.dp, end = 12.dp),
            verticalAlignment = Alignment.CenterVertically) {
            ActionIcon(Icons.AutoMirrored.Rounded.ArrowBack, "Back", click = vm::back)
            Spacer(Modifier.weight(1f))
            if (shelf != null) TextButton(onClick = { vm.open(Editor.EditList(shelf)) },
                modifier = Modifier.heightIn(min = 48.dp), enabled = !vm.busy && !vm.blocked) {
                Icon(Icons.Rounded.Edit, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Edit list")
            }
        }
        if (shelf == null) {
            Text("This list is no longer available.", Modifier.padding(18.dp), color = Soft)
            return@Column
        }
        LazyColumn(Modifier.fillMaxSize(), state = scroll, contentPadding = PaddingValues(bottom = 24.dp)) {
            item {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(shelf.name, Modifier.semantics { heading() }, fontSize = 28.sp, lineHeight = 32.sp,
                        fontWeight = FontWeight.Bold, letterSpacing = (-.8).sp)
                    Text(shelf.summary(members.size), color = Soft, fontSize = 14.sp)
                    if (shelf.description.isNotBlank()) ExpandableCopy(shelf.description, lines=3)
                    if (shelf.workIds.size > members.size) Text("Some titles are hidden or unavailable.", color = Soft)
                    if (shelf.workIds.isEmpty()) Text("Edit this list to add titles.", color = Soft)
                }
            }
            items(members, key = { it.value.id }) { (position, item) ->
                HorizontalDivider(Modifier.padding(horizontal = 18.dp), color = Line)
                Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { vm.show(Panel.Details(item.id)) }
                    .padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    if (shelf.ranked == true) Text((position + 1).toString(), color = Soft, fontWeight = FontWeight.SemiBold)
                    Cover(item, Modifier.width(56.dp).aspectRatio(if (item.type == "music") 1f else 2f / 3f))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.title, fontWeight = FontWeight.SemiBold)
                        Text(listOfNotNull(categoryName(item.type), item.year?.toString()).joinToString(" · "),
                            color = Soft, fontSize = 14.sp)
                        Stars(item.rating)
                        shelf.captions[item.id]?.let { Text(it, fontSize = 14.sp, lineHeight = 20.sp) }
                    }
                    Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, Modifier.size(18.dp), tint = Soft)
                }
            }
        }
    }
}
