package app.tastelog.mobile

import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class HomeModelTest {
    private val today = LocalDate.of(2026, 4, 12)
    private val lib = parseLibrary(Demo().snapshot())

    @Test fun showsAPersonalFanAndKeepsHiddenCollectionsOut() {
        val home = homeContent(lib, lib.titles, today)
        assertEquals(lib.defining, home.fan.map { it.id })
        assertEquals(4, home.shelves.getValue("continue").size)
        assertEquals(3, home.diary.size)
        assertEquals("moon", lib.avatar)

        val hidden = homeContent(lib.copy(categories = emptyList()), lib.titles, today)
        assertTrue(hidden.fan.isEmpty())
        assertTrue(hidden.shelves.values.all { it.isEmpty() })
        assertTrue(hidden.diary.isEmpty())
        assertEquals(0, hidden.allEntries)
    }

    @Test fun aBusyCollectionCannotFillTheFrontOfContinue() {
        val games = (1..1400).map { Title("game:$it", "games", "Island $it", status = "active") }
        val show = Title("show:1", "tv", "Wide Lands", status = "active", season = 2, episodes = 6)
        val book = Title("book:1", "books", "Sea of Lights", status = "active")
        val sorted = games + show + book
        val shelf = homeContent(lib.copy(titles = sorted), sorted, today).shelves.getValue("continue")
        assertEquals(listOf(games.first(), show, book), shelf.take(3))
        assertEquals(sorted.size, shelf.distinctBy { it.id }.size)
        assertEquals(games, shelf.filter { it.type == "games" })
        assertEquals("Log S2 E7", show.continueAction())
        val singleSeason = show.copy(season = 1, episodeCount = 8, seasonCount = 1)
        assertEquals("6 of 8 episodes", singleSeason.continueProgress(null))
        assertEquals("Quick edit", singleSeason.copy(episodes = 8).continueAction())
        assertEquals("Log S1 E9", singleSeason.copy(episodes = 8, seasonCount = 3).continueAction())
        assertEquals("Log session", games.first().continueAction())
        assertEquals("Update progress", book.continueAction())
        val session = Entry("session", games.first().id, "2026-04-04", "session", null, "", "private", minutes = 37)
        val recent = homeContent(lib.copy(entries = listOf(session)), sorted, today)
        assertTrue(games.first().continueProgress(recent.lastSessions[games.first().id]).endsWith("37 min"))
        assertEquals("PC", games.last().copy(platform = "PC").continueProgress(null))
    }

    @Test fun monthlyCountsExcludeFutureUndatedAndHiddenActivity() {
        val film = lib.titles.first { it.type == "movies" }
        val removed = film.copy(id = "archived", historical = true)
        val other = lib.titles.first { it.type == "games" }
        fun seen(id: String, title: Title, day: String) = Entry(id, title.id, day, "watch", null, "", "private")
        val entries = listOf(
            seen("1", film, "2026-04-13"),
            seen("2", other, "2026-04-12"),
            seen("3", film, "2026-04-12"),
            seen("4", removed, "2026-04-01"),
            seen("5", film, "2026-03-31"),
            seen("6", film, "")
        )
        val home = homeContent(lib.copy(entries = entries, historyOnly = listOf(removed),
            categories = listOf("movies")), lib.titles, today)
        assertEquals(2, home.monthEntries)
        assertEquals(5, home.allEntries)
        assertEquals(listOf("1", "3", "4"), home.diary.map { it.first.id })
        assertTrue(home.diary.last().second.historical)
        assertTrue(home.shelves.values.flatten().none { it.historical })
    }

    @Test fun finishedTitlesFollowDatesEvenAfterEditingOldNotes() {
        val newest = Title("new", "games", "Tower", status = "completed", updatedAt = "2026-04-11")
        val edited = Title("old", "movies", "Bridge", status = "completed", updatedAt = "2026-04-12")
        val entries = listOf(Entry("e", edited.id, "2024-01-04", "watch", 5.0, "", "private"))
        val home = homeContent(lib.copy(entries = entries), listOf(edited, newest), today)
        assertEquals(listOf(newest, edited), home.shelves.getValue("completed"))
    }

    @Test fun rearrangingVisibleSectionsRetainsTheHiddenSelection() {
        val order = defaultHomeSections - "continue"
        val changed = moveHomeSection(order, "diary", -1)
        assertEquals(listOf("planned", "diary", "completed", "updated"), changed)
        assertEquals(order, moveHomeSection(changed, "diary", 1))
        assertEquals(order, moveHomeSection(order, "continue", 1))
        assertEquals(order, moveHomeSection(order, "planned", -1))
        assertEquals(order, moveHomeSection(order, "updated", 1))
    }
}
