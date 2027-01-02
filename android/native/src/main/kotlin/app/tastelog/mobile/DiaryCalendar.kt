@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package app.tastelog.mobile

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.ArrowDropDown
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.time.temporal.WeekFields
import java.util.Locale

private fun entryCount(count: Int) = if (count == 1) "1 entry" else "$count entries"

@Composable
internal fun DiaryCalendar(
    months: List<DiaryMonth>, initial: String, period: String?, index: Map<String, Title>,
    searching: Boolean, dismiss: () -> Unit, choose: (String) -> Unit
) {
    var selectedMonth by rememberSaveable(initial) { mutableStateOf(initial) }
    val position = months.indexOfFirst { it.month.toString() == selectedMonth }
        .let { if (it < 0) months.lastIndex else it }
    val current = months[position]
    var menu by remember { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = dismiss, containerColor = Sheet,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), dragHandle = null) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = 20.dp)) {
            Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(if (searching) "Matching entries" else "Monthly insights",
                    Modifier.weight(1f).semantics { heading() }, color = Soft, fontSize = 14.sp)
                ActionIcon(Icons.Rounded.Close, "Close calendar", click = dismiss)
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                ActionIcon(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, "Previous active month", position > 0) {
                    selectedMonth = months[position - 1].month.toString()
                }
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    TextButton(onClick = { menu = true }, enabled = months.size > 1,
                        colors = ButtonDefaults.textButtonColors(disabledContentColor = Paper)) {
                        Text(current.label, Modifier.weight(1f, fill = false).semantics { liveRegion = LiveRegionMode.Polite },
                            fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                        if (months.size > 1) Icon(Icons.Rounded.ArrowDropDown, "Choose month")
                    }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        months.asReversed().forEach { month ->
                            DropdownMenuItem(text = { Text(month.label) }, onClick = {
                                selectedMonth = month.month.toString()
                                menu = false
                            })
                        }
                    }
                }
                ActionIcon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, "Next active month", position < months.lastIndex) {
                    selectedMonth = months[position + 1].month.toString()
                }
            }
            val titles = if (current.titles == 1) "1 title" else "${current.titles} titles"
            val days = if (current.days.size == 1) "1 active day" else "${current.days.size} active days"
            Text("${entryCount(current.entries)} · $titles · $days",
                Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                fontSize = 14.sp, textAlign = TextAlign.Center, color = Soft)
            DiaryDays(current, period, choose)
            Column(Modifier.padding(horizontal = 18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                FilledTonalButton(onClick = { choose(current.month.toString()) },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Show month") }
                HorizontalDivider(color = Line)
                Text("Entries by category", fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.semantics { heading() })
                current.categories.entries.sortedByDescending { it.value }.forEach { (type, count) ->
                    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
                        verticalAlignment = Alignment.CenterVertically) {
                        Text(categoryName(type), Modifier.weight(1f), fontSize = 14.sp)
                        Box(Modifier.weight(1f).height(5.dp).clip(CircleShape).background(Line)) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth(count.toFloat() / current.entries)
                                .clip(CircleShape).background(Paper))
                        }
                        Text(count.toString(), Modifier.padding(start = 12.dp), fontSize = 14.sp)
                    }
                }
                current.averageRating?.let { rating ->
                    Text("%.1f / 5".format(rating) + " average across " + entryCount(current.rated),
                        color = Soft, fontSize = 14.sp)
                }
                if (current.playMinutes > 0) Text("${current.playMinutes} minutes in play sessions", color = Soft)
                if (!searching && current.milestones.isNotEmpty()) {
                    HorizontalDivider(color = Line)
                    Text("Diary milestones", fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                    current.milestones.asReversed().forEach { milestone ->
                        val title = index.getValue(milestone.workId)
                        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp))
                            .clickable(role = Role.Button, onClickLabel = "Show day") { choose(milestone.day.toString()) }
                            .padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Cover(title, Modifier.width(48.dp).aspectRatio(if (title.type == "music") 1f else 2f / 3f))
                            Column(Modifier.weight(1f)) {
                                val label = if (milestone.total == 1) "First dated entry" else "${milestone.total} dated entries"
                                Text(label + " · " + milestone.day.format(DateTimeFormatter.ofPattern("MMM d")),
                                    color = Soft, fontSize = 13.sp)
                                Text(title.title, fontWeight = FontWeight.Medium)
                            }
                            Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = Soft)
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun DiaryDays(current: DiaryMonth, period: String?, choose: (String) -> Unit) {
    val format = DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        // Seven separate 48 dp targets plus the two grid margins must fit.
        // With enlarged text, prefer whole date labels to wrapping day numbers.
        if (maxWidth < 348.dp || LocalDensity.current.fontScale > 1.3f) {
            Column(Modifier.padding(horizontal = 18.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)) {
                for ((day, count) in current.days.toSortedMap()) {
                    val date = current.month.atDay(day)
                    val label = date.format(format)
                    val chosen = date.toString() == period
                    Column(Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .clip(RoundedCornerShape(12.dp)).background(if (chosen) Paper else Line)
                        .semantics {
                            contentDescription = label + ", " + entryCount(count)
                            selected = chosen
                        }.clickable(role = Role.Button, onClickLabel = "Show day") { choose(date.toString()) }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalArrangement = Arrangement.Center) {
                        Text(label, Modifier.clearAndSetSemantics {}, color = if (chosen) Ink else Paper,
                            fontWeight = FontWeight.Medium)
                        Text(entryCount(count), Modifier.clearAndSetSemantics {}, fontSize = 13.sp,
                            color = if (chosen) Ink else Soft)
                    }
                }
            }
        } else ActivityGrid(current, period, format, choose)
    }
}

