package app.tastelog.mobile

import org.junit.Assert.*
import org.junit.Test

class BrowseTest {
    private val items = listOf(
        Title("a","games","Blue dunes",1999,genres=listOf("Adventure"),rating=4.5,liked=true,
            platform="PC",status="active",aliases=listOf("Landfall"), addedAt="2026-04-11T14:12:09Z"),
        Title("b","games","Island road",2000,genres=listOf("Adventure"),rating=5.0,favorite=2,
            status="wishlist",platform="Console",addedAt="2026-04-12T14:12:09Z"),
        Title("c","books","Dawning",creator="Clem Frost",status="backlog",tags=listOf("Short read")),
        Title("d","games","Astral lake",1997,genres=listOf("Adventure"),rating=3.5,
            status="active",platform="PC",addedAt="2026-04-10T14:12:09Z")
    )

    private fun ids(options: BrowseOptions = BrowseOptions(), category: String = "", status: String = "", query: String = "") =
        filterTitles(items,category,status,query,options).map { it.id }.joinToString("")

    @Test fun combinedFiltersRespectBoundariesAndNulls() {
        val choices = BrowseOptions(genre="adventure",platform="pc",decade=1990,rating=BrowseRating.FOUR)
        assertEquals("a",ids(choices,category="games",status="active",query="FALL"))
        assertEquals("",ids(choices,category="games",status="active",query="road"))
        assertEquals("ad",ids(choices.copy(rating=BrowseRating.THREE)))
        assertEquals("b",ids(BrowseOptions(decade=2000)))
        assertEquals("c",ids(BrowseOptions(rating=BrowseRating.UNRATED)))
        assertEquals("c",ids(query=" frost "))
        assertEquals("c",ids(query="short"))
        assertEquals("ad",ids(query="pc"))
        assertEquals(4,choices.refinements)
    }

    @Test fun stableOrderingKeepsUnratedAndUnknownYearLast() {
        assertEquals("abcd",ids())
        assertEquals("badc",ids(BrowseOptions(order=BrowseOrder.ADDED)))
        assertEquals("badc",ids(BrowseOptions(order=BrowseOrder.RATING)))
        assertEquals("badc",ids(BrowseOptions(order=BrowseOrder.YEAR)))
        assertEquals("dabc",ids(BrowseOptions(order=BrowseOrder.OLDEST)))
        assertEquals("dacb",ids(BrowseOptions(order=BrowseOrder.NAME)))
    }

    @Test fun quickAndDetailedStatusesStayDistinct() {
        assertEquals("bc",ids(status="planned"))
        assertEquals("c",ids(status="backlog"))
        assertEquals("b",ids(status="wishlist"))
        assertEquals("b",ids(status="favorites"))
        assertEquals("a",ids(status="liked"))
        assertEquals("",ids(status="dropped"))
    }

    @Test fun jumpsUseFirstMatchingIndexInFilteredLargeLibrary() {
        val large = List(1600) { i ->
            val letter = 'A' + (i % 26)
            Title("demo-$i", if (i%5==0) "games" else "movies", "$letter stone $i")
        }
        val matches = filterTitles(large, "movies", "", "stone", BrowseOptions(order=BrowseOrder.NAME))
        val jumps = letterPositions(matches)
        assertEquals(1280,matches.size)
        assertEquals(26,jumps.size)
        for ((letter,position) in jumps) {
            assertEquals(position,matches.indexOfFirst { it.title.startsWith(letter) })
        }
        assertEquals("0–9",initialOf("  1. Echo"))
        assertEquals("0–9",initialOf("٣"))
        assertEquals("#",initialOf("…after midnight"))
        assertEquals("م",initialOf("مطر"))
        assertEquals("É",initialOf("étude"))
        assertTrue(letterPositions(emptyList()).isEmpty())
    }
}
