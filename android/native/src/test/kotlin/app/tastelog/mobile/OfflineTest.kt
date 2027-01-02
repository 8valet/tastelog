package app.tastelog.mobile

import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class OfflineTest {
    private val clean = OfflineCopy(Demo().snapshot())
    private val library = clean.project()
    private val movie = library.titles.first { it.type == "movies" }
    private val event = logCommand(movie, "2026-05-01", 4.5, "Private review", id="event:offline")
    private val queued = clean.enqueue("first", event, library)
    private fun remote(increment: Long = 1) = JSONObject(clean.base.toString()).put("revision", clean.revision + increment)
    private fun conflict(action: () -> Unit) {
        val failure = assertThrows(ApiError::class.java, action)
        assertEquals(409, failure.status)
    }

    @Test fun allPrivateEditorsSurviveSerializationAndNeverMutateTheBase() {
        val book = library.titles.first { it.type=="books" }
        val shelf = library.lists.first()
        val commands = listOf(
            addCommand("movies", "One Blue Bird", 2002, "", "backlog", "manual:new"),
            editCommand(movie, "paused", 3.0, true, "Phone", 1,0,null,null),
            readingCommand(book, 1.0),
            listCommand(shelf.copy(workIds=shelf.workIds.reversed()))
        )
        val before = clean.base.toString()
        val all = commands.foldIndexed(queued) { i, state, command ->
            state.enqueue("request$i", command, state.project())
        }
        val restored = OfflineCopy.restore(JSONObject(all.document().toString()))
        assertEquals(5, restored.pending.size)
        val local = restored.project()
        assertEquals(1, local.entries.count { it.id=="event:offline" })
        assertEquals("Phone", local.titles.first { it.id==movie.id }.notes)
        assertEquals("private", local.titles.first { it.id=="manual:new" }.visibility)
        assertEquals(1.0, local.titles.first { it.id==book.id }.position)
        assertEquals(shelf.workIds.reversed(), local.lists.first { it.id==shelf.id }.workIds)
        assertEquals(before, clean.base.toString())
    }

    @Test fun cannotPublishOrQueuePublicRecordChanges() {
        val published = movie.copy(visibility="public")
        val visible = library.copy(titles=listOf(published))
        assertFalse(canDefer(logCommand(published,"2026-05-02",null,"",diaryOnly=false), visible))
        assertTrue(canDefer(logCommand(published,"2026-05-02",null,"",diaryOnly=true), visible))
        assertFalse(canDefer(favoriteCommand(visible,published),visible))
        assertFalse(canDefer(listCommand(library.lists.first().copy(visibility="public")), library))
        assertFalse(canDefer(jsonObject("op" to "unknown"),library))
        assertThrows(IllegalArgumentException::class.java) { OfflineCopy(remote().put("owner",false)) }
    }

    @Test fun unrelatedEditsNeedConsentAndMatchingTargets() {
        val fresh = remote()
        conflict { queued.reconcile(fresh) }
        val rebased = queued.reconcile(fresh,true)
        assertEquals("first",rebased.pending.single().id)
        assertEquals(clean.revision+1, rebased.revision)
        fresh.getJSONObject("state").getJSONArray("records").objects()
            .first { it.getString("workId")==movie.id }.put("notes","PC")
        conflict { queued.reconcile(fresh,true) }
        assertEquals(1,queued.pending.size)
    }

    @Test fun receivedEditIsNeverReplayedAfterLostResponse() = runBlocking {
        val newer = remote(3)
        newer.getJSONObject("state").getJSONArray("applied").put("first")
        val next = queued.sync(newer,post={_,_,_-> error("Duplicate save")},load={error("Unexpected read")})
        assertTrue(next.pending.isEmpty())
    }

    @Test fun concurrentChangeDuringReplayStopsLaterWrites() {
        val two = queued.enqueue("second", favoriteCommand(library,movie), queued.project())
        var calls = 0
        conflict {
            runBlocking {
                two.sync(remote(0), post={revision,id,_ ->
                    calls++
                    assertEquals("first",id)
                    jsonObject("owner" to true,"revision" to revision + 2)
                }, load={error("No refresh after conflict")})
            }
        }
        assertEquals(1,calls)
        assertEquals(2,two.pending.size)
    }

    @Test fun unexpectedReceiptOrderAndStaleCopiesFailClosed() {
        val two = queued.enqueue("second", favoriteCommand(library,movie),queued.project())
        val newer = remote()
        newer.getJSONObject("state").getJSONArray("applied").put("second")
        conflict { two.reconcile(newer,true) }
        conflict { two.reconcile(remote(-1),true) }
    }
}
