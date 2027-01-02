package app.tastelog.mobile

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class PhoneReviewTest {
    @Test fun reviewScreenLinksAndOnlyForwardValidatedCatalogIds() {
        val episode=SharedTitle("tv","imdb","tt1234567",episodeHint="Season 1 · Episode 4")
        for(base in listOf("stremio:///","stremio://","harbor://","https://web.stremio.com/#/"))
            assertEquals(episode,parseShare(base+"detail/series/tt1234567/tt1234567%3A1%3A4"))
        assertEquals(SharedTitle("anime","mal","44"),parseShare("harbor://detail/series/mal%3A44"))
        for(link in listOf("stremio:///detail/movie/mal:1","harbor://detail/series/tt1234567/tt8888888:1:2",
            "https://web.stremio.com.bad/#/detail/movie/tt1234567","stremio://detail/movie/tt1234567?token=x",
            "harbor://detail/movie/tt1234567%2Ffoo","stremio:///detail/series/tt1234567/tt1234567:1:999999"))
            assertNull(parseShare(link))
        val work=manualWork("manual:film","movies","Paper Tides",null,"")
        assertNull(screenDetailUrl(work,"Stremio"))
        work.put("sourceUrl","https://www.imdb.com/title/tt1234567/")
        assertEquals("stremio:///detail/movie/tt1234567",screenDetailUrl(work,"Stremio"))
        assertEquals("harbor://detail/movie/tt1234567",screenDetailUrl(work,"Harbor"))
        assertNull(screenDetailUrl(work,"TasteLog only"))
        assertEquals("Paper Tides",quickMatch(listOf(quickTitle(work)),"movies","tt1234567")?.title)
        val query=QuickQuery("movies",lookup="imdb" to "tt1234567")
        val body=JSONObject().put("work",work.put("id","tmdb:movie:55").put("provider","tmdb").put("providerId","55"))
        assertEquals("Paper Tides",query.titles(body,"local").single().title)
        work.put("sourceUrl","https://www.imdb.com/title/tt9876543/")
        assertTrue(query.titles(body,"local").isEmpty())
    }

    private val library = parseLibrary(Demo().snapshot())
    private val first = library.titles.first()

    @Test fun activeCollectionTakesPrecedenceOverRecentAndHiddenCollections() {
        val enabled = listOf("movies", "games", "tv")
        assertEquals("games",initialCategory(enabled,"games","movies"))
        assertEquals("tv",initialCategory(enabled,"","tv"))
        assertEquals("movies",initialCategory(enabled,"books","music"))
        assertEquals("",initialCategory(emptyList(),"movies","tv"))
    }

    @Test fun shareRetainsOnlyTypedIdsAndRequiresOneCleanHttpsLink() {
        val paths = mapOf("www.themoviedb.org/movie/91-sample" to "movies",
            "themoviedb.org/tv/10" to "tv","myanimelist.net/anime/33/Example" to "anime",
            "myanimelist.net/manga/34" to "comics","openlibrary.org/books/OL123M" to "books",
            "musicbrainz.org/recording/11111111-2222-4333-8444-555555555555" to "music")
        paths.forEach { (path,type) ->
            val target = parseShare("https://$path/")!!
            assertEquals(type,target.type)
            assertEquals("",target.query)
            QuickQuery(type,lookup=target.provider to target.id)
            for (other in listOf("https://$path?source=shelf","https://$path#token",
                "http://$path","https://user@$path","https://$path https://$path")) assertNull(parseShare(other))
        }
        assertNull(parseShare("https://themoviedb.org.example.com/movie/2"))
        val game = parseShare("https://www.igdb.com/games/the-winter-orchard")!!
        assertEquals("games",game.type)
        assertEquals("the winter orchard",game.query)
        assertEquals("",game.id)
        assertNull(parseShare("https://openlibrary.org/books/OL1M/extra"))
    }

    @Test fun favoritingOnlyTouchesTheIntendedRank() {
        val demo = Demo()
        val t = library.titles.last { it.type == "movies" && it.favorite == null }
        val cmd = favoriteCommand(library,t)
        assertEquals(1,cmd.getJSONObject("patch").length())
        demo.save(cmd)
        val after = parseLibrary(demo.snapshot())
        val starred = after.titles.first { it.id==t.id }
        assertNotNull(starred.favorite)
        assertEquals(t.liked,starred.liked)
        assertEquals(t.visibility,starred.visibility)
        assertEquals(t.notes,starred.notes)
        demo.save(favoriteCommand(after,starred))
        assertNull(parseLibrary(demo.snapshot()).titles.first{it.id==t.id}.favorite)
    }

    @Test fun listChangePreservesOrderCaptionsAndPrivacy() {
        val ids = listOf("demo:2","demo:3")
        val list = Shelf("list:1","Sample","Original",ids,"private",true,mapOf("demo:3" to "Keep"))
        val changed = membershipCommand(list,first).getJSONObject("list")
        assertEquals(ids+first.id, (0..2).map { changed.getJSONArray("workIds").getString(it) })
        assertEquals("Keep",changed.getJSONArray("captions").getJSONObject(0).getString("text"))
        assertTrue(changed.getBoolean("ranked"))
        assertEquals("private",changed.getString("visibility"))
        val removed = membershipCommand(list,first.copy(id="demo:3")).getJSONObject("list")
        assertEquals(1,removed.getJSONArray("workIds").length())
        assertEquals(0,removed.getJSONArray("captions").length())
    }

    @Test fun relatedUsesVisibleRecordsOnlyAndNeverRecommendsTheSameTitle() {
        val best = first.copy(id="match")
        val irrelevant = first.copy(id="other",genres=emptyList(), tags=emptyList())
        val hidden = first.copy(id="hidden",type="books")
        val filtered = library.copy(categories=listOf(first.type),titles=listOf(first,irrelevant,hidden,best))
        assertEquals(listOf("match","other"),relatedTitles(first,filtered).map { it.id })
    }

    @Test fun personalArtworkStaysOutsideTheWorkUsedForDiaryWrites() {
        val demo = Demo().snapshot()
        val prefs = demo.getJSONObject("state").getJSONObject("preferences")
        val image = "data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        prefs.getJSONObject("draft").put("photo",image)
        prefs.put("artwork",org.json.JSONArray().put(JSONObject().put("workId",first.id).put("backdrop",image)))
        val parsed = parseLibrary(demo)
        assertEquals(image,parsed.avatarImage)
        assertEquals(image,parsed.titles.first().backdrop)
        assertFalse(parsed.titles.first().originalWork.contains(image))
    }
}
