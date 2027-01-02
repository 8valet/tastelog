package app.tastelog.mobile

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.util.UUID

data class Title(
    val id: String,
    val type: String,
    val title: String,
    val year: Int? = null,
    val poster: String = "",
    val summary: String = "",
    val genres: List<String> = emptyList(),
    val creator: String = "",
    val status: String = "backlog",
    val rating: Double? = null,
    val liked: Boolean = false,
    val favorite: Int? = null,
    val notes: String = "",
    val season: Int = 1,
    val episodes: Int = 0,
    val hours: Double? = null,
    val chapter: Int? = null,
    val visibility: String = "private",
    val updatedAt: String = "",
    val format: String = "",
    val musicKind: String = "",
    val readingUnit: String = "pages",
    val position: Double? = null,
    val total: Int? = null,
    val platform: String = "",
    val aliases: List<String> = emptyList(),
    // The log protocol needs the original work, including provider identity and edition
    // data. Never rebuild it from display strings or private artwork overrides.
    internal val originalWork: String = "",
    val historical: Boolean = false,
    val addedAt: String = "",
    val backdrop: String = "",
    val episodeCount: Int? = null,
    val seasonCount: Int? = null,
    val edition: String = "",
    val tags: List<String> = emptyList(),
)

data class Entry(
    val id: String,
    val workId: String,
    val date: String,
    val kind: String,
    val rating: Double?,
    val review: String,
    val visibility: String,
    val season: Int = 1,
    val episodeFrom: Int? = null,
    val episodeTo: Int? = null,
    val minutes: Int? = null,
    val spoiler: Boolean = false,
    val createdAt: String = "",
)

data class Shelf(
    val id: String,
    val name: String,
    val description: String,
    val workIds: List<String>,
    val visibility: String = "private",
    val ranked: Boolean? = null,
    val captions: Map<String, String> = emptyMap(),
    val updatedAt: String = "",
)

data class Library(
    val revision: Long,
    val titles: List<Title>,
    val entries: List<Entry>,
    val lists: List<Shelf>,
    val categories: List<String>,
    val defining: List<String>,
    val name: String,
    val historyOnly: List<Title> = emptyList(),
    val avatar: String = "initials",
    val avatarImage: String = "",
)

internal val mediaTypes = listOf("movies", "tv", "anime", "games", "comics", "books", "music")
private val validStatuses = setOf("backlog", "wishlist", "active", "completed", "paused", "dropped")

internal fun jsonObject(vararg fields: Pair<String, Any?>): JSONObject =
    JSONObject().apply { fields.forEach { (key, value) -> put(key, value ?: JSONObject.NULL) } }

internal fun JSONArray.objects(): Sequence<JSONObject> = (0 until length()).asSequence().map { getJSONObject(it) }
private fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else List(length()) { getString(it) }
private fun JSONObject.text(key: String): String = if (isNull(key)) "" else getString(key)
private fun JSONObject.number(key: String): Int? = if (isNull(key)) null else getInt(key)
private fun JSONObject.decimal(key: String): Double? = if (isNull(key)) null else getDouble(key)

internal fun readTitle(work: JSONObject, record: JSONObject, artwork: String?): Title {
    val format = work.text("format")
    val music = work.optJSONObject("music")
    val book = work.optJSONObject("book")
    val reading = record.optJSONObject("reading")?.optJSONObject("position")
    val unit = when (format) {
        "Audiobook" -> "seconds"
        "Ebook" -> "percent"
        else -> "pages"
    }
    return Title(
        id = work.getString("id"), type = work.getString("type"), title = work.getString("title"),
        year = work.number("year"), poster = artwork ?: work.text("poster"), summary = work.text("summary"),
        genres = work.optJSONArray("genres").strings(),
        creator = (book?.optJSONArray("authors") ?: music?.optJSONArray("credits")).strings().joinToString(", "),
        status = record.getString("status"), rating = record.decimal("rating"), liked = record.optBoolean("liked"),
        favorite = record.number("favorite"), notes = record.text("notes"), season = record.optInt("season", 1),
        episodes = record.optInt("episodes", 0), hours = record.decimal("hours"), chapter = record.number("chapter"),
        visibility = record.getString("visibility"), updatedAt = record.text("updatedAt"),
        format = format, musicKind = music?.text("kind").orEmpty(),
        readingUnit = unit, position = reading?.decimal("value"),
        total = if (unit == "percent") 100 else book?.number(unit),
        platform = record.text("platform"), aliases = work.optJSONArray("aliases").strings(),
        originalWork = work.toString(),
        addedAt = record.text("addedAt"), episodeCount = work.number("episodes"),
        seasonCount = work.number("seasons"), edition = record.text("edition"),
        tags = record.optJSONArray("tags").strings(),
    )
}

