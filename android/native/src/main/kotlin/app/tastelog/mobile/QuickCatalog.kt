package app.tastelog.mobile

import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONArray
import org.json.JSONObject

internal val musicKinds = mapOf(
    "release-group" to "Album", "release" to "Edition", "recording" to "Track", "artist" to "Artist"
)
private val musicKey = mapOf("release-group" to "rgid", "release" to "reid", "recording" to "rid", "artist" to "arid")
private val providers = mapOf(
    "movies" to "tmdb", "tv" to "tmdb", "anime" to "mal", "comics" to "mal",
    "games" to "igdb", "music" to "musicbrainz", "books" to "openlibrary"
)
private val prefix = mapOf("movies" to "movie", "tv" to "tv", "anime" to "anime", "comics" to "manga", "games" to "game")
private val mbId = Regex("[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}")
private fun kind(entity: String) = when (entity) {
    "artist" -> "artist"
    "recording" -> "track"
    else -> "album"
}

internal fun quickWork(
    id: String, type: String, title: String, year: Int?, creator: String, format: String, entity: String
): JSONObject {
    if (type != "music") return manualWork(id, type, title, year, creator).apply {
        if (type == "books") put("format", format)
    }
    val musicKind = kind(entity)
    require(title.trim().length in 1..500 && (year == null || year in 1800..2200))
    require(musicKind == "artist" || creator.trim().length in 1..300)
    val credits = JSONArray()
    if (musicKind != "artist") credits.put(creator.trim())
    return manualWork(id, "music", title, year, if (musicKind == "artist") title.trim().take(300) else creator)
        .put("music",jsonObject("kind" to musicKind, "credits" to credits))
}

internal fun quickTitle(work: JSONObject): Title =
    readTitle(work, jsonObject("status" to "backlog","visibility" to "private"), null)

private fun linkKey(type: String, work: JSONObject): String? = when (type) {
    "music" -> work.optJSONObject("music")?.optJSONObject("musicBrainz")?.let {
        it.getString("entity") + "/" + it.getString("id").lowercase()
    }
    "books" -> work.optJSONObject("book")?.optJSONObject("openLibrary")?.getString("edition")
    else -> if (work.optString("provider") == providers[type]) work.getString("providerId") else null
}

// Provider IDs for books and music are links. Their underlying record IDs are local.
internal fun quickMatch(titles: List<Title>, type: String, externalId: String?, id: String? = null): Title? {
    if(externalId!=null && externalId.matches(Regex("tt[0-9]{7,10}")) && type in listOf("movies","tv","anime")) {
        return titles.firstOrNull { t -> t.type==type && (t.id=="manual:imdb:$type:$externalId" ||
            (t.originalWork.contains(externalId) &&
                JSONObject(t.originalWork).optString("sourceUrl").removeSuffix("/")=="https://www.imdb.com/title/$externalId")) }
    }
    val key = if (type == "music") externalId?.lowercase() else externalId
    // Only parse work JSON for plausible matches. A large library can have several
    // thousand records, and one query can return twenty candidates.
    val marker = when (type) {
        "music" -> key?.substringAfter('/')
        "books" -> key
        else -> key?.let { "\"providerId\":\"$it\"" }
    }
    return titles.firstOrNull { t ->
        t.type == type && (t.id == id || (marker != null && t.originalWork.contains(marker, ignoreCase = type=="music") &&
            linkKey(type, JSONObject(t.originalWork)) == key))
    }
}

internal fun quickExisting(library: Library, item: Title): Title? {
    val key = linkKey(item.type, JSONObject(item.originalWork))
    return quickMatch(library.titles, item.type, key, item.id)
        ?: quickMatch(library.historyOnly, item.type, key, item.id)
}

internal fun quickCommand(library: Library, work: JSONObject, status: String): JSONObject {
    val item = quickTitle(work)
    require(item.type in library.categories && quickExisting(library, item) == null)
    require(status in setOf("backlog","wishlist","active","completed","paused","dropped"))
    return jsonObject("op" to "save", "work" to work,
        "patch" to jsonObject("status" to if (item.musicKind=="artist") "backlog" else status, "visibility" to "private"))
}