@Composable
private fun ActivityGrid(current: DiaryMonth, period: String?, format: DateTimeFormatter, choose: (String) -> Unit) {
    val locale = Locale.getDefault()
    val start = WeekFields.of(locale).firstDayOfWeek
    val blanks = (current.month.atDay(1).dayOfWeek.value - start.value + 7) % 7
    Column(Modifier.padding(horizontal = 6.dp, vertical = 8.dp)) {
        Row(Modifier.fillMaxWidth().clearAndSetSemantics {}) {
            repeat(7) {
                Text(start.plus(it.toLong()).getDisplayName(TextStyle.NARROW, locale),
                    Modifier.weight(1f), textAlign = TextAlign.Center, fontSize = 13.sp, color = Soft)
            }
        }
        repeat((blanks + current.month.lengthOfMonth() + 6) / 7) { week ->
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                repeat(7) cell@{ weekday ->
                    val day = week * 7 + weekday + 1 - blanks
                    if (!current.month.isValidDay(day)) {
                        Spacer(Modifier.weight(1f))
                        return@cell
                    }
                    val count = current.days[day] ?: 0
                    val date = current.month.atDay(day)
                    val chosen = date.toString() == period
                    val action = if (count > 0) Modifier.semantics {
                        contentDescription = date.format(format) + ", " + entryCount(count)
                        selected = chosen
                    }.clickable(role = Role.Button, onClickLabel = "Show day") { choose(date.toString()) }
                    else Modifier.clearAndSetSemantics {}
                    Box(Modifier.weight(1f).heightIn(min = 48.dp).clip(RoundedCornerShape(12.dp)).then(action),
                        contentAlignment = Alignment.Center) {
                        val fill = when {
                            chosen -> Paper
                            count > 0 -> Line
                            else -> Color.Transparent
                        }
                        Column(Modifier.padding(2.dp).fillMaxWidth().heightIn(min = 42.dp)
                            .background(fill, RoundedCornerShape(12.dp)).clearAndSetSemantics {},
                            verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                            val color = if (chosen) Ink else if (count > 0) Paper else Soft
                            Text(day.toString(), color = color, fontSize = 15.sp, fontWeight = FontWeight.Medium)
                            if (count > 0) Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                repeat(minOf(3, count)) { Box(Modifier.size(4.dp).background(color, CircleShape)) }
                            }
                        }
                    }
                }
            }
        }
    }
}