fun parseLibrary(snapshot: JSONObject): Library {
    require(snapshot.optBoolean("owner")) { "The server did not return an owner library." }
    val state = snapshot.getJSONObject("state")
    val preferences = state.optJSONObject("preferences")
    val profile = preferences?.optJSONObject("draft") ?: state.optJSONObject("publishedProfile")
    // An intentionally empty selection must stay empty. Legacy backups omit the selection.
    val categories = preferences?.optJSONArray("visibleTypes")?.strings() ?: mediaTypes
    val artwork = preferences?.optJSONArray("artwork")?.objects()?.associateBy { it.getString("workId") }.orEmpty()
    fun title(id: String, work: JSONObject, record: JSONObject): Title {
        val art = artwork[id]
        val base = readTitle(work, record, art?.text("cover")?.ifBlank { null })
        return if (art == null) base else base.copy(backdrop = art.text("backdrop"))
    }
    val works = state.getJSONArray("works").objects().associateBy { it.getString("id") }
    val titles = state.getJSONArray("records").objects().filter { it.isNull("deletedAt") }.map { record ->
        val id = record.getString("workId")
        title(id, works.getValue(id), record)
    }.sortedByDescending { it.updatedAt }.toList()
    val visible = titles.filter { it.type in categories }.mapTo(hashSetOf()) { it.id }
    val entries = state.getJSONArray("events").objects().filter { it.isNull("deletedAt") }.map { event ->
        Entry(
            event.getString("id"), event.getString("workId"), event.text("date"), event.getString("kind"),
            event.decimal("rating"), event.text("review"), event.getString("visibility"),
            event.optInt("season", 1), event.number("episodeFrom"), event.number("episodeTo"),
            event.number("minutes"), event.optBoolean("spoiler"), event.text("createdAt"),
        )
    }.sortedWith(compareByDescending<Entry> { it.date }.thenByDescending { it.createdAt }).toList()
    val lists = state.getJSONArray("lists").objects().filter { it.isNull("deletedAt") }.map { list ->
        Shelf(
            list.getString("id"), list.getString("name"), list.text("description"),
            list.getJSONArray("workIds").strings(), list.getString("visibility"),
            if (list.isNull("ranked")) null else list.getBoolean("ranked"),
            list.optJSONArray("captions")?.objects()?.associate { it.getString("workId") to it.getString("text") }.orEmpty(),
            list.text("updatedAt"),
        )
    }.sortedByDescending { it.updatedAt }.toList()
    // A diary entry or list can survive the removal of its collection record.
    // Reuse only work metadata here, never a removed record's rating or notes.
    val referenced = entries.mapTo(mutableSetOf()) { it.workId }
    lists.forEach { referenced.addAll(it.workIds) }
    titles.forEach { referenced.remove(it.id) }
    val historical = referenced.mapNotNull { id ->
        works[id]?.let { work ->
            title(id, work, jsonObject("status" to "backlog","visibility" to "private"))
                .copy(historical = true)
        }
    }
    return Library(
        snapshot.getLong("revision"), titles, entries, lists, categories,
        preferences?.optJSONArray("defining").strings().filter { it in visible },
        profile?.text("name").orEmpty().ifBlank { "My library" },
        historical, profile?.text("avatar").orEmpty().ifBlank { "initials" }, profile?.text("photo").orEmpty(),
    )
}

private fun checkScore(value: Double?) {
    require(value == null || (value in 0.5..5.0 && (value * 2) % 1 == 0.0)) { "Use half-star increments from ½ to 5." }
}

internal fun manualWork(id: String, type: String, title: String, year: Int?, creator: String): JSONObject {
    require(type in mediaTypes) { "Choose a category." }
    require(title.trim().length in 1..500) { "Use a title of up to 500 characters." }
    require(year == null || year in 1800..2200) { "Choose a year from 1800 to 2200." }
    val credit = creator.trim()
    return jsonObject(
        "id" to id, "type" to type, "title" to title.trim(), "year" to year, "provider" to "manual",
        "providerId" to "", "poster" to "", "summary" to "", "genres" to JSONArray(),
        "episodes" to null, "seasons" to null, "sourceUrl" to "",
    ).apply {
        when (type) {
            "books" -> {
                require(credit.length <= 200) { "Use up to 200 characters for the author." }
                put("format", "Print")
                put("book", jsonObject("authors" to JSONArray().apply { if (credit.isNotEmpty()) put(credit) }))
            }
            "music" -> {
                require(credit.length in 1..300) { "Enter the artist or group." }
                put("music", jsonObject("kind" to "album", "credits" to JSONArray().put(credit)))
            }
        }
    }
}

