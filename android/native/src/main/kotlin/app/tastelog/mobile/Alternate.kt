package app.tastelog.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@Composable internal fun AlternateHome(vm:Session,lib:Library,titles:List<Title>) {
    val journal=vm.layout=="Journal"
    val index=remember(titles,lib,journal){
        val history = if(journal) lib.historyOnly.filter{ it.type in lib.categories } else emptyList()
        (titles+history).associateBy{it.id}
    }
    val featured=remember(lib,titles){
        (titles.filter{it.status=="active"}+lib.defining.mapNotNull(index::get)+titles).distinctBy{it.id}.take(5)
    }
    val days=remember(journal,lib,index){
        if(journal) lib.entries.asSequence().filter{it.workId in index}.take(16).groupBy{it.date} else emptyMap()
    }
    val queue=remember(journal,titles){
        titles.filter{if(journal) it.status=="active" else it.status=="backlog"||it.status=="wishlist"}.take(12)
    }
    fun open(t:Title){vm.show(Panel.Details(t.id))}
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(bottom=28.dp)){
        item("toolbar"){
            HomeToolbar(vm.preview, vm::search) { vm.show(Panel.Settings) }
        }
        if(titles.isEmpty() && days.isEmpty()) item {
            Column(Modifier.padding(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
                Text(lib.name,fontSize=26.sp,fontWeight=FontWeight.Bold)
                Text("Your first title will appear here.",color=Soft)
                Button(onClick={vm.open(Editor.Add)},enabled=!vm.busy&&!vm.blocked){Text("Add a title")}
            }
        } else if(!journal) {
            item("spotlight"){Spotlight(vm,featured,::open)}
        } else {
            item("journal"){
                Row(Modifier.fillMaxWidth().padding(start=18.dp,end=6.dp,top=10.dp),verticalAlignment=Alignment.CenterVertically){
                    Text("Journal",Modifier.weight(1f).semantics{heading()},fontWeight=FontWeight.Bold,fontSize=28.sp,letterSpacing=(-.8).sp)
                    TextButton(onClick={vm.switch(Section.DIARY)}){Text("View diary")}
                }
                if(days.isEmpty()) Text("Log a title to begin your journal.",Modifier.padding(18.dp),color=Soft)
            }
            days.forEach { (date,events)->
                item("day/$date"){
                    val label=if(date.isBlank()) "Undated" else LocalDate.parse(date).format(DateTimeFormatter.ofPattern("EEEE, d MMM yyyy"))
                    Text(label,Modifier.padding(start=18.dp,top=20.dp,bottom=8.dp).semantics{heading()},color=Soft,fontSize=14.sp)
                    HorizontalDivider(Modifier.padding(horizontal=18.dp),color=Line)
                }
                items(events,key={it.id}){event->
                    val t=index.getValue(event.workId)
                    Row(Modifier.fillMaxWidth().clickable(role=Role.Button){open(t)}.padding(horizontal=18.dp,vertical=12.dp),
                        horizontalArrangement=Arrangement.spacedBy(16.dp),verticalAlignment=Alignment.CenterVertically){
                        Cover(t,Modifier.width(66.dp).aspectRatio(if(t.type=="music")1f else 2f/3f))
                        Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)){
                            Text(t.title,fontWeight=FontWeight.SemiBold,fontSize=18.sp,maxLines=2,overflow=TextOverflow.Ellipsis)
                            val detail=when(event.kind){
                                "episodes" -> "Season "+event.season+" · Ep "+event.episodeTo
                                "season" -> "Season "+event.season
                                "session" -> event.minutes?.let{"Played · $it min"}?:"Played"
                                else -> statusName(t.type,"completed")
                            }
                            Text(categoryName(t.type)+" · "+detail,color=Soft,fontSize=13.sp)
                            Stars(event.rating)
                            if(event.review.isNotBlank()) Text(if(event.spoiler)"Spoiler hidden" else event.review,
                                lineHeight=21.sp,fontSize=15.sp,maxLines=3,overflow=TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
        if(queue.isNotEmpty()) item("queue"){
            Row(Modifier.padding(start=18.dp,end=6.dp,top=12.dp),verticalAlignment=Alignment.CenterVertically){
                Text(if(journal)"Continue" else "Up next",Modifier.weight(1f).semantics{heading()},fontSize=21.sp,fontWeight=FontWeight.SemiBold)
                TextButton(onClick={
                    vm.resetFilters();vm.status=if(journal)"active" else "planned";vm.switch(Section.LIBRARY)
                }){Text("View all",color=Soft)}
            }
            LazyRow(contentPadding=PaddingValues(horizontal=18.dp),horizontalArrangement=Arrangement.spacedBy(12.dp)){
                items(queue,key={it.id}){t->
                    Column(Modifier.width(100.dp).clickable(role=Role.Button){open(t)}){
                        Box(Modifier.size(100.dp,150.dp),contentAlignment=Alignment.Center){
                            Cover(t,Modifier.fillMaxWidth().aspectRatio(if(t.type=="music")1f else 2f/3f))
                        }
                        Text(t.title,Modifier.padding(top=6.dp),fontSize=13.sp,maxLines=2,overflow=TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

@Composable private fun Spotlight(vm:Session,featured:List<Title>,open:(Title)->Unit){
    val pager=rememberPagerState(pageCount={featured.size})
    val current=featured[pager.currentPage.coerceAtMost(featured.lastIndex)]
    Column(Modifier.fillMaxWidth().padding(top=14.dp),horizontalAlignment=Alignment.CenterHorizontally){
        Text(if(current.status=="active")"CONTINUE" else "SPOTLIGHT",color=Soft,fontSize=11.sp,letterSpacing=2.sp,fontWeight=FontWeight.Bold)
        HorizontalPager(pager,contentPadding=PaddingValues(horizontal=40.dp),modifier=Modifier.fillMaxWidth().padding(vertical=14.dp)){page->
            val t=featured[page]
            Box(Modifier.fillMaxWidth().height(238.dp),contentAlignment=Alignment.Center){
                Cover(t,Modifier.height(if(t.type=="music")214.dp else 238.dp).aspectRatio(if(t.type=="music")1f else 2f/3f)
                    .clickable(role=Role.Button){open(t)})
            }
        }
        Text(current.title,Modifier.padding(horizontal=18.dp).semantics{heading()},fontSize=27.sp,lineHeight=31.sp,fontWeight=FontWeight.Bold,
            textAlign=androidx.compose.ui.text.style.TextAlign.Center,letterSpacing=(-.8).sp,maxLines=2,overflow=TextOverflow.Ellipsis)
        Text(categoryName(current.type)+" · "+progressText(current),Modifier.padding(6.dp),fontSize=14.sp,color=Soft)
        Row(Modifier.padding(vertical=8.dp),horizontalArrangement=Arrangement.spacedBy(10.dp)){
            Button(onClick={vm.open(when{
                current.type=="books" -> Editor.Reading(current)
                current.musicKind=="artist" -> Editor.Edit(current)
                else -> Editor.Log(current)
            })},enabled=!vm.busy&&!vm.blocked,modifier=Modifier.heightIn(min=48.dp)){
                Text(when{current.type=="books"->"Progress";current.musicKind=="artist"->"Edit";else->"Log entry"})
            }
            FilledTonalButton(onClick={open(current)},modifier=Modifier.heightIn(min=48.dp)){Text("View title")}
        }
        if(featured.size>1) Row(Modifier.padding(top=10.dp),horizontalArrangement=Arrangement.spacedBy(5.dp)){
            repeat(featured.size){n->
                val active=n==pager.currentPage
                Box(Modifier.size(if(active)19.dp else 6.dp,6.dp).background(if(active)Paper else Surface2,CircleShape))
            }
        }
    }
}
