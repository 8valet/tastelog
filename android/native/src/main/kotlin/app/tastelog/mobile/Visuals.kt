package app.tastelog.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.StarHalf
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import kotlin.math.*
import kotlin.random.Random

internal val Ink = Color(0xFF090A0C)
internal val Sheet = Color(0xFF151618)
internal val Soft = Color(0xFFA6A8AE)
internal val Paper = Color(0xFFF4F4F3)
internal val Line = Color(0xFF292B2E)
internal val Surface2 = Color(0xFF222427)
internal val Scheme = darkColorScheme(
    primary=Paper, onPrimary=Ink, primaryContainer=Surface2, onPrimaryContainer=Paper,
    inversePrimary=Ink, secondary=Paper, onSecondary=Ink, secondaryContainer=Surface2,
    onSecondaryContainer=Paper, tertiary=Paper, onTertiary=Ink, surface=Sheet, background=Ink,
    onBackground=Paper, onSurface=Paper, surfaceVariant=Surface2, onSurfaceVariant=Soft,
    surfaceContainerLowest=Ink, surfaceContainerLow=Sheet, surfaceContainer=Sheet,
    surfaceContainerHigh=Surface2, surfaceContainerHighest=Line, surfaceTint=Color.Transparent,
    outline=Color(0xFF5F6166), outlineVariant=Line
)

fun categoryName(type:String):String = when(type){
    "movies" -> "Movies"; "tv" -> "TV shows"; "anime" -> "Anime"; "games" -> "Games"
    "comics" -> "Manga & Comics"; "books" -> "Books"; "music" -> "Music"; else -> "All titles"
}
fun statusName(type:String,status:String):String {
    val labels=when(type){
        "games" -> listOf("Backlog","Playing","Played")
        "books","comics" -> listOf("Plan to read","Reading","Read")
        "music" -> listOf("Plan to listen","Listening","Listened")
        else -> listOf("Plan to watch","Watching","Watched")
    }
    return when(status){
        "backlog" -> labels[0]; "active" -> labels[1]; "completed" -> labels[2]
        "wishlist" -> "Wishlist"; "paused" -> "Paused"; "dropped" -> "Dropped"
        else -> "All statuses"
    }
}

internal fun progressText(t:Title):String = when {
    t.type in listOf("tv","anime") && t.episodes>0 -> "Season ${t.season} · Episode ${t.episodes}"
    t.type=="games" && t.hours!=null -> "${t.hours.toString().removeSuffix(".0")} h" + if(t.platform.isBlank()) "" else " · ${t.platform}"
    t.type=="comics" && t.chapter!=null -> "Chapter ${t.chapter}"
    t.type=="books" && t.position!=null -> when(t.readingUnit){
        "seconds" -> "${t.position.toInt()/60} min"
        "percent" -> "${t.position.toInt()}%"
        else -> "Page ${t.position.toInt()}" + (t.total?.let{" of $it"}?:"")
    }
    else -> statusName(t.type,t.status)
}

@Composable internal fun ActionIcon(icon:ImageVector,label:String,enabled:Boolean=true,click:()->Unit) {
    IconButton(onClick=click,enabled=enabled,modifier=Modifier.size(48.dp)) {
        Icon(icon,contentDescription=label,modifier=Modifier.size(23.dp))
    }
}

@Composable internal fun Brand(modifier:Modifier=Modifier){
    Row(modifier,verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)){
        Canvas(Modifier.size(22.dp,24.dp)){
            val stroke=size.width*.15f
            listOf(.1f to .12f,.42f to .27f,.69f to .09f).forEachIndexed{i,(x,y)->
                drawLine(Paper,Offset(x*size.width,y*size.height),
                    Offset((if(i==2).91f else x)*size.width,.88f*size.height),stroke,StrokeCap.Round)
            }
        }
        Text("TasteLog",fontSize=22.sp,letterSpacing=(-.8).sp,fontWeight=FontWeight.Bold)
    }
}

// In-app type and original illustrations for missing art. No online request for sample titles.
private val prints=listOf(
    listOf(0xFFBED0CF,0xFFEAE3D5,0xFF17303A),listOf(0xFF506490,0xFFFCC199,0xFF27253B),
    listOf(0xFF17353D,0xFF81CFB7,0xFF071A23),listOf(0xFFB9654A,0xFFF3C785,0xFF4C2023),
    listOf(0xFF303D50,0xFFA9BDCC,0xFF10151B),listOf(0xFF894338,0xFFF39960,0xFF2B1725),
    listOf(0xFF7379AA,0xFFE8B7C9,0xFF252040),listOf(0xFF094560,0xFF80CFC9,0xFF071C33),
    listOf(0xFF234236,0xFFC7BC74,0xFF0B2118)
).map { it.map(::Color) }

