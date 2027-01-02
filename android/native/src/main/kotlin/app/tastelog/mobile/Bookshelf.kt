package app.tastelog.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import kotlin.math.abs
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@Composable internal fun Fan(items:List<Title>,select:((Title)->Unit)?) {
    val works=items.take(5)
    if(works.isEmpty())return
    BoxWithConstraints(Modifier.fillMaxWidth().wrapContentWidth().widthIn(max=460.dp).fillMaxWidth()){
        val width=(maxWidth*.211f).coerceAtMost(104.dp)
        val step=(maxWidth-width-48.dp)/4
        Box(Modifier.fillMaxWidth().height(width*1.82f),contentAlignment=Alignment.Center){
            works.forEachIndexed { i,t->
                val delta=i-(works.size-1)/2f
                val interaction=if(select==null)Modifier else Modifier.semantics { contentDescription=t.title }.clickable(role=Role.Button){select(t)}
                Box(Modifier.offset(x=step*delta,y=width*(.05f*delta*delta-.04f))
                    .zIndex(5f-abs(delta)).graphicsLayer {
                        rotationZ=delta*7.5f
                        scaleX=1f-abs(delta)*.035f;scaleY=scaleX
                        shadowElevation=7.dp.toPx();shape=RoundedCornerShape(7.dp)
                    }.width(width).aspectRatio(if (t.type == "music") 1f else 2f/3f).then(interaction)){
                    Cover(t, Modifier.fillMaxSize())
                }
            }
        }
    }
}

@Composable private fun ShelfHeader(name: String, open: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 8.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(name, Modifier.weight(1f).semantics { heading() }, fontSize = 21.sp,
            fontWeight = FontWeight.SemiBold, letterSpacing = (-.6).sp)
        TextButton(onClick = open, modifier = Modifier.clearAndSetSemantics {
            contentDescription = "View all $name"
            role = Role.Button
            onClick { open(); true }
        }) {
            Text("View all", color = Soft)
            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, Modifier.size(18.dp), tint = Soft)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable internal fun HomeToolbar(preview: Boolean, search: () -> Unit, settings: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 4.dp),
        verticalAlignment = Alignment.CenterVertically) {
        // Measure the two actions first. On narrow phones the demo label can
        // wrap below the wordmark without pushing Settings off the screen.
        FlowRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Brand(Modifier.align(Alignment.CenterVertically))
            if (preview) Text("DEMO", Modifier.align(Alignment.CenterVertically).clip(CircleShape)
                .background(Surface2).padding(horizontal = 8.dp, vertical = 4.dp),
                color = Soft, fontSize = 10.sp, lineHeight = 12.sp, letterSpacing = 1.sp,
                fontWeight = FontWeight.Bold)
        }
        ActionIcon(Icons.Rounded.Search, "Search library", click = search)
        ActionIcon(Icons.Rounded.Settings, "Settings", click = settings)
    }
}

