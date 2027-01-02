package app.tastelog.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*

@Composable private fun <T> Choice(
    label: String, value: T, choices: List<T>, name: (T) -> String, onChange: (T) -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).clickable(role=Role.Button) { expanded = true }
            .heightIn(min=52.dp).padding(vertical=6.dp), verticalAlignment=Alignment.CenterVertically) {
            Text(label,Modifier.weight(1f),fontSize=15.sp)
            Text(name(value), Modifier.weight(1.45f,fill=false), color=Soft, fontSize=15.sp, maxLines=2, overflow=TextOverflow.Ellipsis)
            Icon(Icons.Rounded.ExpandMore,null,Modifier.padding(start=4.dp),tint=Soft)
        }
        DropdownMenu(expanded,{ expanded=false },Modifier.heightIn(max=360.dp),containerColor=Surface2) {
            choices.forEach { option ->
                DropdownMenuItem(text={ Text(name(option)) }, trailingIcon={
                    if (option==value) Icon(Icons.Rounded.Check, "Selected")
                }, onClick={ onChange(option); expanded=false })
            }
        }
    }
}

private fun Sequence<String>.uniqueNames() = listOf("") + map { it.trim() }
    .filter { it.isNotEmpty() }.distinctBy { it.lowercase() }.sortedWith(String.CASE_INSENSITIVE_ORDER).toList()

@OptIn(ExperimentalMaterial3Api::class)
@Composable internal fun BrowseSheet(vm: Session, scoped: List<Title>, close: () -> Unit, afterApply: () -> Unit) {
    var filter by remember { mutableStateOf(vm.browse) }
    var status by remember { mutableStateOf(vm.status) }
    var columns by remember { mutableIntStateOf(if(vm.large) 2 else vm.columns) }
    val genres = remember(scoped) { scoped.asSequence().flatMap { it.genres.asSequence() }.uniqueNames() }
    val platforms = remember(scoped) { scoped.asSequence().map { it.platform }.uniqueNames() }
    val decades = remember(scoped) {
        scoped.mapNotNullTo(mutableSetOf()) { it.year?.div(10)?.times(10) }.sortedDescending()
    }
    val criteria = filter.copy(order=BrowseOrder.UPDATED)
    val count = remember(scoped,vm.query,status,criteria) {
        countTitles(scoped, status, vm.query, criteria)
    }
    ModalBottomSheet(
        onDismissRequest=close, sheetState=rememberModalBottomSheetState(skipPartiallyExpanded=true),
        containerColor=Sheet, contentColor=Paper
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal=20.dp)) {
            Row(verticalAlignment=Alignment.CenterVertically) {
                Text("Filters & display", Modifier.weight(1f).semantics { heading() }, fontSize=21.sp, fontWeight=FontWeight.SemiBold)
                TextButton(onClick={ filter=BrowseOptions(); status=""; columns=3 }) { Text("Reset") }
            }
            Column(Modifier.weight(1f,fill=false).verticalScroll(rememberScrollState())) {
                Choice("Sort by", filter.order, BrowseOrder.entries, { it.label }) { filter=filter.copy(order=it) }
                Choice("Status", status, browseStatuses, { browseLabel(vm.category,it) }) { status=it }
                Choice("Rating", filter.rating, BrowseRating.entries, { it.label }) { filter=filter.copy(rating=it) }
                if(genres.size>1 || filter.genre.isNotEmpty()) {
                    Choice("Genre", filter.genre, genres, { it.ifEmpty { "All genres" } }) { filter=filter.copy(genre=it) }
                }
                if(platforms.size>1 || filter.platform.isNotEmpty()) {
                    Choice("Platform", filter.platform, platforms, { it.ifEmpty { "All platforms" } }) { filter=filter.copy(platform=it) }
                }
                if(decades.isNotEmpty() || filter.decade!=null) {
                    Choice<Int?>("Decade", filter.decade, listOf(null)+decades, { it?.let { d -> "${d}s" } ?: "All years" }) {
                        filter=filter.copy(decade=it)
                    }
                }
                HorizontalDivider(color=Line)
                Text("Covers per row",Modifier.padding(top=16.dp),fontSize=15.sp)
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                    for (n in 2..4) {
                        FilterChip(selected=n==columns, onClick={ columns=n },
                            modifier=Modifier.weight(1f).semantics { contentDescription="$n columns" },
                            label={
                                Row(horizontalArrangement=Arrangement.spacedBy(2.dp),verticalAlignment=Alignment.CenterVertically) {
                                    repeat(n) { Box(Modifier.width(5.dp).height(10.dp).background(if(n==columns) Paper else Soft,RoundedCornerShape(1.dp))) }
                                    Text("$n",Modifier.padding(start=5.dp))
                                }
                            })
                    }
                }
            }
            Button(onClick={
                val resultsChanged = filter != vm.browse || status != vm.status
                vm.browse=filter
                vm.status=status
                if (columns>2) vm.setColumns(columns) else vm.displayLarge(true)
                close()
                if (resultsChanged) afterApply()
            },modifier=Modifier.fillMaxWidth().padding(top=10.dp,bottom=16.dp).heightIn(min=50.dp)) {
                Text(if(count==1) "Show 1 title" else "Show $count titles")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable internal fun JumpSheet(alphabetical: List<Title>, alreadySorted: Boolean, close: () -> Unit, jump: (Int) -> Unit) {
    val positions = remember(alphabetical) { letterPositions(alphabetical).entries.toList() }
    ModalBottomSheet(onDismissRequest=close,containerColor=Sheet,contentColor=Paper) {
        Column(Modifier.fillMaxWidth().padding(start=18.dp,end=18.dp,bottom=18.dp)) {
            Text("Jump to letter",fontSize=21.sp,fontWeight=FontWeight.SemiBold)
            if (!alreadySorted) Text("Choosing a letter sorts the results A–Z.",color=Soft,fontSize=14.sp)
            LazyVerticalGrid(columns=GridCells.Adaptive(48.dp), modifier=Modifier.fillMaxWidth().padding(top=12.dp)) {
                items(positions, key={ it.key }) { entry ->
                    TextButton(onClick={ close(); jump(entry.value) },modifier=Modifier.heightIn(min=48.dp),
                        contentPadding=PaddingValues(0.dp)) { Text(entry.key,fontSize=18.sp) }
                }
            }
        }
    }
}
