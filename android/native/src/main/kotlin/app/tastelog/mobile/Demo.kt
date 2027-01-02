package app.tastelog.mobile

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** A separate in-memory library. No accounts, files, catalog requests or remote writes. */
class Demo {
    private var revision = 1L
    private val works = JSONArray()
    private val records = JSONArray()
    private val events = JSONArray()
    private val lists = JSONArray()
    private val preferences = jsonObject(
        "visibleTypes" to JSONArray(mediaTypes),
        "defining" to JSONArray((1..5).map { "demo:$it" }),
        "draft" to jsonObject("name" to "Night Shelf", "bio" to "Slow cinema, strange worlds and one more chapter.", "avatar" to "moon"),
    )

    init {
        val today = LocalDate.now()
        val now = Instant.now().truncatedTo(ChronoUnit.SECONDS)
        fun title(
            type: String, title: String, year: Int, genre: String, summary: String,
            creator: String = "", status: String = "backlog", rating: Double? = null,
        ) {
            val n = works.length() + 1
            val id = "demo:$n"
            val work = manualWork(id, type, title, year, creator)
                .put("summary", summary).put("genres", JSONArray().put(genre))
            val updated = now.minus(n.toLong(), ChronoUnit.HOURS).toString()
            val record = newRecord(id, updated).put("status", status)
            if (n <= 5) record.put("favorite", 1).put("liked", true)
            when (type) {
                "books" -> {
                    work.getJSONObject("book").put("pages", 320)
                    if (status == "active") record.put("reading", jsonObject(
                        "position" to jsonObject("value" to 134, "unit" to "pages"),
                        "quotes" to JSONArray(),
                    ))
                }
                "tv", "anime" -> {
                    work.put("episodes", 12).put("seasons", 1)
                    record.put("episodes", if (status == "completed") 12 else if (status == "active") 3 else 0)
                }
                "games" -> {
                    record.put("platform", "PC")
                    if (status == "active") record.put("hours", 14.5)
                }
                "comics" -> work.put("format", "Manga")
            }
            works.put(work)
            records.put(record)
            if (rating != null) {
                record.put("rating", rating)
                val day = today.minusDays(events.length().toLong())
                val kind = when (type) {
                    "music" -> "listen"
                    "games", "books", "comics" -> "completion"
                    else -> "watch"
                }
                events.put(jsonObject(
                    "id" to "event:$id", "workId" to id, "kind" to kind, "date" to day.toString(),
                    "review" to if (n == 1) "The last scene stayed with me all evening." else "",
                    "rating" to rating, "visibility" to "private", "spoiler" to false,
                    "season" to 1, "episodeFrom" to null, "episodeTo" to null,
                    "createdAt" to updated, "updatedAt" to updated, "deletedAt" to null,
                ))
            }
        }
        title("movies", "Winter Orchard", 2023, "Drama",
            "Three sisters return to the family orchard for the first snowfall after a long absence.",
            status = "completed", rating = 4.5)
        title("anime", "Paper Skies", 2022, "Fantasy",
            "A young cartographer folds her maps into gliders that can carry letters between floating towns.",
            status = "completed", rating = 5.0)
        title("games", "Lost Aurora", 2024, "Adventure",
            "Tend a signal tower in the polar night and guide a missing expedition back to shore.",
            status = "completed", rating = 4.5)
        title("books", "Windswept", 2019, "Fiction",
            "An archivist on a tiny island discovers a century of unsent letters in the old lighthouse.",
            "Cora Vale", "completed", 4.0)
        title("music", "Sound of Slate", 2025, "Ambient",
            "Six quiet pieces for piano, tape and the sounds of a hillside quarry.",
            "Low Branch", "completed", 4.5)
        title("tv", "High Season", 2025, "Mystery",
            "At a mountain hotel, a night porter finds a room key for a floor that nobody remembers.", status = "active")
        title("anime", "A Cloud Above", 2024, "Slice of life",
            "On summer evenings, two friends record the weather from the roof of their school.", status = "active")
        title("games", "Sunken Atlas", 2023, "Exploration",
            "Chart forgotten seaways in a small research submarine. Every tide reveals a new route.", status = "active")
        title("books", "The Green Gate", 2018, "Fiction",
            "Every spring the gate at the end of the lane opens onto a different garden.", "Lena Lake", "active")
        title("comics", "Paper Forest", 2021, "Fantasy",
            "In an illustrated forest a lost bookbinder follows a trail of ink.")
        title("movies", "Midnight Ferry", 2024, "Thriller",
            "A passenger misses the last boat and boards a ferry that vanished many years ago.")
        title("music", "Quiet Satellites", 2021, "Electronic",
            "An album of small hours, muted city noise and distant radio signals.", "Moon Library")
        title("movies", "Lower Tide", 2020, "Drama",
            "A coastal photographer revisits a disappearing village in the middle of winter.")
        title("tv", "Night Platform", 2022, "Drama",
            "Strangers taking the last train home keep seeing the same platform pass their windows.")
        title("comics", "Silver Ink", 2020, "Adventure",
            "A calligrapher draws a doorway in the old city wall.", status = "completed", rating = 4.0)
        title("games", "Relic Zero", 2021, "Puzzle",
            "Restore a desert observatory by aligning its mirrors at dusk.", status = "wishlist")
        title("anime", "Blue Orchard", 2021, "Fantasy",
            "A garden above the clouds holds the key to a valley's lost seasons.")
        title("books", "Small Hours", 2024, "Essays",
            "Short essays about work, sleep and the silent streets before dawn.", "Ira Bloom")
        fun shelf(id: String, name: String, description: String, vararg numbers: Int) {
            val list = Shelf(id, name, description, numbers.map { "demo:$it" })
            lists.put(listCommand(list).getJSONObject("list").put("updatedAt", now.toString()).put("deletedAt", JSONObject.NULL))
        }
        shelf("list:night", "The coast at night", "A few favorite places to get lost.", 11, 8, 4, 13, 3)
        shelf("list:quiet", "Quiet Sundays", "One record, one book and a movie.", 5, 18, 1)
    }

