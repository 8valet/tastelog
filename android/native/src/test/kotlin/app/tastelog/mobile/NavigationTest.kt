package app.tastelog.mobile

import org.junit.Assert.*
import org.junit.Test

class NavigationTest {
    @Test fun unrelatedEditsKeepDraftButSameRecordEditsBlockIt() {
        val before = parseLibrary(Demo().snapshot())
        val title = before.titles.first()
        val draft = Editor.Edit(title)
        assertTrue(draft.unchanged(before.copy(revision = 90)))
        assertFalse(draft.unchanged(before.copy(titles = listOf(title.copy(notes = "change from PC")))))
        assertFalse(draft.unchanged(before.copy(titles = emptyList())))
        assertFalse(draft.unchanged(before.copy(categories = emptyList())))
        val list = before.lists.first()
        assertFalse(Editor.EditList(list).unchanged(before.copy(lists = listOf(list.copy(name = "Changed")))))
    }

    @Test fun removingRecordRetainsHistoryWithoutRemovedNotesOrRatings() {
        val snapshot = Demo().snapshot()
        val first = snapshot.getJSONObject("state").getJSONArray("records").getJSONObject(0)
        val id = first.getString("workId")
        first.put("deletedAt","2026-01-02T01:00:00Z").put("notes","Secret")
        val parsed = parseLibrary(snapshot)
        assertTrue(parsed.titles.none { it.id == id })
        assertTrue(parsed.entries.any { it.workId == id })
        val old = parsed.historyOnly.single { it.id == id }
        assertTrue(old.historical)
        assertTrue(old.notes.isEmpty())
        assertNull(old.rating)
    }

    @Test fun queriesRespectTypeStatusAndSorting() {
        val t = parseLibrary(Demo().snapshot()).titles
        val active = filterTitles(t, "", "active", " ", true)
        assertEquals(4,active.size)
        val books = filterTitles(t,"books","active","GREEN",false)
        assertEquals(listOf("The Green Gate"),books.map { it.title })
        assertTrue(filterTitles(t,"movies","active","GREEN",false).isEmpty())
        assertEquals(t.sortedBy { it.title.lowercase() },filterTitles(t,"","","",false))
    }
}
