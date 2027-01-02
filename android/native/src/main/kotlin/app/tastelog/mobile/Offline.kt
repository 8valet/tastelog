package app.tastelog.mobile

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/** Only commands issued by the native private editors are eligible for deferred submission. */
internal fun canDefer(command: JSONObject, library: Library): Boolean {
    val patch = command.optJSONObject("patch")
    fun privateRecord(id: String) = library.titles.any { it.id == id && it.visibility == "private" }
    return when (command.optString("op")) {
        "save" -> patch?.optString("visibility") == "private" &&
            library.titles.none { it.id == command.getJSONObject("work").getString("id") }
        "edit" -> patch != null && !patch.has("visibility") && privateRecord(command.getString("workId"))
        "reading-progress" -> privateRecord(command.getString("workId"))
        "list" -> {
            val list = command.getJSONObject("list")
            list.optString("visibility") == "private" &&
                library.lists.none { it.id == list.getString("id") && it.visibility != "private" }
        }
        "log" -> {
            val event = command.getJSONObject("event")
            event.optString("visibility") == "private" && !command.has("extras") &&
                (command.optString("collectionEffect") == "unchanged" || privateRecord(event.getString("workId")))
        }
        else -> false
    }
}

internal data class DeferredEdit(val id: String, val command: JSONObject, val at: String) {
    fun encode() = jsonObject("id" to id, "command" to command, "at" to at)
}

/**
 * One committed owner snapshot plus ordered commands. Never advance the write revision just
 * because a newer snapshot exists. A lost POST reply can only advance it via a server receipt.
 */
internal class OfflineCopy(val base: JSONObject, val pending: List<DeferredEdit> = emptyList()) {
    val revision = base.getLong("revision")
    init {
        require(base.opt("owner") == true && revision >= 0 && pending.size <= MAX_PENDING)
    }

    fun document(): JSONObject = jsonObject("base" to base, "pending" to JSONArray(pending.map { it.encode() }))

    fun project(): Library {
        if (pending.isEmpty()) return parseLibrary(base)
        val local = JSONObject(base.toString())
        val state = local.getJSONObject("state")
        for (edit in pending) {
            projectChange(state.getJSONArray("works"), state.getJSONArray("records"),
                state.getJSONArray("events"), state.getJSONArray("lists"), edit.command, edit.at)
        }
        return parseLibrary(local)
    }

    fun enqueue(id: String, command: JSONObject, library: Library): OfflineCopy {
        if (pending.size >= MAX_PENDING) throw ApiError(413, "Sync the changes on this phone before saving more.")
        if (!canDefer(command, library)) throw ApiError(422, "Reconnect to save changes that could affect visitors.")
        require(library.revision == revision && pending.none { it.id == id })
        return OfflineCopy(base, pending + DeferredEdit(id, JSONObject(command.toString()), Instant.now().toString()))
    }

    /** The server keeps 100 recent request IDs. An unexpected gap always requires review. */
    fun reconcile(snapshot: JSONObject, allowRebase: Boolean = false): OfflineCopy {
        if (pending.isEmpty()) return OfflineCopy(snapshot)
        val applied = snapshot.getJSONObject("state").optJSONArray("applied")
        val receipts = if (applied == null) emptySet() else
            (0 until applied.length()).mapTo(hashSetOf()) { applied.getString(it) }
        val remaining = pending.dropWhile { it.id in receipts }
        val expected = revision + pending.size - remaining.size
        val actual = snapshot.getLong("revision")
        if (actual < expected || remaining.any { it.id in receipts }) throw conflict()
        if (remaining.isNotEmpty() && actual != expected) {
            if (!allowRebase || remaining.size != pending.size || !unchangedTargets(snapshot)) throw conflict()
        }
        return OfflineCopy(snapshot, remaining)
    }

    // Explicit review can keep a queue after unrelated edits. Compare raw targets, including
    // tombstones and fields that aren't displayed. A favorite change also depends on other ranks.
    private fun unchangedTargets(newer: JSONObject): Boolean {
        val before = base.getJSONObject("state")
        val after = newer.getJSONObject("state")
        if (parseLibrary(base).categories != parseLibrary(newer).categories) return false
        val works = mutableSetOf<String>()
        val lists = mutableSetOf<String>()
        val events = mutableSetOf<String>()
        for ((_, command) in pending) {
            when (command.getString("op")) {
                "save" -> works.add(command.getJSONObject("work").getString("id"))
                "edit", "reading-progress" -> {
                    if (command.optJSONObject("patch")?.has("favorite") == true) return false
                    works.add(command.getString("workId"))
                }
                "log" -> {
                    val event = command.getJSONObject("event")
                    works.add(event.getString("workId"))
                    events.add(event.getString("id"))
                }
                "list" -> {
                    val list = command.getJSONObject("list")
                    lists.add(list.getString("id"))
                    val members = list.getJSONArray("workIds")
                    for (i in 0 until members.length()) works.add(members.getString(i))
                }
                else -> return false
            }
        }
        fun same(field: String, ids: Set<String>, key: String = "id"): Boolean {
            fun values(state: JSONObject) = state.getJSONArray(field).objects()
                .filter { it.getString(key) in ids }.associate { it.getString(key) to it.toString() }
            return ids.isEmpty() || values(before) == values(after)
        }
        return same("works", works) && same("records", works, "workId") &&
            same("lists", lists) && same("events", events)
    }

    companion object {
        const val MAX_PENDING = 50
        fun restore(doc: JSONObject) = OfflineCopy(doc.getJSONObject("base"),
            doc.getJSONArray("pending").objects().map {
                DeferredEdit(it.getString("id"), it.getJSONObject("command"), it.getString("at"))
            }.toList())
        fun conflict() = ApiError(409, "Your library changed on another device. Review the edits on this phone.")
    }
}

/** Runs off the UI thread. A crash or failed final GET leaves the durable queue intact. */
internal suspend fun OfflineCopy.sync(
    snapshot: JSONObject, allowRebase: Boolean = false,
    post: suspend (Long, String, JSONObject) -> JSONObject, load: suspend () -> JSONObject,
): OfflineCopy {
    val checked = reconcile(snapshot, allowRebase)
    if (checked.pending.isEmpty()) return checked
    var revision = checked.revision
    for ((id, command) in checked.pending) {
        val reply = post(revision, id, command)
        if (reply.opt("owner") != true || reply.getLong("revision") != revision + 1) throw OfflineCopy.conflict()
        revision++
    }
    val latest = load()
    if (latest.getLong("revision") < revision) throw OfflineCopy.conflict()
    return OfflineCopy(latest)
}
