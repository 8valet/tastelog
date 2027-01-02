package app.tastelog.mobile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.scrollable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.layout
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*

// Prepare each action with the toolbar. Switch its placement without composing a new
// Material button in the frame that the search field disappears.
@Composable private fun ScrollAction(visible: () -> Boolean, content: @Composable () -> Unit) {
    Box(Modifier.layout { measurable, constraints ->
        val action = measurable.measure(constraints)
        val show = visible()
        layout(if (show) action.width else 0, action.height) {
            if (show) action.place(0, 0)
        }
    }) { content() }
}

@Composable private fun CollectionHeader(
    vm: Session, index: BrowseIndex, categories: List<String>, count: Int,
    collapsed: State<Boolean>, editing: Boolean, edit: (Boolean) -> Unit,
    choose: (String) -> Unit, filters: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    val total = index.scope(vm.category).size
    Row(Modifier.fillMaxWidth().padding(start=12.dp, end=6.dp, top=4.dp),verticalAlignment=Alignment.CenterVertically) {
        Box(Modifier.weight(1f)) {
            Column(Modifier.clip(RoundedCornerShape(10.dp)).clickable(role=Role.Button) { expanded=true }
                .heightIn(min=56.dp).padding(start=4.dp), verticalArrangement=Arrangement.Center) {
                Row(verticalAlignment=Alignment.CenterVertically) {
                    Text(categoryName(vm.category), Modifier.weight(1f,fill=false).semantics { heading() },
                        fontSize=23.sp,lineHeight=27.sp,fontWeight=FontWeight.Bold,letterSpacing=(-.6).sp,
                        maxLines=1,overflow=TextOverflow.Ellipsis)
                    Icon(Icons.Rounded.ExpandMore,"Choose category",tint=Soft)
                }
                val metric = if (count==total) "$count" else "$count of $total"
                Text(metric + if(total==1) " title" else " titles", color=Soft, fontSize=13.sp, lineHeight=16.sp)
            }
            DropdownMenu(expanded, { expanded=false },containerColor=Sheet) {
                for(cat in listOf("")+categories) {
                    DropdownMenuItem(text={Text(categoryName(cat))},
                        trailingIcon={Text(index.scope(cat).size.toString(),color=Soft)},
                        onClick={expanded=false; choose(cat)})
                }
            }
        }
        if (editing) {
            TextButton(onClick={edit(false)}) { Text("Done") }
        } else {
            ScrollAction({ collapsed.value }) {
                ActionIcon(Icons.Rounded.Search,"Search your library") { vm.searchFocus=true }
            }
            if (!vm.preview) ActionIcon(Icons.Rounded.Refresh,"Refresh",!vm.busy,vm::refresh)
            ActionIcon(Icons.Rounded.Edit,"Quick edit mode",!vm.busy && !vm.blocked) { edit(true) }
            Box {
                ActionIcon(Icons.Rounded.Tune,"Display and sorting",click=filters)
                if (vm.browse!=BrowseOptions() || vm.status !in quickStatuses) {
                    Box(Modifier.align(Alignment.TopEnd).padding(5.dp).size(7.dp).background(Paper,RoundedCornerShape(4.dp)))
                }
            }
        }
    }
}

@Composable private fun SearchLibrary(vm:Session, onChange:(String)->Unit) {
    val focus = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    LaunchedEffect(vm.searchFocus) {
        if(vm.searchFocus) {
            focus.requestFocus()
            keyboard?.show()
            vm.searchFocus=false
        }
    }
    TextField(vm.query, onChange, Modifier.fillMaxWidth().padding(top=6.dp).focusRequester(focus),
        placeholder={Text("Search your library")}, leadingIcon={Icon(Icons.Rounded.Search,null,tint=Soft)},
        trailingIcon={ if(vm.query.isNotEmpty()) ActionIcon(Icons.Rounded.Close,"Clear search") { onChange("") } },
        singleLine=true,shape=RoundedCornerShape(16.dp),keyboardOptions=KeyboardOptions(imeAction=ImeAction.Search),
        keyboardActions=KeyboardActions(onSearch={ keyboard?.hide() }),
        colors=TextFieldDefaults.colors(focusedContainerColor=Surface2,unfocusedContainerColor=Sheet,
            focusedIndicatorColor=Color.Transparent,unfocusedIndicatorColor=Color.Transparent))
}

