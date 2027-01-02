package app.tastelog.mobile

import org.junit.Assert.*
import org.junit.Test

class BrowseIndexTest {
    private val items = List(1293) { i ->
        Title("fiction:$i", if (i % 3 == 0) "games" else "movies",
            if (i % 7 == 0) "  North Wind" else "Delta $i",
            year = if (i % 6 == 0) null else 2000 + i % 28,
            rating = if (i % 5 == 0) null else (i % 6).toDouble(),
            status = if (i % 2 == 0) "active" else "backlog")
    }

    @Test fun unfilteredGridAndCountAvoidWalkingTheLibrary() {
        var reads = 0
        val source = object : AbstractList<Title>() {
            override val size get() = items.size
            override fun get(index: Int): Title {
                reads++
                return items[index]
            }
        }
        val index = BrowseIndex(source)
        assertSame(source, index.matches("", "", "  ", BrowseOptions()))
        assertEquals(1293, countTitles(index.scope(""), "", "", BrowseOptions()))
        assertEquals(0, reads)
        val games = index.scope("games")
        assertEquals(431, games.size)
        assertSame(games, index.matches("games", "", "", BrowseOptions()))
        assertEquals(items.size, reads)
    }

    @Test fun searchesAndLetterJumpsReuseOrderingAndMatchPreview() {
        val index = BrowseIndex(items)
        for (order in BrowseOrder.entries) {
            val filter = BrowseOptions(order)
            val full = index.matches("movies", "", "", filter)
            val selected = index.matches("movies", "active", "wind", filter)
            assertEquals(full.filter { it.status == "active" && it.title.contains("Wind") }, selected)
            assertEquals(selected.size, countTitles(index.scope("movies"), "active", "wind", filter))
            assertSame(full, index.matches("movies", "", "", filter))
            if (order == BrowseOrder.NAME) {
                val position = letterPositions(full).getValue("N")
                val north = full.drop(position)
                assertEquals(items.filter { it.type == "movies" && it.title.contains("Wind") }, north)
            }
        }
    }

    @Test fun changedOrHiddenRecordsNeverSurviveANewSnapshot() {
        val alphabetical = BrowseOptions(order=BrowseOrder.NAME)
        val previous = BrowseIndex(items)
        val before = previous.matches("", "", "", alphabetical)
        val incoming = items.filter { it.type == "games" }.map { it.copy(title="New " + it.id) }
        val after = BrowseIndex(incoming)
        assertTrue(after.matches("movies", "", "", alphabetical).isEmpty())
        assertEquals(incoming.size, after.matches("", "", "new", alphabetical).size)
        assertTrue(after.matches("", "", "north", alphabetical).isEmpty())
        assertSame(before, previous.matches("", "", "", alphabetical))
    }
}
