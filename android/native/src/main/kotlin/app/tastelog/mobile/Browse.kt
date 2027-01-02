package app.tastelog.mobile

internal enum class BrowseOrder(val label: String) {
    UPDATED("Recently updated"), ADDED("Recently added"), NAME("Title A–Z"),
    RATING("Highest rating"), YEAR("Newest year"), OLDEST("Oldest year")
}

internal enum class BrowseRating(val label: String, val minimum: Double? = null) {
    ANY("Any rating"), UNRATED("Unrated"), THREE("3 stars and up",3.0),
    FOUR("4 stars and up",4.0), HALF("4½ stars and up",4.5), FIVE("5 stars",5.0)
}

internal data class BrowseOptions(
    val order: BrowseOrder = BrowseOrder.UPDATED,
    val genre: String = "",
    val platform: String = "",
    val decade: Int? = null,
    val rating: BrowseRating = BrowseRating.ANY,
) {
    val refinements: Int get() {
        var count = 0
        if (genre.isNotEmpty()) count++
        if (platform.isNotEmpty()) count++
        if (decade != null) count++
        if (rating != BrowseRating.ANY) count++
        return count
    }
}

internal val quickStatuses = listOf("", "active", "planned", "completed")
internal val browseStatuses = quickStatuses + listOf("liked","favorites","backlog","wishlist","paused","dropped")

internal fun browseLabel(type: String, id: String) = when(id) {
    "" -> "All"
    "planned" -> "Up next"
    "favorites" -> "Favorites"
    "liked" -> "Liked"
    "active" -> "In progress"
    "completed" -> "Finished"
    "backlog" -> if (type.isBlank()) "Backlog" else statusName(type, id)
    else -> statusName(type, id)
}

internal fun filterTitles(items: List<Title>, category: String, status: String, query: String, newest: Boolean) =
    filterTitles(items, category, status, query, BrowseOptions(order = if(newest) BrowseOrder.UPDATED else BrowseOrder.NAME))

internal fun filterTitles(
    items: List<Title>, category: String, status: String, query: String, options: BrowseOptions
): List<Title> = BrowseIndex(items).matches(category, status, query, options)

/**
 * A workspace owns one index per immutable snapshot of its visible titles. Opening All in the
 * default order simply returns that snapshot. No title objects or owner data are cached globally.
 */
internal class BrowseIndex(private val titles: List<Title>) {
    private val byCategory by lazy(LazyThreadSafetyMode.NONE) { titles.groupBy { it.type } }
    private val sorted = mutableMapOf<Pair<String, BrowseOrder>, List<Title>>()

    fun scope(category: String): List<Title> =
        if (category.isEmpty()) titles else byCategory[category].orEmpty()

    // Sort once per requested category and order. Filtering that stable order keeps the same
    // tie breaker as sorting each result set, including when the query changes each keystroke.
    fun matches(category: String, status: String, query: String, options: BrowseOptions): List<Title> {
        val scoped = scope(category)
        val items = if (options.order == BrowseOrder.UPDATED) scoped
        else sorted.getOrPut(category to options.order) { scoped.ordered(options.order) }
        val q = query.trim()
        if (q.isEmpty() && status.isEmpty() && options.refinements == 0) return items
        return items.filter { matchesTitle(it, status, q, options) }
    }
}

private fun List<Title>.ordered(order: BrowseOrder): List<Title> = when (order) {
    BrowseOrder.UPDATED -> this
    BrowseOrder.ADDED -> sortedByDescending { it.addedAt }
    BrowseOrder.RATING -> sortedByDescending { it.rating }
    BrowseOrder.YEAR -> sortedByDescending { it.year }
    BrowseOrder.OLDEST -> sortedBy { it.year ?: Int.MAX_VALUE }
    BrowseOrder.NAME -> sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.title.trim() })
}

internal fun countTitles(scoped: List<Title>, status: String, query: String, options: BrowseOptions): Int {
    val q = query.trim()
    if (q.isEmpty() && status.isEmpty() && options.refinements == 0) return scoped.size
    return scoped.count { matchesTitle(it, status, q, options) }
}

private fun matchesTitle(t: Title, status: String, q: String, options: BrowseOptions): Boolean =
        when(status) {
            "" -> true
            "planned" -> t.status == "backlog" || t.status == "wishlist"
            "liked" -> t.liked
            "favorites" -> t.favorite != null
            else -> t.status == status
        } &&
        (options.genre.isEmpty() || t.genres.any { it.trim().equals(options.genre, true) }) &&
        (options.platform.isEmpty() || t.platform.trim().equals(options.platform, true)) &&
        (options.decade == null || t.year?.div(10)?.times(10) == options.decade) &&
        when (options.rating) {
            BrowseRating.ANY -> true
            BrowseRating.UNRATED -> t.rating == null
            else -> t.rating != null && t.rating >= requireNotNull(options.rating.minimum)
        } &&
        (q.isEmpty() || t.title.contains(q,true) || t.creator.contains(q,true) || t.platform.contains(q,true) ||
            t.aliases.any { it.contains(q,true) } || t.genres.any { it.contains(q,true) } ||
            t.tags.any { it.contains(q,true) } || t.year?.toString() == q)

internal fun initialOf(title: String): String {
    val text = title.trimStart()
    if (text.isEmpty()) return "#"
    val code = text.codePointAt(0)
    return when {
        Character.isDigit(code) -> "0–9"
        Character.isLetter(code) -> String(Character.toChars(Character.toUpperCase(code)))
        else -> "#"
    }
}

internal fun letterPositions(alphabetical: List<Title>): Map<String, Int> = buildMap {
    alphabetical.forEachIndexed { position, item -> putIfAbsent(initialOf(item.title),position) }
}