internal fun androidx.compose.ui.graphics.drawscope.DrawScope.drawPrint(code: Int, music: Boolean) {
    val colors = prints[code % prints.size]
    drawRect(Brush.verticalGradient(colors))
    val w=size.width; val h=size.height
    val random=Random(code)
    val sun=Offset(w*(.26f+.15f*(code%4)),h*.36f)
    if(music){
        for(i in 1..25)drawCircle(Paper.copy(alpha=.28f),w*(.14f+i*.025f),
            Offset(w*.62f,h*.16f),style=androidx.compose.ui.graphics.drawscope.Stroke(w*.006f))
    }else{
        drawCircle(Color(0xFFFFF3CE),w*.188f,sun)
        repeat(34){drawCircle(Color.White.copy(alpha=.55f),w*.004f,Offset(w*random.nextFloat(),h*random.nextFloat()*.48f))}
    }
    when(code%4){
        0->repeat(23){
            val x=w*random.nextFloat()
            val top=h*(.1f+random.nextFloat()*.45f)
            val c=colors[2].copy(alpha=.35f+random.nextFloat()*.6f)
            drawLine(c,Offset(x,top),Offset(x,h),w*.012f)
            repeat(10){i->
                val y=top+i*h*.032f
                val d=w*.012f*(i+2)
                drawLine(c,Offset(x-d,y-h*.08f),Offset(x,y),w*.009f)
                drawLine(c,Offset(x+d,y-h*.1f),Offset(x,y+h*.015f),w*.007f)
            }
        }
        1->repeat(30){
            val height=h*(.16f+random.nextFloat()*.48f)
            val x=random.nextFloat()*w
            drawRect(colors[2].copy(alpha=.55f),Offset(x,h-height),Size(w*.105f,height))
            for (k in 0..8) if(random.nextBoolean()) drawRect(colors[1],Offset(x+w*.02f,h-height+k*.04f*h),Size(w*.015f,w*.02f))
        }
        2->repeat(8){j->
            val path=Path().apply {
                moveTo(0f,h*.1f*j)
                cubicTo(w*.6f,h*(.4f+j*.01f),w*.55f,h*(.05f*j),w,h*.07f*j)
            }
            drawPath(path,colors[1].copy(alpha=.55f),style=androidx.compose.ui.graphics.drawscope.Stroke(w*.012f))
        }
    }
    repeat(4){j->
        val ridge=Path().apply {
            moveTo(0f,h)
            for(i in 0..10) lineTo(i*w/10,h*(.53f+j*.065f-random.nextFloat()*.19f))
            lineTo(w,h);close()
        }
        drawPath(ridge,colors[2].copy(alpha=.42f+.18f*j))
    }
    drawRect(Brush.verticalGradient(listOf(Color.Transparent,Color.Black.copy(alpha=.45f)),startY=h*.5f))
}

@Composable internal fun Print(item:Title, showLabel:Boolean=true, cache: GridPrintCache? = null){
    val code= (item.id.removePrefix("demo:").toIntOrNull()?.minus(1) ?: item.title.hashCode()).and(Int.MAX_VALUE)
    BoxWithConstraints(Modifier.fillMaxSize()){
        val longest=remember(item.title) { item.title.split(' ').maxOf{it.length}.coerceIn(7,14) }
        val textSize=(maxWidth.value*1.07f/longest/androidx.compose.ui.platform.LocalDensity.current.fontScale).coerceIn(6f,24f)
        val music = item.type == "music"
        if (cache != null && constraints.maxWidth in 1..640 && constraints.maxHeight in 1..960) {
            cache.Background(code, music, constraints.maxWidth, constraints.maxHeight)
        } else {
            Canvas(Modifier.fillMaxSize()) { drawPrint(code, music) }
        }
        if(showLabel && maxWidth>=54.dp) Text(item.title.uppercase(),color=Color.White,fontFamily=if(code%3==0) FontFamily.Serif else FontFamily.SansSerif,
            letterSpacing=(textSize*.065f).sp,fontWeight=FontWeight.Bold,fontSize=textSize.sp,lineHeight=(textSize*1.04f).sp,
            textAlign=TextAlign.Center,maxLines=3,overflow=TextOverflow.Ellipsis,
            modifier=Modifier.align(Alignment.BottomCenter).padding(horizontal=maxWidth*.055f,vertical=maxWidth*.12f))
    }
}

internal val LocalArtwork = androidx.compose.runtime.staticCompositionLocalOf<Artwork?> { null }

private val coverShape = RoundedCornerShape(7.dp)
private val loadingCover = androidx.compose.ui.graphics.painter.ColorPainter(Surface2)
internal val coverFrame = Modifier.clip(coverShape)
    .border(.5.dp, Color.White.copy(alpha=.14f), coverShape).clearAndSetSemantics {}

@Composable fun Cover(item:Title,modifier:Modifier=Modifier) {
    val artwork = LocalArtwork.current
    val request = remember(item.poster, artwork) { artwork?.request(item.poster) }
    Box(modifier.then(coverFrame)) {
        // A loaded cover should never have to compose and measure a second illustrated cover.
        // Keep the frame while loading and reserve the full Print for absent or failed images.
        var failed by remember(request) { mutableStateOf(false) }
        if (request == null || artwork == null || failed) Print(item)
        else AsyncImage(request, null, imageLoader=artwork.loader, placeholder=loadingCover,
            clipToBounds=false, // The rounded frame clips the image once.
            modifier=Modifier.matchParentSize(), contentScale=ContentScale.Crop,
            onError={failed=true})
    }
}

@Composable internal fun Stars(value: Double?, size: Int = 14) {
    if (value == null) return
    // One layout and one accessible label per rating, even in dense four-column grids.
    val full = rememberVectorPainter(Icons.Rounded.Star)
    val half = if (value % 1.0 != 0.0) rememberVectorPainter(Icons.AutoMirrored.Rounded.StarHalf) else null
    val border = rememberVectorPainter(Icons.Rounded.StarBorder)
    val rated = remember { ColorFilter.tint(Paper) }
    val empty = remember { ColorFilter.tint(Soft) }
    Canvas(Modifier.size((5 * size).dp, size.dp).clearAndSetSemantics {
        contentDescription = "$value out of 5 stars"
    }) {
        val side = minOf(this.size.width / 5, this.size.height)
        val box = Size(side, side)
        repeat(5) { slot ->
            val star = when {
                value >= slot + 1 -> full
                value > slot && half != null -> half
                else -> border
            }
            val position = if (layoutDirection == LayoutDirection.Rtl) 4 - slot else slot
            translate(left = position * side) {
                with(star) { draw(box, colorFilter = if (value > slot) rated else empty) }
            }
        }
    }
}