    @Synchronized
    fun snapshot(): JSONObject {
        val state = jsonObject(
            "works" to works, "records" to records, "events" to events, "lists" to lists,
            "preferences" to preferences, "applied" to JSONArray(),
        )
        // Return a deep copy so refreshing a demo cannot mutate a previously rendered snapshot.
        return jsonObject("owner" to true, "revision" to revision, "state" to JSONObject(state.toString()))
    }

    @Synchronized
    fun save(command: JSONObject) {
        projectChange(works, records, events, lists, command, Instant.now().toString())
        revision++
    }
}

private fun newRecord(workId: String, timestamp: String) = jsonObject(
    "workId" to workId, "status" to "backlog", "rating" to null, "favorite" to null, "notes" to "",
    "season" to 1, "episodes" to 0, "platform" to "", "hours" to null, "visibility" to "private",
    "addedAt" to timestamp, "updatedAt" to timestamp, "deletedAt" to null,
)

/** Apply only native editor commands to a disposable copy. The server remains authoritative. */
internal fun projectChange(
    works: JSONArray, records: JSONArray, events: JSONArray, lists: JSONArray,
    command: JSONObject, now: String,
) {
    val input = JSONObject(command.toString())
    fun record(id: String) = records.objects().first { it.getString("workId") == id && it.isNull("deletedAt") }
    fun patch(target: JSONObject, changes: JSONObject) {
        for (key in changes.keys()) target.put(key, changes.get(key))
        target.put("updatedAt", now)
    }
    when (input.getString("op")) {
        "save" -> {
            val work = input.getJSONObject("work")
            val id = work.getString("id")
            require(works.objects().none { it.getString("id") == id })
            val added = newRecord(id, now)
            patch(added, input.getJSONObject("patch"))
            works.put(work)
            records.put(added)
        }
        "edit" -> patch(record(input.getString("workId")), input.getJSONObject("patch"))
        "reading-progress" -> {
            val current = record(input.getString("workId"))
            val reading = current.optJSONObject("reading") ?: jsonObject("quotes" to JSONArray())
            current.put("reading", reading.put("position", input.get("position"))).put("updatedAt", now)
        }
        "log" -> {
            val event = input.getJSONObject("event")
            val current = record(event.getString("workId"))
            require(events.objects().none { it.getString("id") == event.getString("id") })
            if (input.optString("collectionEffect") == "unchanged") {
                event.put("diaryOnly", true)
            } else {
                val kind = event.getString("kind")
                if (kind == "episodes") {
                    val season = event.getInt("season")
                    val last = event.getInt("episodeTo")
                    if (season > current.getInt("season") ||
                        (season == current.getInt("season") && last > current.getInt("episodes"))) {
                        current.put("season", season).put("episodes", last)
                    }
                }
                val progress = kind == "episodes" || kind == "session"
                if (!progress || current.getString("status") != "completed") {
                    current.put("status", if (progress) "active" else "completed")
                }
                current.put("updatedAt", now)
            }
            events.put(event.put("createdAt", now).put("updatedAt", now).put("deletedAt", JSONObject.NULL))
        }
        "list" -> {
            val list = input.getJSONObject("list")
            val previous = lists.objects().find { it.getString("id") == list.getString("id") }
            if (previous != null) patch(previous, list)
            else lists.put(list.put("updatedAt", now).put("deletedAt", JSONObject.NULL))
        }
        else -> throw IllegalArgumentException("Unsupported local edit.")
    }
}
