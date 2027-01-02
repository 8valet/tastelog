package app.tastelog.mobile

import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class QuickCatalogTest {
    private val origin = "https://fixture.invalid"
    private val localId = "manual:fiction"
    private val mbid = "0dbf38cc-acda-4d84-af59-cfadfe6b5b07"

    @Test fun onlyTypedParametersReachTheOwnerCatalog() {
        val text = "Sky & Night? #1 / q=two"
        for (type in mediaTypes) {
            val url = (origin + QuickQuery(type,text).path(origin)).toHttpUrl()
            assertEquals(if (type=="music") "/api/library/music" else "/api/library/catalog",url.encodedPath)
            assertEquals(2,url.querySize)
            assertEquals(text,url.queryParameter("q"))
            if (type=="music") assertEquals("release-group",url.queryParameter("entity"))
            else assertEquals(type,url.queryParameter("type"))
        }
        assertThrows(IllegalArgumentException::class.java) { QuickQuery("tv",lookup="mal" to "51") }
        assertThrows(IllegalArgumentException::class.java) { QuickQuery("games",lookup="igdb" to "51&other=2") }
        assertThrows(IllegalArgumentException::class.java) { QuickQuery("books",lookup="openlibrary" to "../books") }
        assertThrows(IllegalArgumentException::class.java) { QuickQuery("music",lookup="musicbrainz" to "other/$mbid") }
    }

    @Test fun realWorkShapesRespectProviderIdentityAndPreserveDetails() {
        val types = mapOf("movies" to "tmdb:movie", "tv" to "tmdb:tv", "games" to "igdb:game",
            "anime" to "mal:anime", "comics" to "mal:manga")
        for ((type,prefix) in types) {
            val provider = prefix.substringBefore(':')
            val work = manualWork("$prefix:45",type,"Midnight on the River",2023,"")
                .put("provider",provider).put("providerId","45").put("summary","A fictional entry")
            val result = QuickQuery(type,"river").titles(jsonObject("works" to JSONArray().put(work)),localId).single()
            val query = QuickQuery(type, lookup = provider to "45")
            assertEquals("45",(origin+query.path(origin)).toHttpUrl().queryParameter("id"))
            assertEquals(result,query.titles(jsonObject("work" to work),localId).single())
            assertTrue(QuickQuery(type,lookup=provider to "99").titles(jsonObject("work" to work),localId).isEmpty())
            val demo = Demo()
            val input = quickCommand(parseLibrary(demo.snapshot()),JSONObject(result.originalWork),"wishlist")
            demo.save(input)
            val updated = parseLibrary(demo.snapshot())
            val saved = updated.titles.single { it.id==result.id }
            assertEquals("wishlist",saved.status)
            assertEquals("private",saved.visibility)
            assertEquals("A fictional entry",saved.summary)
            assertThrows(IllegalArgumentException::class.java) {
                quickCommand(updated,JSONObject(result.originalWork),"completed")
            }
        }
    }

    @Test fun editionsPreserveBibliographicIdentityWithoutReusingARecordId() {
        val row = jsonObject("title" to "Amber June", "publisher" to "Fiction House",
            "authors" to JSONArray().put("Lin Vale"),
            "openLibrary" to jsonObject("work" to "OL99W","edition" to "OL25M"))
        val books = jsonObject("editions" to JSONArray().put(row))
        val lookup = QuickQuery("books",lookup="openlibrary" to "OL25M")
        val hit = lookup.titles(books,localId).single()
        assertEquals(localId,hit.id)
        assertEquals("Lin Vale",hit.creator)
        val work = JSONObject(hit.originalWork).put("format","Ebook")
        assertEquals("Fiction House",work.getJSONObject("book").getString("publisher"))
        val demo = Demo()
        demo.save(quickCommand(parseLibrary(demo.snapshot()),work,"active"))
        val after = parseLibrary(demo.snapshot())
        val next = lookup.titles(books,"manual:another").single()
        val existing = quickExisting(after,next)!!
        assertEquals(localId,existing.id)
        assertEquals("percent",existing.readingUnit)
        assertTrue(QuickQuery("books", lookup="openlibrary" to "OL26M").titles(books,localId).isEmpty())
    }

    @Test fun musicSearchKeepsCreditsAndChecksSharedEntityAndUuid() {
        for (entity in musicKinds.keys) {
            val query = QuickQuery("music",lookup="musicbrainz" to "$entity/$mbid")
            val url = (origin+query.path(origin)).toHttpUrl()
            assertEquals(entity,url.queryParameter("entity"))
            assertTrue(url.queryParameter("q")!!.endsWith(mbid))
            val hit = jsonObject("link" to jsonObject("entity" to entity,"id" to mbid),
                "title" to "The Unseen Hour", "credits" to JSONArray().put("Aster Hill").put("Vale"),
                "date" to "2022-01-04")
            val results = jsonObject("matches" to JSONArray().put(hit))
            val title = query.titles(results,localId).single()
            assertEquals(if (entity=="artist") "" else "Aster Hill, Vale",title.creator)
            assertEquals(2022,title.year)
            assertEquals(when(entity) { "artist" -> "artist"; "recording" -> "track"; else -> "album" },title.musicKind)
            val other = QuickQuery("music",lookup="musicbrainz" to "$entity/${mbid.dropLast(1)}9")
            assertTrue(other.titles(results,localId).isEmpty())
        }
    }

    @Test fun demoCanSearchAndSaveInAllCategoriesWithoutAConnection() {
        val demo = Demo()
        for (type in mediaTypes) {
            val title = QuickQuery(type,"night").demo("manual:$type").first()
            assertTrue(title.poster.isBlank())
            val library = parseLibrary(demo.snapshot())
            demo.save(quickCommand(library,JSONObject(title.originalWork),"backlog"))
            assertEquals("private",parseLibrary(demo.snapshot()).titles.single { it.id==title.id }.visibility)
        }
    }

    @Test fun disabledCategoriesAndHistoryCannotBeOverwritten() {
        val original = parseLibrary(Demo().snapshot())
        val movie = QuickQuery("movies","Night").demo(localId).single()
        val work = JSONObject(movie.originalWork)
        val archived = original.copy(historyOnly = listOf(movie.copy(historical=true)))
        val hidden = original.copy(categories = listOf("games"))
        assertTrue(quickExisting(archived,movie)!!.historical)
        assertThrows(IllegalArgumentException::class.java) { quickCommand(archived,work,"active") }
        assertThrows(IllegalArgumentException::class.java) { quickCommand(hidden,work,"active") }
    }
}