@Composable internal fun Bookshelf(vm: Session, lib: Library, titles: List<Title>, home: HomeContent) {
    val sections = vm.homeSections.distinct().filter {
        if (it == "diary") home.diary.isNotEmpty() else !home.shelves[it].isNullOrEmpty()
    }
    fun open(title: Title) = vm.show(Panel.Details(title.id))
    fun seeAll(id: String) {
        if (id == "diary") vm.switch(Section.DIARY)
        else {
            vm.resetFilters()
            vm.status = when (id) {
                "continue" -> "active"
                "updated" -> ""
                else -> id
            }
            vm.switch(Section.LIBRARY)
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 28.dp)) {
        item("toolbar") {
            HomeToolbar(vm.preview, vm::search) { vm.show(Panel.Settings) }
        }
        item("identity") {
            Column(Modifier.fillMaxWidth().padding(top = 5.dp)) {
                Fan(home.fan, ::open)
                ShelfProfile(lib, titles.size, home) { vm.switch(Section.DIARY) }
            }
        }
        if (titles.isEmpty()) item("empty") {
            val canAdd = lib.categories.isNotEmpty()
            Column(Modifier.fillMaxWidth().padding(26.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Your shelf is ready", fontWeight = FontWeight.Bold, fontSize = 22.sp)
                Text(if (canAdd) "Add a title to get started." else "Enable a collection in your web settings to get started.",
                    color = Soft, modifier = Modifier.padding(vertical = 10.dp), textAlign = TextAlign.Center)
                if (canAdd) Button(onClick = { vm.open(Editor.Add) }, enabled = !vm.busy && !vm.blocked) {
                    Text("Add a title")
                }
            }
        } else if (sections.isEmpty()) item("configure") {
            Column(Modifier.fillMaxWidth().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("The selected sections are empty.", color = Soft)
                TextButton(onClick = { vm.show(Panel.Settings) }) { Text("Choose sections") }
            }
        }
        for (id in sections) {
            item("header-$id") { ShelfHeader(homeLabel(id)) { seeAll(id) } }
            when (id) {
                "diary" -> items(home.diary, key = { "entry-" + it.first.id }) { (entry, title) ->
                    ActivityRow(entry, title) { open(title) }
                }
                "continue" -> item(id) { ContinueRow(vm, home, ::open) }
                else -> item(id) { CoverRow(home.shelves.getValue(id), ::open) }
            }
        }
    }
}

@Composable private fun ContinueRow(vm: Session, home: HomeContent, open: (Title) -> Unit) {
    val works = home.shelves.getValue("continue")
    val state = rememberLazyListState()
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val cardWidth = if (works.size == 1) maxWidth - 36.dp else (maxWidth * .746f).coerceAtMost(315.dp)
        LazyRow(state = state, flingBehavior = rememberSnapFlingBehavior(lazyListState = state),
            contentPadding = PaddingValues(horizontal = 18.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(works, key = { it.id }) { title ->
                Row(Modifier.width(cardWidth).clip(RoundedCornerShape(16.dp)).background(Sheet)
                    .clickable(role = Role.Button) { open(title) }.padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Cover(title, Modifier.width(72.dp).aspectRatio(if (title.type == "music") 1f else 2f / 3f))
                    Column(Modifier.weight(1f)) {
                        Text(title.title, fontSize = 16.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold,
                            maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(title.continueProgress(home.lastSessions[title.id]), color = Soft, fontSize = 13.sp, lineHeight = 19.sp,
                            maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Spacer(Modifier.height(4.dp))
                        FilledTonalButton(onClick = {
                            vm.open(when {
                                title.type == "books" -> Editor.Reading(title)
                                title.caughtUp() -> Editor.Edit(title)
                                title.type == "tv" || title.type == "anime" -> Editor.Log(title, advance = true)
                                title.musicKind == "artist" || title.type == "comics" -> Editor.Edit(title)
                                else -> Editor.Log(title)
                            })
                        }, enabled = !vm.busy && !vm.blocked,
                            modifier = Modifier.heightIn(min = 48.dp).semantics {
                                contentDescription = title.continueAction() + " for " + title.title
                            }, contentPadding = PaddingValues(14.dp, 6.dp)) {
                            Text(title.continueAction(), fontSize = 14.sp, textAlign = TextAlign.Center)
                        }
                    }
                }
            }
        }
    }
}

@Composable private fun CoverRow(works: List<Title>, open: (Title) -> Unit) {
    val music = works.all { it.type == "music" }
    LazyRow(contentPadding = PaddingValues(horizontal = 18.dp),
        horizontalArrangement = Arrangement.spacedBy(11.dp)) {
        items(works.take(12), key = { it.id }) { title ->
            Column(Modifier.width(99.dp).clip(RoundedCornerShape(8.dp))
                .clickable(role = Role.Button) { open(title) }) {
                Box(Modifier.fillMaxWidth().height(if (music) 99.dp else 149.dp), contentAlignment = Alignment.Center) {
                    Cover(title, Modifier.fillMaxWidth().aspectRatio(if (title.type == "music") 1f else 2f / 3f))
                }
                Text(title.title, Modifier.padding(top = 6.dp), fontSize = 13.sp, lineHeight = 17.sp,
                    fontWeight = FontWeight.Medium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Stars(title.rating, 13)
            }
        }
    }
}

@Composable private fun ActivityRow(entry: Entry, title: Title, open: () -> Unit) {
    val date = remember(entry.date) {
        runCatching { LocalDate.parse(entry.date).format(DateTimeFormatter.ofPattern("d MMM")) }.getOrDefault("Undated")
    }
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = open)
        .padding(horizontal = 18.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Cover(title, Modifier.width(36.dp).aspectRatio(if (title.type == "music") 1f else 2f / 3f))
        Column(Modifier.weight(1f)) {
            Text(title.title, fontSize = 15.sp, fontWeight = FontWeight.Medium, maxLines = 1,
                overflow = TextOverflow.Ellipsis)
            Text(entry.activity(title), color = Soft, fontSize = 13.sp, lineHeight = 18.sp)
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(date, color = Soft, fontSize = 13.sp)
            Stars(entry.rating, 13)
        }
    }
}
