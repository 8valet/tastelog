package app.tastelog.mobile

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import java.text.NumberFormat

@Composable private fun ShelfAvatar(library: Library) {
    val artwork = LocalArtwork.current
    val image = remember(artwork, library.avatarImage) {
        val photo = library.avatarImage
        if (photo.length <= 90_000 && photo.startsWith("data:image/jpeg;base64,/9j/")) {
            artwork?.request(photo, inlineOnly = true)
        } else null
    }
    Box(Modifier.size(44.dp).clip(CircleShape).background(Surface2).clearAndSetSemantics {},
        contentAlignment = Alignment.Center) {
        val vector = when (library.avatar) {
            "moon" -> Icons.Rounded.DarkMode
            "sun" -> Icons.Rounded.LightMode
            "peaks" -> Icons.Rounded.Landscape
            else -> null
        }
        if (vector != null) Icon(vector, null, Modifier.size(25.dp))
        else {
            val initials = library.name.trim().ifEmpty { "My library" }.split(' ')
                .filter { it.isNotBlank() }.take(2).joinToString("") { it.substring(0, it.offsetByCodePoints(0, 1)) }
            Text(initials.uppercase(), fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        }
        if (image != null && artwork != null) AsyncImage(image, null, imageLoader = artwork.loader,
            modifier = Modifier.matchParentSize(), contentScale = ContentScale.Crop)
    }
}

@Composable internal fun ShelfProfile(lib: Library, count: Int, home: HomeContent, diary: () -> Unit) {
    val numbers = remember { NumberFormat.getIntegerInstance() }
    val titles = if (count == 1) "1 title" else "${numbers.format(count)} titles"
    val categories = if (lib.categories.size == 1) "1 collection" else "${lib.categories.size} collections"
    val monthly = home.monthEntries > 0
    val total = if (monthly) home.monthEntries else home.allEntries
    val entries = if (total == 1) "1 entry" else "${numbers.format(total)} entries"
    val period = if (monthly) "this month" else "in diary"
    val link = Modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(8.dp))
        .clickable(role = Role.Button, onClickLabel = "View diary", onClick = diary)
    BoxWithConstraints(Modifier.fillMaxWidth().padding(start = 18.dp, end = 12.dp, top = 10.dp, bottom = 4.dp)) {
        val stack = maxWidth < 318.dp || LocalDensity.current.fontScale > 1.2f
        Column {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ShelfAvatar(lib)
                Column(Modifier.weight(1f)) {
                    Text(lib.name.ifBlank { "My library" }, Modifier.semantics { heading() },
                        fontSize = 21.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold,
                        letterSpacing = (-.55).sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (!stack) Text("$titles · $categories", fontSize = 13.sp, lineHeight = 18.sp, color = Soft)
                }
                if (!stack && total > 0) {
                    Column(Modifier.widthIn(max = 96.dp).then(link).padding(horizontal = 6.dp),
                        horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.Center) {
                        Text(entries, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, lineHeight = 19.sp)
                        Text(period, color = Soft, fontSize = 13.sp, lineHeight = 18.sp)
                    }
                }
            }
            if (stack) {
                val countWidth = if (LocalDensity.current.fontScale > 1.5f) Modifier.fillMaxWidth() else Modifier
                FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text(titles, countWidth, fontSize = 13.sp, lineHeight = 18.sp, color = Soft)
                    Text(categories, countWidth, fontSize = 13.sp, lineHeight = 18.sp, color = Soft)
                }
                if (total > 0) Row(link, verticalAlignment = Alignment.CenterVertically) {
                    Text("$entries $period", Modifier.weight(1f, fill = false), fontSize = 14.sp,
                        lineHeight = 19.sp, fontWeight = FontWeight.SemiBold)
                    Icon(Icons.Rounded.ChevronRight, null, tint = Soft)
                }
            }
        }
    }
}
