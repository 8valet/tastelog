package app.tastelog.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage

@Composable internal fun ExpandableCopy(text: String, lines: Int = 4) {
    var expanded by rememberSaveable(text) { mutableStateOf(false) }
    var clipped by remember(text,lines) { mutableStateOf(false) }
    Column {
        Text(text, color=Soft, lineHeight=22.sp, maxLines=if(expanded) Int.MAX_VALUE else lines,
            overflow=TextOverflow.Ellipsis, onTextLayout={ if (!expanded) clipped = it.hasVisualOverflow })
        if (expanded || clipped) TextButton(onClick={expanded=!expanded}, contentPadding=PaddingValues(horizontal=0.dp)) {
            Text(if(expanded)"Show less" else "Read more")
        }
    }
}

internal fun relatedTitles(t:Title, lib:Library): List<Title> {
    val terms = (t.genres + t.tags).mapTo(hashSetOf()) { it.lowercase() }
    return lib.titles.asSequence().filter { it.id != t.id && it.type in lib.categories }.mapNotNull { candidate ->
        val sameType = candidate.type == t.type
        val creator = t.creator.isNotBlank() && t.creator.equals(candidate.creator,true)
        val overlap = (candidate.genres + candidate.tags).count { it.lowercase() in terms }
        if (!sameType && !creator && overlap == 0) null
        else candidate to (overlap * 4 + (if (creator) 8 else 0) + (if(sameType) 2 else 0))
    }.sortedByDescending { it.second }.take(8).map { it.first }.toList()
}

internal fun titleFacts(t: Title): String = buildList {
    t.year?.let { add(it.toString()) }
    when(t.type) {
        "games" -> { if (t.platform.isNotBlank()) add(t.platform); if (t.edition.isNotBlank()) add(t.edition) }
        "tv","anime" -> {
            t.seasonCount?.takeIf{it>0}?.let { add(if(it==1)"1 season" else "$it seasons") }
            t.episodeCount?.takeIf{it>0}?.let { add(if(it==1)"1 episode" else "$it episodes") }
        }
        "books","comics" -> {
            if(t.format.isNotBlank()) add(t.format)
            if(t.readingUnit=="pages") t.total?.let { add("$it pages") }
        }
        "music" -> if(t.musicKind.isNotBlank()) add(t.musicKind.replaceFirstChar { it.uppercase() })
        else -> if(t.format.isNotBlank()) add(t.format)
    }
}.joinToString(" · ")

@Composable internal fun TitleArt(t:Title, demo:Boolean) {
    val artwork = LocalArtwork.current
    val backdrop = remember(t.backdrop,artwork) {
        val uri = t.backdrop
        if(uri.length <= 340000 && uri.startsWith(JPEG_PREFIX)) {
            artwork?.request(uri, inlineOnly = true)
        } else null
    }
    val illustrated = demo && t.id.startsWith("demo:")
    val hasBackdrop = backdrop != null || illustrated
    Box(Modifier.fillMaxWidth()) {
        if(hasBackdrop) Box(Modifier.fillMaxWidth().height(170.dp).clip(RoundedCornerShape(16.dp))) {
            if (backdrop != null && artwork != null) AsyncImage(backdrop,null,imageLoader=artwork.loader,
                modifier=Modifier.fillMaxSize(),contentScale=ContentScale.Crop)
            else Print(t,false)
            Box(Modifier.fillMaxSize().background(Brush.verticalGradient(
                0f to Color.Transparent, 0.39f to Ink.copy(alpha=.12f), 0.65f to Ink.copy(alpha=.84f), 1f to Ink)))
        }
        val long = t.title.length > 32 || androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.25f
        Column(Modifier.padding(top=if(hasBackdrop) 81.dp else 6.dp)) {
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(15.dp)) {
                Cover(t, Modifier.width(if(t.type=="music") 122.dp else 110.dp).aspectRatio(if (t.type=="music") 1f else 2f/3f))
                Column(Modifier.weight(1f).padding(top=if(hasBackdrop) 22.dp else 0.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                    Text(categoryName(t.type).uppercase(),color=Soft,fontSize=11.sp,lineHeight=14.sp,letterSpacing=1.5.sp,fontWeight=FontWeight.Bold)
                    if (!long) TitleHeading(t.title)
                    if(t.creator.isNotBlank()) Text(t.creator, fontSize=15.sp, maxLines=2,overflow=TextOverflow.Ellipsis)
                    val facts=titleFacts(t)
                    if (facts.isNotBlank()) Text(facts, color=Soft, fontSize=14.sp,lineHeight=19.sp)
                    if(t.rating!=null || t.liked) Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                        Stars(t.rating,17)
                        if(t.liked) Icon(Icons.Rounded.Favorite,"Liked",Modifier.size(16.dp))
                    }
                }
            }
            if (long) { Spacer(Modifier.height(12.dp)); TitleHeading(t.title) }
            if (t.genres.isNotEmpty()) Text(t.genres.take(4).joinToString("  ·  "),Modifier.padding(top=10.dp),color=Soft,fontSize=14.sp)
        }
    }
}

@Composable private fun TitleHeading(text:String) {
    Text(text,Modifier.semantics { heading() },fontWeight=FontWeight.Bold,fontSize=26.sp,lineHeight=30.sp,letterSpacing=(-.8).sp)
}

@Composable internal fun RelatedShelf(vm:Session, items:List<Title>) {
    LazyRow(horizontalArrangement=Arrangement.spacedBy(12.dp)) {
        items(items,key={it.id}) { t ->
            Column(Modifier.width(96.dp).clip(RoundedCornerShape(8.dp)).clickable(role=Role.Button){vm.show(Panel.Details(t.id))}) {
                Box(Modifier.fillMaxWidth().height(144.dp),contentAlignment=Alignment.Center){
                    Cover(t,Modifier.fillMaxWidth().aspectRatio(if (t.type=="music") 1f else 2f/3f))
                }
                Text(t.title,Modifier.padding(top=6.dp),maxLines=2,overflow=TextOverflow.Ellipsis,fontSize=14.sp,lineHeight=18.sp)
            }
        }
    }
}
