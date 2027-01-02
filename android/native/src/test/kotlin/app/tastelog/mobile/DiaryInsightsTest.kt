package app.tastelog.mobile

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class DiaryInsightsTest {
    private val film = Title("a", "movies", "Winter avenue", rating = 2.0)
    private val game = Title("b", "games", "Paper ship", historical = true)
    private val hidden = Title("c", "books", "Found")
    private val index = listOf(film, game, hidden).associateBy { it.id }
    private fun event(id: String, date: String, work: String = film.id, score: Double? = null) =
        Entry(id, work, date, "watch", score, "", "private")

    @Test fun totalsFollowVisibleCategoriesAndUseOnlyDatedEntryRatings() {
        val rows = listOf(
            event("hidden", "2024-01-02", hidden.id, 1.0),
            event("missing", "2024-02-28", "absent"),
            event("blank", ""), event("bad", "2024-02-30"),
            event("first", "2024-02-28", score = 5.0),
            event("repeat", "2024-02-29", score = 4.0),
            event("played", "2024-02-29", game.id).copy(kind = "session", minutes = 45)
        )
        val library = Library(1L, listOf(film, hidden), rows, emptyList(), listOf("movies", "games"),
            emptyList(), "Example", historyOnly = listOf(game))
        val visible = visibleDiary(library, index)
        assertEquals(5, visible.size)
        val stats = diaryMonths(visible, index).single()
        assertEquals(YearMonth.of(2024, 2), stats.month)
        assertEquals(mapOf(28 to 1, 29 to 2), stats.days)
        assertEquals(3, stats.entries)
        assertEquals(2, stats.titles)
        assertEquals(4.5, stats.averageRating!!, 0.00001)
        assertEquals(2, stats.rated)
        assertEquals(45L, stats.playMinutes)
        assertEquals(mapOf("movies" to 2, "games" to 1), stats.categories)
        assertEquals(listOf(DiaryMilestone(1, LocalDate.of(2024, 2, 28), film.id)), stats.milestones)
        assertTrue(visibleDiary(library.copy(categories = emptyList()), index).isEmpty())
    }

    @Test fun milestonesCarryAcrossMonthsAndYearsWithoutInventingActivity() {
        val rows = (1..9).map { event("prior-$it", "2023-11-0$it") } +
            event("next", "2024-01-03", game.id)
        val months = diaryMonths(rows.reversed(), index)
        assertEquals(listOf(YearMonth.of(2023, 11), YearMonth.of(2024, 1)), months.map { it.month })
        assertNull(months.first().averageRating)
        assertEquals(listOf(DiaryMilestone(10, LocalDate.of(2024, 1, 3), game.id)), months.last().milestones)
        assertTrue(diaryMonths(emptyList(), index).isEmpty())
    }

    @Test fun dragInsertsAtTargetRankAndPreservesHiddenAndUnavailableSlots() {
        val ids = listOf("a", "hidden", "b", "missing", "c")
        val visible = setOf("a", "b", "c")
        val moved = reorderTitles(ids, visible, "a", "c")
        assertEquals(listOf("b", "hidden", "c", "missing", "a"), moved)
        assertEquals(ids, reorderTitles(moved, visible, "a", "b"))
        assertEquals(ids, reorderTitles(ids, visible, "a", "hidden"))
        assertEquals(ids, reorderTitles(ids, visible, "missing", "a"))
        assertEquals(ids, reorderTitles(ids, visible, "b", "b"))
    }
}
