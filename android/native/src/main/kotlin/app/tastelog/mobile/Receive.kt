package app.tastelog.mobile

import android.content.Intent
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import java.net.URI

internal data class SharedTitle(val type: String, val provider: String, val id: String, val query: String = "", val episodeHint: String = "")

internal fun initialCategory(visible: List<String>, selected: String, recent: String?): String =
    selected.takeIf { it in visible } ?: recent?.takeIf { it in visible } ?: visible.firstOrNull().orEmpty()

// Keep only a category and typed catalog ID. Never load a shared URL or keep the raw text.
internal fun parseShare(raw: String): SharedTitle? {
    if (raw.length !in 1..1500) return null
    screenShare(raw.trim())?.let { return it }
    val uri = runCatching { URI(raw.trim()) }.getOrNull() ?: return null
    if (uri.scheme != "https" || uri.rawAuthority != uri.host || uri.host == null ||
        uri.rawQuery != null || uri.rawFragment != null) return null
    val path = uri.rawPath.removeSuffix("/")
    return when (uri.host) {
        "www.themoviedb.org", "themoviedb.org" -> {
            val hit = Regex("/(movie|tv)/([1-9][0-9]{0,9})(?:-[a-zA-Z0-9_-]+)?").matchEntire(path) ?: return null
            SharedTitle(if (hit.groupValues[1]=="movie") "movies" else "tv", "tmdb", hit.groupValues[2])
        }
        "myanimelist.net" -> {
            val hit = Regex("/(anime|manga)/([1-9][0-9]{0,9})(?:/[a-zA-Z0-9_-]+)?").matchEntire(path) ?: return null
            SharedTitle(if (hit.groupValues[1]=="anime") "anime" else "comics", "mal", hit.groupValues[2])
        }
        "openlibrary.org" -> {
            val hit = Regex("/books/(OL[0-9]{1,14}M)").matchEntire(path) ?: return null
            SharedTitle("books","openlibrary",hit.groupValues[1])
        }
        "www.igdb.com", "igdb.com" -> {
            // Public IGDB URLs have slugs, not stable numeric IDs. Pre-fill a search only.
            val hit = Regex("/games/([a-z0-9][a-z0-9-]{1,159})").matchEntire(path) ?: return null
            val term = hit.groupValues[1].replace(Regex("-+"), " ").trim()
            if (term.length < 2) return null
            SharedTitle("games","igdb","",term)
        }
        "musicbrainz.org" -> {
            val mb = Regex("/(release|recording|release-group|artist)/[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[1-8][a-fA-F0-9]{3}-[89aAbB][a-fA-F0-9]{3}-[a-fA-F0-9]{12}")
            if (!mb.matches(path)) return null
            SharedTitle("music","musicbrainz",path.drop(1).lowercase())
        }
        else -> null
    }
}

internal fun receiveShare(vm: Session, intent: Intent) {
    if (intent.action != Intent.ACTION_SEND) return
    val target = runCatching {
        if (intent.type != "text/plain" || intent.data != null || intent.hasExtra(Intent.EXTRA_STREAM)) null
        else intent.getStringExtra(Intent.EXTRA_TEXT)?.let(::parseShare)
    }.getOrNull()
    vm.receive(target ?: SharedTitle("","",""))
}

@Composable internal fun SharePrompt(vm: Session, lib: Library) {
    val share = vm.received ?: return
    if(vm.editor != null || vm.busy) return
    val enabled = share.type in lib.categories && !vm.blocked
    val label = when (share.provider) {
        "imdb" -> "IMDb"
        "tmdb" -> "TMDB"
        "mal" -> "MyAnimeList"
        "openlibrary" -> "Open Library"
        "igdb" -> "IGDB"
        "musicbrainz" -> "MusicBrainz"
        else -> ""
    }
    AlertDialog(onDismissRequest={ vm.receive(null) },
        title={ Text(if (enabled) "Review shared link" else "Can’t add this link") },
        text={ Text(when {
            label.isEmpty() -> "Share one direct title link from Harbor, Stremio, TMDB, MyAnimeList, IGDB, Open Library or MusicBrainz, without extra text or tracking parameters."
            vm.blocked -> "Refresh your library before sharing this link again."
            !enabled -> "Enable ${categoryName(share.type)} in your library before adding this title."
            else -> "${categoryName(share.type)} · $label\n${share.id.ifEmpty { share.query }}\n\n" +
                (if (share.episodeHint.isEmpty()) "" else share.episodeHint+" · No progress will be logged.\n\n") +
                (if (vm.preview) "Demo mode stays offline. You can try a sample or add the title manually."
                 else "Check the match in Quick Add before saving it privately.")
        }) },
        dismissButton={ if(share.provider=="imdb" && share.type in listOf("tv","anime") && "anime" in lib.categories && "tv" in lib.categories) {
            val other=if(share.type=="tv") "anime" else "tv"
            TextButton({vm.receive(share.copy(type=other))}) { Text("Use "+categoryName(other)) }
        }
        TextButton({ vm.receive(null) }) { Text(if(enabled) "Cancel" else "Close") } },
        confirmButton={ if(enabled) Button(vm::reviewReceived) { Text("Open Quick Add") } })
}
