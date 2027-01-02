package app.tastelog.mobile

import java.time.LocalDate
import java.time.format.DateTimeFormatter

internal val defaultHomeSections = listOf("continue", "planned", "completed", "diary", "updated")

internal fun homeLabel(id: String): String = when (id) {
    "continue" -> "Continue"
    "planned" -> "Up next"
    "completed" -> "Recently finished"
    "diary" -> "Recent diary"
    "updated" -> "Recently updated"
    else -> error("Unknown shelf")
}

internal fun moveHomeSection(order: List<String>, key: String, step: Int): List<String> {
    val from = order.indexOf(key)
    val to = from + step
    if (from < 0 || to !in order.indices) return order
    return order.toMutableList().apply { add(to, removeAt(from)) }
}

// Episode totals span the entire show. Only present them as a season length for
// a known single-season title. An active record can already be caught up.
internal fun Title.caughtUp(): Boolean = (type == "tv" || type == "anime") &&
    (episodes >= 100000 || (season == 1 && seasonCount == 1 && (episodeCount ?: 0) in 1..episodes))

internal fun Title.continueAction(): String = when {
    musicKind == "artist" -> "Quick edit"
    caughtUp() -> "Quick edit"
    type == "tv" || type == "anime" -> "Log S$season E${episodes + 1}"
    type == "games" -> "Log session"
    type == "books" -> "Update progress"
    type == "comics" -> "Update chapter"
    type == "music" -> "Log a listen"
    else -> "Log a watch"
}

internal data class HomeContent(
    val fan: List<Title>,
    val shelves: Map<String, List<Title>>,
    val diary: List<Pair<Entry, Title>>,
    val monthEntries: Int,
    val allEntries: Int,
    val lastSessions: Map<String, Entry>,
)

private val finishedKinds = setOf("completion", "watch", "listen", "season")

internal fun Title.continueProgress(lastSession: Entry?): String {
    if ((type == "tv" || type == "anime") && season == 1 && seasonCount == 1 && (episodeCount ?: 0) > 0) {
        if (caughtUp()) return "Caught up"
        return "$episodes of $episodeCount episodes"
    }
    if (type != "games" || hours != null) return progressText(this)
    val duration = lastSession?.minutes?.let { "$it min" }
    val day = lastSession?.date?.takeIf { it.isNotBlank() }?.let {
        runCatching { LocalDate.parse(it).format(DateTimeFormatter.ofPattern("d MMM")) }.getOrNull()
    }
    return when {
        duration != null && day != null -> "$day · $duration"
        duration != null -> "Last session · $duration"
        day != null -> "Last played · $day"
        platform.isNotBlank() -> platform
        else -> "No session time"
    }
}

// The snapshot already puts the most recently edited records and newest diary dates first.
internal fun homeContent(lib: Library, titles: List<Title>, today: LocalDate): HomeContent {
    val visible = titles.filter { it.type in lib.categories && !it.historical }
    val index = visible.associateBy { it.id }
    val favorites = visible.filter { it.favorite != null }.sortedBy { it.favorite }
    val fan = (lib.defining.mapNotNull(index::get) + favorites + visible.filter { it.liked } +
        visible.filter { it.status != "active" } + visible).distinctBy { it.id }.take(5)

    // Give one title per active collection the leading slots, retaining the newest one first.
    val seen = mutableSetOf<String>()
    val (first, more) = visible.filter { it.status == "active" }.partition { seen.add(it.type) }
    val active = first + more
    val planned = visible.filter { it.status == "backlog" || it.status == "wishlist" }
    val historical = lib.historyOnly.filter { it.type in lib.categories }.associateBy { it.id }

    val start = today.withDayOfMonth(1).toString()
    val end = today.toString()
    val diary = mutableListOf<Pair<Entry, Title>>()
    var monthEntries = 0
    var allEntries = 0
    val dateFinished = mutableMapOf<String, String>()
    val lastSessions = mutableMapOf<String, Entry>()
    for (entry in lib.entries) {
        val title = index[entry.workId] ?: historical[entry.workId] ?: continue
        if (diary.size < 3) diary += entry to title
        allEntries++
        if (entry.date in start..end) monthEntries++
        if (entry.kind == "session" && title.status == "active" && entry.date <= end) {
            lastSessions.putIfAbsent(title.id, entry)
        }
        if (entry.date.isNotBlank() && entry.kind in finishedKinds) {
            dateFinished.putIfAbsent(title.id, entry.date)
        }
    }

    // Prefer a dated finish. A manual status change may have no matching diary entry.
    val finished = visible.filter { it.status == "completed" }
        .sortedByDescending { dateFinished[it.id] ?: it.updatedAt.take(10) }
    return HomeContent(
        fan,
        mapOf("continue" to active, "planned" to planned, "completed" to finished, "updated" to visible),
        diary, monthEntries, allEntries, lastSessions,
    )
}