@Composable private fun QuickStatuses(type:String,status:String,select:(String)->Unit) {
    val activeStatuses = if(status in quickStatuses) quickStatuses else listOf("",status,"active","completed")
    val scroll = rememberScrollState()
    LaunchedEffect(activeStatuses) { scroll.scrollTo(0) }
    Row(Modifier.horizontalScroll(scroll).padding(vertical=4.dp),
        horizontalArrangement=Arrangement.spacedBy(2.dp)) {
        for(id in activeStatuses) {
            val active = id==status
            Box(Modifier.sizeIn(minWidth=48.dp,minHeight=48.dp).semantics { selected=active }
                .clip(RoundedCornerShape(16.dp)).clickable{ select(id) },contentAlignment=Alignment.Center) {
                Text(browseLabel(type,id),modifier=Modifier.clip(RoundedCornerShape(20.dp))
                    .background(if(active) Paper else Color.Transparent).padding(horizontal=8.dp,vertical=7.dp),
                    color=if(active) Ink else Soft,fontSize=13.sp,lineHeight=18.sp,fontWeight=FontWeight.SemiBold)
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable private fun GridTitle(
    t:Title, columns:Int, albums:Boolean, editing:Boolean, ratings:GridRatings, prints:GridPrintCache,
    details:()->Unit, edit:()->Unit
) {
    // Prepare the feedback node with the tile. A drag should not need an extra
    // stationary redraw to attach the indication on pointer down.
    val interactions = remember(t.id) { MutableInteractionSource() }
    Column(Modifier.fillMaxWidth().padding(bottom=15.dp)
        .combinedClickable(interactionSource=interactions, indication=LocalIndication.current,
            onClick=if (editing) edit else details,
            onClickLabel=if(editing) "Quick edit" else "View title", onLongClickLabel="Quick edit",onLongClick=edit)) {
        Box(Modifier.fillMaxWidth().aspectRatio(if(albums) 1f else 2f/3f),contentAlignment=Alignment.Center) {
            GridCover(t,Modifier.fillMaxWidth().aspectRatio(if(t.type=="music") 1f else 2f/3f), prints)
            if (editing) Icon(Icons.Rounded.Edit,null,Modifier.align(Alignment.TopEnd).padding(5.dp)
                .background(Paper,RoundedCornerShape(16.dp)).padding(5.dp).size(15.dp),tint=Ink)
        }
        Text(t.title,Modifier.padding(top=6.dp,bottom=3.dp),lineHeight=17.sp,
            fontSize=if(columns==4) 13.sp else 14.sp,fontWeight=FontWeight.Medium,maxLines=2,overflow=TextOverflow.Ellipsis)
        if(t.rating!=null) ratings.Rating(t.rating)
        else Text(if(columns==4 && t.status=="backlog" && t.type!="games") "Planned" else statusName(t.type,t.status),
            fontSize=12.sp,lineHeight=16.sp,color=Soft,maxLines=1,overflow=TextOverflow.Ellipsis)
    }
}

// A single padding inset reserves the two controls. The grid indices are title indices.
private fun LazyGridState.searchOffset(height: Int): Int =
    if (firstVisibleItemIndex > 0) height else firstVisibleItemScrollOffset.coerceIn(0, height)

@Composable private fun TitleGrid(
    vm: Session, matches: List<Title>, grid: LazyGridState, columns: Int,
    albums: Boolean, editing: Boolean, search: @Composable () -> Unit,
    searchHeight: Int, pinnedHeight: Int, controls: @Composable () -> Unit, empty: @Composable () -> Unit
) {
    val keyboard = LocalSoftwareKeyboardController.current
    val ratings = rememberGridRatings(if (columns == 4) 11 else 13)
    val prints = remember { GridPrintCache() }
    val density = LocalDensity.current
    Box(Modifier.fillMaxSize().clipToBounds()) {
        LazyVerticalGrid(columns=GridCells.Fixed(columns), state=grid, modifier=Modifier.fillMaxSize(),
            contentPadding=PaddingValues(start=16.dp, end=16.dp, bottom=9.dp,
                top=with(density) { (searchHeight + pinnedHeight).toDp() }),
            horizontalArrangement=Arrangement.spacedBy(if(columns==4) 8.dp else 10.dp)) {
            if (matches.isEmpty()) {
                item(key=-3, span={ GridItemSpan(maxLineSpan) }, contentType="empty") { empty() }
            }
            items(matches,key={it.id}) { t ->
                GridTitle(t,columns,albums,editing,ratings,prints,
                    details={keyboard?.hide();vm.show(Panel.Details(t.id))},
                    edit={keyboard?.hide();vm.open(Editor.Edit(t))})
            }
        }
        // The two rows stay mounted, including the text input and its focus state. Only
        // their layer moves during the first part of the drag. The viewport never resizes.
        Column(Modifier.fillMaxWidth().padding(horizontal=16.dp)
            .graphicsLayer { translationY = -grid.searchOffset(searchHeight).toFloat() }
            .scrollable(state=grid, orientation=Orientation.Vertical, reverseDirection=true)) {
            search()
            controls()
        }
    }
}

@Composable internal fun Collection(
    vm: Session, titles: List<Title>, categories: List<String>,
    browseIndex: BrowseIndex = remember(titles) { BrowseIndex(titles) }
) {
    var filters by remember { mutableStateOf(false) }
    var jumping by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    val keyboard = LocalSoftwareKeyboardController.current
    val matches = remember(browseIndex,vm.category,vm.status,vm.query,vm.browse) {
        browseIndex.matches(vm.category,vm.status,vm.query,vm.browse)
    }
    val grid = rememberLazyGridState()
    val sorted = vm.browse.order==BrowseOrder.NAME
    val columns = if (vm.large) 2 else vm.columns
    val density = LocalDensity.current
    var pinnedHeight by remember(density) { mutableIntStateOf(with(density) { 56.dp.roundToPx() }) }
    var searchHeight by remember(density) { mutableIntStateOf(with(density) { 62.dp.roundToPx() }) }
    val collapsed = remember(grid, density) {
        derivedStateOf { grid.searchOffset(searchHeight) == searchHeight }
    }
    var searchFocused by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    LaunchedEffect(grid, collapsed) {
        snapshotFlow { collapsed.value }.collect { hidden ->
            if (hidden && searchFocused && !vm.searchFocus) focus.clearFocus()
        }
    }
    fun top() = grid.requestScrollToItem(0)
    LaunchedEffect(vm.searchFocus) { if(vm.searchFocus) top() }
    LaunchedEffect(vm) {
        snapshotFlow { vm.section == Section.LIBRARY }.collect { visible ->
            if (!visible) {
                editing = false
                filters = false
                jumping = false
            }
        }
    }
    BackHandler(enabled=editing && vm.editor==null && vm.section == Section.LIBRARY) { editing=false }
    Column(Modifier.fillMaxSize()) {
        CollectionHeader(vm,browseIndex,categories,matches.size,collapsed,editing,
            edit={ keyboard?.hide(); editing=it },
            choose={ cat ->
                keyboard?.hide()
                if(vm.category!=cat) {
                    vm.category=cat
                    top()
                }
            },filters={ keyboard?.hide();filters=true })
        TitleGrid(vm, matches, grid, columns, vm.category == "music", editing, search = {
            Box(Modifier.fillMaxWidth().onSizeChanged { searchHeight = it.height }
                .onFocusChanged { searchFocused = it.hasFocus }) {
                if (editing) Text("Tap a cover to edit", Modifier.padding(vertical=8.dp), color=Soft, fontSize=14.sp)
                else SearchLibrary(vm) { vm.query=it; top() }
            }
        }, searchHeight = searchHeight, pinnedHeight = pinnedHeight, controls = {
            Row(Modifier.fillMaxWidth().background(Ink).onSizeChanged { pinnedHeight = it.height },
                verticalAlignment=Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) {
                    QuickStatuses(vm.category,vm.status) { vm.status=it; keyboard?.hide(); top() }
                }
                if (matches.size > 9 && !editing) ScrollAction({ sorted || collapsed.value }) {
                    val gap = with(LocalDensity.current) { 15.dp.roundToPx() }
                    val indicator by remember(matches, sorted, gap) {
                        derivedStateOf(structuralEqualityPolicy()) {
                            if (!sorted) return@derivedStateOf "A–Z"
                            // Android also reports the row covered by the pinned filters.
                            val layout = grid.layoutInfo
                            val topEdge = layout.viewportStartOffset + pinnedHeight + gap
                            val first = layout.visibleItemsInfo.firstOrNull { it.offset.y + it.size.height > topEdge }
                            first?.let { matches.getOrNull(it.index) }
                                ?.let { initialOf(it.title) } ?: "A–Z"
                        }
                    }
                    TextButton(onClick={ keyboard?.hide();jumping=true },contentPadding=PaddingValues(0.dp),
                        modifier=Modifier.size(48.dp).semantics { contentDescription="Jump to letter" }) {
                        Text(indicator,Modifier.background(Surface2,RoundedCornerShape(10.dp)).padding(7.dp),
                            fontWeight=FontWeight.Bold,fontSize=13.sp)
                    }
                }
            }
        }, empty = {
            Column(Modifier.fillMaxWidth().padding(vertical=24.dp),horizontalAlignment=Alignment.CenterHorizontally) {
                Text(if(titles.isEmpty()) "Your library is empty" else "No titles found",fontSize=20.sp,fontWeight=FontWeight.Bold)
                if(titles.isNotEmpty()) TextButton(onClick={vm.resetFilters();keyboard?.hide();top()}) {
                    Text("Clear filters")
                }
                if(categories.isNotEmpty()) TextButton(onClick={vm.open(Editor.Add)},enabled=!vm.busy && !vm.blocked) {
                    Text("Add a title")
                }
            }
        })
    }
    if(filters) BrowseSheet(vm,browseIndex.scope(vm.category),close={filters=false},afterApply={top()})
    if(jumping) {
        val alphabetical = remember(browseIndex,vm.category,vm.status,vm.query,vm.browse) {
            if (sorted) matches
            else browseIndex.matches(vm.category,vm.status,vm.query,vm.browse.copy(order=BrowseOrder.NAME))
        }
        JumpSheet(alphabetical,sorted,close={jumping=false}) { position ->
            vm.browse=vm.browse.copy(order=BrowseOrder.NAME)
            // Leave the destination row fully visible below the pinned controls.
            grid.requestScrollToItem(position, searchHeight)
        }
    }
}