fun addCommand(
    type: String, title: String, year: Int?, creator: String, status: String,
    id: String = "manual:" + UUID.randomUUID(),
): JSONObject {
    require(status in validStatuses) { "Choose a status." }
    return jsonObject(
        "op" to "save", "work" to manualWork(id, type, title, year, creator),
        "patch" to jsonObject("status" to status, "visibility" to "private"),
    )
}

fun editCommand(
    item: Title, status: String, rating: Double?, liked: Boolean, notes: String,
    season: Int, episodes: Int, hours: Double?, chapter: Int?,
): JSONObject {
    require(status in validStatuses && (item.musicKind != "artist" || status == "backlog")) { "Choose a valid status." }
    checkScore(rating)
    require(notes.length <= 20000) { "Shorten the note to 20,000 characters." }
    val patch = jsonObject("status" to status, "rating" to rating, "liked" to liked, "notes" to notes)
    when (item.type) {
        "tv", "anime" -> {
            require(season in 1..10000 && episodes in 0..100000) { "Check the season and episode." }
            patch.put("season", season).put("episodes", episodes)
        }
        "games" -> {
            require(hours == null || hours in 0.0..100000.0) { "Check the hours played." }
            patch.put("hours", hours ?: JSONObject.NULL)
        }
        "comics", "books" -> if (chapter != null) {
            require(chapter in 0..1000000) { "Check your chapter." }
            patch.put("chapter", chapter)
        }
    }
    return jsonObject("op" to "edit", "workId" to item.id, "patch" to patch)
}

fun readingCommand(item: Title, value: Double?): JSONObject {
    require(item.type == "books") { "Choose a book." }
    val unit = item.readingUnit
    val max = item.total?.toDouble() ?: 100000000.0
    require(value != null && value in 0.0..max && (unit == "percent" || value % 1 == 0.0)) { "Check your reading position." }
    return jsonObject(
        "op" to "reading-progress", "workId" to item.id,
        "position" to jsonObject("unit" to unit, "value" to value),
    )
}

fun logCommand(
    item: Title, date: String, rating: Double?, review: String,
    episode: Int? = null, minutes: Int? = null, diaryOnly: Boolean = true,
    id: String = "event:" + UUID.randomUUID(),
): JSONObject {
    require(item.musicKind != "artist") { "Log an album or track instead of an artist." }
    require(date.length == 10 && runCatching { LocalDate.parse(date).toString() == date }.getOrDefault(false)) {
        "Enter a calendar date in YYYY-MM-DD format."
    }
    checkScore(rating)
    require(review.length <= 20000) { "Shorten the review to 20,000 characters." }
    val kind = when {
        episode != null -> {
            require((item.type == "tv" || item.type == "anime") && episode in 1..100000) { "Check your episode." }
            "episodes"
        }
        minutes != null -> {
            require(item.type == "games" && minutes in 1..1440) { "Check your session length." }
            "session"
        }
        item.type == "music" -> "listen"
        item.type in setOf("games", "books", "comics") -> "completion"
        else -> "watch"
    }
    require(episode == null || minutes == null) { "Choose either an episode or a game session." }
    val event = jsonObject(
        "id" to id, "workId" to item.id, "date" to date,
        "kind" to kind, "rating" to rating, "review" to review, "spoiler" to false, "visibility" to "private",
        "season" to item.season, "episodeFrom" to episode, "episodeTo" to episode,
    )
    if (minutes != null) event.put("minutes", minutes)
    val work = if (item.originalWork.isNotEmpty()) JSONObject(item.originalWork)
        else manualWork(item.id, item.type, item.title, item.year, item.creator)
    return jsonObject(
        "op" to "log", "work" to work, "event" to event, "updateRating" to false,
        "collectionEffect" to if (diaryOnly) "unchanged" else "update",
    )
}

fun listCommand(shelf: Shelf): JSONObject {
    require(shelf.name.trim().length in 1..150 && shelf.description.length <= 5000) { "Check the list name and description." }
    require(shelf.visibility == "private" || shelf.visibility == "public") { "Check the list privacy." }
    val ids = shelf.workIds.toSet()
    require(ids.size == shelf.workIds.size && ids.size <= 5000) { "Choose each title once." }
    val list = jsonObject(
        "id" to shelf.id, "name" to shelf.name.trim(), "description" to shelf.description,
        "workIds" to JSONArray(shelf.workIds), "visibility" to shelf.visibility,
    )
    shelf.ranked?.let { list.put("ranked", it) }
    if (shelf.captions.isNotEmpty()) {
        list.put("captions", JSONArray().apply {
            for ((id, text) in shelf.captions) if (id in ids) put(jsonObject("workId" to id, "text" to text))
        })
    }
    return jsonObject("op" to "list", "list" to list)
}
