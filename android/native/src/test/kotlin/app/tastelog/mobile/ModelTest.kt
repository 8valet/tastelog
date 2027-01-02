package app.tastelog.mobile

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ModelTest {
    private fun Demo.library() = parseLibrary(snapshot())

    @Test fun sampleIsPrivateDetachedAndSorted() {
        val demo = Demo()
        val snapshot = demo.snapshot()
        val library = parseLibrary(snapshot)
        assertEquals("Night Shelf", library.name)
        assertEquals(mediaTypes.toSet(), library.titles.map { it.type }.toSet())
        assertEquals(5, library.defining.size)
        assertEquals(4, library.titles.count { it.status == "active" })
        assertTrue(library.titles.all { it.visibility == "private" && it.poster.isEmpty() })
        assertTrue(library.entries.all { it.visibility == "private" })
        assertTrue(library.lists.all { it.visibility == "private" })
        assertTrue(library.entries.zipWithNext().all { (first, second) -> first.date >= second.date })
        snapshot.getJSONObject("state").getJSONArray("works").getJSONObject(0).put("title", "Not saved")
        assertEquals("Winter Orchard", demo.library().titles.first().title)
        assertThrows(IllegalArgumentException::class.java) { parseLibrary(snapshot.put("owner", false)) }
    }

    @Test fun emptySelectionsAndRemovedItemsStayHidden() {
        val snapshot = Demo().snapshot()
        val state = snapshot.getJSONObject("state")
        val preferences = state.getJSONObject("preferences")
        preferences.put("visibleTypes", JSONArray())
        val removed = "2026-01-01T00:00:00Z"
        for (key in listOf("records", "events", "lists")) {
            state.getJSONArray(key).getJSONObject(0).put("deletedAt", removed)
        }
        val library = parseLibrary(snapshot)
        assertTrue(library.categories.isEmpty())
        assertTrue(library.defining.isEmpty())
        assertFalse(library.titles.any { it.id == "demo:1" })
        assertFalse(library.entries.any { it.workId == "demo:1" })
        assertFalse(library.lists.any { it.id == "list:night" })
        state.remove("preferences")
        assertEquals(mediaTypes, parseLibrary(snapshot).categories)
    }

    @Test fun manualAddAndEditAreNarrowCommandsForEveryCategory() {
        val demo = Demo()
        val initial = demo.library()
        for (type in mediaTypes) {
            val add = addCommand(type, "  Sample  ", null, "Studio", "backlog")
            val raw = add.getJSONObject("work")
            assertTrue(raw.has("year") && raw.isNull("year"))
            assertEquals("private", add.getJSONObject("patch").getString("visibility"))
            demo.save(add)
            val item = demo.library().titles.single { it.id == raw.getString("id") }
            if (type == "music" || type == "books") assertEquals("Studio", item.creator)
            assertEquals("Sample", item.title)
            val edit = editCommand(item, "active", 3.5, true, "Private note", 2, 5, 1.75, 11)
            val patch = edit.getJSONObject("patch")
            assertFalse(patch.has("visibility") || patch.has("favorite") || patch.has("reading"))
            assertEquals(type == "games", patch.has("hours"))
            assertEquals(type in setOf("anime","tv"), patch.has("episodes"))
            assertEquals(type in setOf("books","comics"), patch.has("chapter"))
            demo.save(edit)
            val changed = demo.library().titles.single { it.id == item.id }
            assertTrue(changed.liked)
            assertEquals("private", changed.visibility)
            assertEquals("Private note", changed.notes)
            assertEquals(3.5, changed.rating)
            assertEquals("active", changed.status)
            val clear = editCommand(changed, "completed", null, false, "", 1, 0, null, null)
            assertTrue(clear.getJSONObject("patch").has("rating"))
            demo.save(clear)
            assertNull(demo.library().titles.single { it.id == item.id }.rating)
        }
        assertEquals(initial.entries, demo.library().entries)
        assertEquals(initial.revision + 3 * mediaTypes.size, demo.library().revision)
    }

    @Test fun ignoredFieldsAndPrivateArtworkNeverLeakIntoLogMetadata() {
        val snapshot = Demo().snapshot()
        val state = snapshot.getJSONObject("state")
        val work = state.getJSONArray("works").getJSONObject(0)
        work.put("poster", "https://example.invalid/catalog.jpg").put("provider", "tmdb")
            .put("providerId", "10").put("aliases", JSONArray().put("A winter story"))
        val privateCover = "data:image/jpeg;base64,/9j/" + "A".repeat(48)
        state.getJSONObject("preferences").put("artwork",
            JSONArray().put(jsonObject("workId" to "demo:1", "cover" to privateCover)))
        val item = parseLibrary(snapshot).titles.first()
        assertEquals(privateCover, item.poster)
        val command = logCommand(item, "2026-01-02", 3.0, "Review")
        val metadata = command.getJSONObject("work")
        assertEquals("10", metadata.getString("providerId"))
        assertEquals("https://example.invalid/catalog.jpg", metadata.getString("poster"))
        assertEquals("A winter story", metadata.getJSONArray("aliases").getString(0))
        assertFalse(command.toString().contains(privateCover))
        assertEquals("private", command.getJSONObject("event").getString("visibility"))
    }

    @Test fun diaryIsIndependentOfCollectionUntilOptedIn() {
        val demo = Demo()
        val old = demo.library()
        val series = old.titles.first { it.type == "tv" }
        val next = series.episodes + 1
        val diaryOnly = logCommand(series, "2026-01-01", 1.0, "Review", episode = next)
        demo.save(diaryOnly)
        assertEquals(old.titles, demo.library().titles)
        assertEquals("episodes", demo.library().entries.single { it.review == "Review" }.kind)
        demo.save(logCommand(series, "2026-01-02", 5.0, "", episode = next, diaryOnly = false))
        val after = demo.library().titles.single { it.id == series.id }
        assertEquals(next, after.episodes)
        assertEquals(series.rating, after.rating)
        val game = old.titles.first { it.type == "games" }
        demo.save(logCommand(game, "2026-01-02", null, "Lunch break", minutes = 45))
        val session = demo.library().entries.single { it.review == "Lunch break" }
        assertEquals("session", session.kind)
        assertEquals(45, session.minutes)
        assertThrows(IllegalArgumentException::class.java) { demo.save(diaryOnly) }
    }

    @Test fun readingPreservesQuotesAndValidatesPositions() {
        val demo = Demo()
        val item = demo.library().titles.first { it.type == "books" && it.status == "active" }
        val update = readingCommand(item, 149.0)
        assertEquals("reading-progress", update.getString("op"))
        assertFalse(update.has("reading") || update.has("quotes"))
        demo.save(update)
        assertEquals(149.0, demo.library().titles.single { it.id == item.id }.position)
        assertThrows(IllegalArgumentException::class.java) { readingCommand(item, null) }
        demo.save(readingCommand(item, 0.0))
        assertEquals(0.0, demo.library().titles.single { it.id == item.id }.position)
        assertThrows(IllegalArgumentException::class.java) { readingCommand(item, 321.0) }
        assertThrows(IllegalArgumentException::class.java) { readingCommand(item, 10.5) }
        val ebook = item.copy(readingUnit = "percent", total = 100)
        assertEquals("percent", readingCommand(ebook, 10.5).getJSONObject("position").getString("unit"))
        assertThrows(IllegalArgumentException::class.java) { readingCommand(ebook, 100.5) }
    }

    @Test fun listPreservesOrderingRankAndOnlyCurrentCaptions() {
        val demo = Demo()
        val shelf = demo.library().lists.first().copy(
            ranked = true, workIds = listOf("demo:3","demo:2"), captions = mapOf("demo:2" to "Second", "demo:1" to "Removed"),
        )
        demo.save(listCommand(shelf))
        val saved = demo.library().lists.first { it.id == shelf.id }
        assertEquals(shelf.workIds, saved.workIds)
        assertEquals(true, saved.ranked)
        assertEquals(mapOf("demo:2" to "Second"), saved.captions)
        assertThrows(IllegalArgumentException::class.java) {
            listCommand(shelf.copy(workIds = listOf("demo:2","demo:2")))
        }
    }

    @Test fun invalidValuesStayLocal() {
        val first = Demo().library().titles.first()
        assertThrows(IllegalArgumentException::class.java) { addCommand("music", "First", null, "  ", "active") }
        assertThrows(IllegalArgumentException::class.java) { addCommand("books", " ", 2000, "", "active") }
        assertThrows(IllegalArgumentException::class.java) { logCommand(first, "2026-02-30", null, "") }
        assertThrows(IllegalArgumentException::class.java) { logCommand(first, "2026-02-28", 1.4, "") }
        assertThrows(IllegalArgumentException::class.java) { logCommand(first, "2026-02-28", null, "", episode = 4) }
        assertThrows(IllegalArgumentException::class.java) { logCommand(first.copy(musicKind = "artist"), "2026-02-28", null, "") }
    }
}