internal data class QuickQuery(
    val type: String, val text: String = "", val entity: String = "release-group",
    val lookup: Pair<String,String>? = null,
) {
    private val provider = providers.getValue(type)
    private val key = lookup?.second
    private val value = if (type=="music") key?.substringAfter('/') else key
    val musicEntity = if (type=="music" && key != null) key.substringBefore('/',entity) else entity

    init {
        if (lookup == null) require(text.trim().length in 2..200)
        else if(lookup.first=="imdb") require(type in listOf("movies","tv") && Regex("tt[0-9]{7,10}").matches(value.orEmpty()))
        else require(lookup.first == provider && when (type) {
            "music" -> mbId.matches(value.orEmpty())
            "books" -> Regex("OL[0-9]{1,14}M").matches(value.orEmpty())
            else -> Regex("[1-9][0-9]{0,11}").matches(value.orEmpty())
        })
        require(musicEntity in musicKinds)
    }

    fun path(origin: String): String {
        val builder = origin.toHttpUrl().newBuilder()
        if (type=="music") {
            builder.addPathSegments("api/library/music").addQueryParameter("entity",musicEntity)
                .addQueryParameter("q", if (value == null) text.trim() else musicKey.getValue(musicEntity)+":"+value)
        } else {
            builder.addPathSegments("api/library/catalog").addQueryParameter("type",type)
                .addQueryParameter(if (value == null) "q" else "id", value ?: text.trim())
        }
        val url = builder.build()
        return url.encodedPath + "?" + url.encodedQuery
    }

    fun titles(data: JSONObject, localId: String): List<Title> {
        val rows = when (type) {
            "books" -> data.getJSONArray("editions")
            "music" -> data.getJSONArray("matches")
            else -> if (value == null) data.getJSONArray("works") else JSONArray().put(data.getJSONObject("work"))
        }
        return rows.objects().take(24).mapNotNull { row ->
            val name = row.getString("title")
            require(name.isNotBlank() && name.length <= 500)
            val work = when (type) {
                "books" -> {
                    val book = jsonObject("authors" to row.getJSONArray("authors"),
                        "openLibrary" to row.getJSONObject("openLibrary"))
                    for (field in listOf("isbn","publisher")) if (!row.isNull(field)) book.put(field,row.getString(field))
                    manualWork(localId,type,name,null,"").put("book",book)
                }
                "music" -> {
                    val link = row.getJSONObject("link")
                    require(link.getString("entity")==musicEntity && mbId.matches(link.getString("id")))
                    val credits = if (musicEntity=="artist") JSONArray() else row.getJSONArray("credits")
                    val year = row.optString("date").take(4).toIntOrNull()?.takeIf { it in 1800..2200 }
                    val result = quickWork(localId,type,name,year,credits.optString(0),"",musicEntity)
                    result.getJSONObject("music").put("credits",credits).put("musicBrainz",link)
                    result
                }
                else -> {
                    val providerId = row.getString("providerId")
                    require(row.getString("type")==type && row.getString("provider")==provider &&
                        row.getString("id")=="$provider:${prefix.getValue(type)}:$providerId")
                    row
                }
            }
            if(lookup?.first=="imdb") {
                if(work.optString("sourceUrl")=="https://www.imdb.com/title/$value/") quickTitle(work) else null
            } else if (value!=null && !linkKey(type,work).equals(if (type=="music") "$musicEntity/$value" else value,true)) null
            else quickTitle(work)
        }.toList()
    }

    // No server, credentials or remote covers in demo mode.
    fun demo(localId: String): List<Title> {
        if (lookup != null) return emptyList()
        val names = when(type) {
            "music" -> listOf("After the Rain", "Amber Signals", "Night in June")
            "books" -> listOf("Night Letters", "Summer Birds", "River Atlas")
            "games" -> listOf("Midnight Crossing", "Sky Engines", "Winter Forge")
            else -> listOf("Night Lights", "The Amber Sea", "Signal Hill")
        }
        return names.mapIndexedNotNull { i, title ->
            if (!title.contains(text.trim(),true)) null else quickTitle(
                quickWork(localId,type,title,2021+i,"Ellis North","Print",entity)
                    .put("summary","Fictional catalog entry for the offline demo.")
            )
        }
    }
}
