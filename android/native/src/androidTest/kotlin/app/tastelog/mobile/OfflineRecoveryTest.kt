package app.tastelog.mobile

import android.content.pm.ApplicationInfo
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.util.UUID
import kotlin.system.measureTimeMillis
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/** Disposable storage and an in-memory fake owner. No HTTP requests, account or app session. */
@RunWith(AndroidJUnit4::class)
class OfflineRecoveryTest {
    private fun fixture(): JSONObject {
        val snapshot = Demo().snapshot()
        val state = snapshot.getJSONObject("state")
        val works = state.getJSONArray("works")
        val records = state.getJSONArray("records")
        for (n in works.length() until 1292) {
            val id = "fiction:$n"
            works.put(manualWork(id, mediaTypes[n % mediaTypes.size], "Example $n", 2010, "Fixture Artist"))
            records.put(jsonObject("workId" to id, "status" to "backlog", "visibility" to "private",
                "addedAt" to "2024-03-31T08:00:00Z", "updatedAt" to "2024-03-31T08:00:00Z"))
        }
        return snapshot
    }

    @Test fun reconnectAfterLostReplyDoesNotDuplicateTheAddedTitle() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assumeTrue(context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        val name = UUID.randomUUID().toString()
        val origin = "https://fictional-offline.invalid"
        val vault = Vault(context, name)
        fun reopen() = OfflineCopy.restore(checkNotNull(Vault(context, name).read(origin)))
        try {
            val base = fixture()
            val first = UUID.randomUUID().toString()
            val second = UUID.randomUUID().toString()
            val workId = "manual:" + UUID.randomUUID()
            val queue = OfflineCopy(base)
            val before = queue.project()
            assertEquals(1292, before.titles.size)
            val add = addCommand("movies", "A Fictional Moon", 2021, "", "backlog", workId)
            val added = queue.enqueue(first, add, before)
            val one = added.project()
            val change = editCommand(one.titles.single { it.id == workId }, "completed", 4.0,
                true, "Saved offline", 1, 0, null, null)
            val both = added.enqueue(second, change, one)
            val writeMs = measureTimeMillis { vault.write(origin, both.document()) }
            lateinit var restored: OfflineCopy
            val openMs = measureTimeMillis { restored = reopen() }
            lateinit var view: Library
            val projectMs = measureTimeMillis { view = restored.project() }
            assertEquals("completed", view.titles.single { it.id == workId }.status)
            assertEquals(1293, view.titles.size)
            assertEquals(listOf(first, second), restored.pending.map { it.id })
            assertEquals(origin, vault.pendingOrigin())

            val remote = JSONObject(base.toString())
            val state = remote.getJSONObject("state")
            val requests = mutableListOf<String>()
            suspend fun receive(revision: Long, id: String, command: JSONObject): JSONObject {
                assertEquals(remote.getLong("revision"), revision)
                assertFalse(requests.contains(id))
                requests.add(id)
                projectChange(state.getJSONArray("works"), state.getJSONArray("records"),
                    state.getJSONArray("events"), state.getJSONArray("lists"), command,
                    "2024-04-01T08:00:00Z")
                state.getJSONArray("applied").put(id)
                remote.put("revision", revision + 1)
                if (id == first) throw ApiError(0, "The receipt was lost.")
                return jsonObject("owner" to true, "revision" to revision + 1)
            }
            val lost = runCatching {
                restored.sync(base, post = ::receive, load = { error("Missing response") })
            }.exceptionOrNull()
            assertEquals(0, (lost as ApiError).status)
            assertEquals(listOf(first), requests)
            val retryMs = measureTimeMillis {
                val retry = reopen().sync(JSONObject(remote.toString()), post = ::receive, load = { remote })
                vault.write(origin, retry.document())
            }
            assertEquals(listOf(first, second), requests)
            assertNull(vault.pendingOrigin())
            val settled = reopen()
            assertTrue(settled.pending.isEmpty())
            assertEquals(queue.revision + 2, settled.revision)
            val title = settled.project().titles.single { it.id == workId }
            assertEquals("private", title.visibility)
            assertEquals("Saved offline", title.notes)
            Log.i("TasteLogPerf", "Synthetic 1292 + 2 edits, vault write ${writeMs}ms, read ${openMs}ms, " +
                "projection ${projectMs}ms, simulated retry with read and write ${retryMs}ms")
        } finally {
            vault.clear()
        }
        Unit
    }
}
