package app.tastelog.mobile

import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException

internal fun visibleDiary(lib: Library, index: Map<String, Title>) = lib.entries.filter {
    index[it.workId]?.let { title -> title.type in lib.categories } == true
}

internal fun Entry.diaryDate(): LocalDate? = if (date.isEmpty()) null else try {
    LocalDate.parse(date)
} catch (_: DateTimeParseException) {
    null
}

internal data class DiaryMilestone(val total: Int, val day: LocalDate, val workId: String)

internal data class DiaryMonth(
    val month: YearMonth,
    val days: Map<Int, Int>,
    val titles: Int,
    val categories: Map<String, Int>,
    val averageRating: Double?,
    val rated: Int,
    val playMinutes: Long,
    val milestones: List<DiaryMilestone>,
) {
    val entries = days.values.sum()
    val label: String get() = month.format(DateTimeFormatter.ofPattern("MMMM yyyy"))
}

/** Use the logged local day, never the device time of a sync or the collection's current score. */
internal fun diaryMonths(entries: List<Entry>, index: Map<String, Title>): List<DiaryMonth> {
    val dated = entries.mapNotNull { entry ->
        entry.diaryDate()?.let { it to entry }
    }.sortedWith(compareBy({ it.first }, { it.second.createdAt }, { it.second.id }))
    var total = 0
    return dated.groupBy { YearMonth.from(it.first) }.map { (month, rows) ->
        val milestones = rows.mapNotNull { (day, entry) ->
            total++
            if (total == 1 || total == 10 || total == 25 || total == 50 || total % 100 == 0)
                DiaryMilestone(total, day, entry.workId)
            else null
        }
        val ratings = rows.mapNotNull { it.second.rating }
        DiaryMonth(
            month = month,
            days = rows.groupingBy { it.first.dayOfMonth }.eachCount(),
            titles = rows.mapTo(hashSetOf()) { it.second.workId }.size,
            categories = rows.groupingBy { index.getValue(it.second.workId).type }.eachCount(),
            averageRating = ratings.takeIf { it.isNotEmpty() }?.average(),
            rated = ratings.size,
            playMinutes = rows.sumOf { (_, entry) -> if (entry.kind == "session") entry.minutes?.toLong() ?: 0L else 0L },
            milestones = milestones,
        )
    }
}
