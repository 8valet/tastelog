package app.tastelog.mobile

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.json.JSONObject

private val imdbId = Regex("tt[0-9]{7,10}")
private val catalogId = Regex("[1-9][0-9]{0,9}")
private val screenDetail = Regex("""(?:harbor://|stremio:///?|https://web\.stremio\.com/#/)detail/(movie|series)/([a-zA-Z0-9:%]+)(?:/([a-zA-Z0-9:%]+))?/?""")

internal fun screenShare(text: String): SharedTitle? {
    val match = screenDetail.matchEntire(text) ?: return null
    val film = match.groupValues[1] == "movie"
    val id = match.groupValues[2].replace("%3A",":",true)
    val video = match.groupValues[3].replace("%3A",":",true)
    val number = id.substringAfterLast(':')
    val target = when {
        imdbId.matches(id) -> SharedTitle(if(film) "movies" else "tv","imdb",id)
        !catalogId.matches(number) -> return null
        film && id=="tmdb:movie:$number" -> SharedTitle("movies","tmdb",number)
        !film && id=="tmdb:tv:$number" -> SharedTitle("tv","tmdb",number)
        !film && id=="mal:$number" -> SharedTitle("anime","mal",number)
        else -> return null
    }
    if(video.isEmpty() || video==id) return target
    if(film || !video.startsWith("$id:")) return null
    val ep=Regex("([1-9][0-9]{0,4}):([1-9][0-9]{0,5})").matchEntire(video.removePrefix("$id:")) ?: return null
    val season=ep.groupValues[1].toInt()
    val episode=ep.groupValues[2].toInt()
    if(season>10000 || episode>100000) return null
    return target.copy(episodeHint="Season $season · Episode $episode")
}

internal val screenApps=listOf("TasteLog only","Harbor","Stremio","Stremio Web")
internal fun screenDetailUrl(work: JSONObject, app: String): String? {
    val type=work.optString("type")
    if(type !in listOf("movies","tv","anime")) return null
    val kind=if(type=="movies") "movie" else "series"
    val provider=work.optString("provider")
    val number=work.optString("providerId")
    val imdb=Regex("""https://www\.imdb\.com/title/(tt[0-9]{7,10})/?""").matchEntire(work.optString("sourceUrl"))
    val id=when {
        imdb!=null -> imdb.groupValues[1]
        !catalogId.matches(number) -> return null
        type=="anime" && provider=="mal" -> "mal%3A$number"
        type=="movies" && provider=="tmdb" -> "tmdb%3Amovie%3A$number"
        type=="tv" && provider=="tmdb" -> "tmdb%3Atv%3A$number"
        else -> return null
    }
    val prefix=when(app) {
        "Harbor" -> "harbor://"
        "Stremio" -> "stremio:///"
        "Stremio Web" -> "https://web.stremio.com/#/"
        else -> return null
    }
    return prefix+"detail/$kind/$id"
}

@Composable internal fun OpenScreenTitle(t: Title, app: String) {
    if(t.type !in listOf("movies","tv","anime") || app==screenApps.first()) return
    val context=LocalContext.current
    val url=remember(t.originalWork,app) { screenDetailUrl(JSONObject(t.originalWork),app) }
    var failed by remember(url) { mutableStateOf(false) }
    if(url!=null) OutlinedButton(onClick={
        failed=runCatching { context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)) }.isFailure
    },modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) { Text("Open in $app") }
    if(failed || url==null) Text("Search for “"+t.title+"” in "+app+".",color=Soft)
}
