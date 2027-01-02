package app.tastelog.client;

import org.junit.Test;
import static org.junit.Assert.*;

public class LinksTest {
    @Test public void scriptPermissionIsOptInAndBoundToOneValidatedServer() {
        String site = "https://shelf.example";
        assertFalse(Links.scriptsAllowed(site, null));
        assertFalse(Links.scriptsAllowed(site, site + ":8443"));
        assertFalse(Links.scriptsAllowed(site, "https://other.example"));
        assertFalse(Links.scriptsAllowed("http://shelf.example", "http://shelf.example"));
        assertTrue(Links.scriptsAllowed(site, site));
    }

    @Test public void exportsRequireTheExactOwnerEndpoint() {
        String site = "https://shelf.example";
        String endpoint = site + "/api/library/export";
        assertTrue(Export.accepts(site, endpoint));
        assertTrue(Export.accepts(site, endpoint+"?format=csv"));
        assertFalse(Export.accepts(site, endpoint+"?redirect=https://another.example"));
        assertFalse(Export.accepts(site, "https://another.example/api/library/export"));
        assertFalse(Export.accepts(null, endpoint));
    }

    @Test public void acceptsOnlySecureOrigins() {
        assertEquals("https://shelf.example", Links.origin("HTTPS://SHELF.example:443/"));
        assertEquals("https://shelf.example:9443", Links.origin("https://shelf.example:9443"));
        for (String bad : new String[] {null, "", "https://", "https://example.org/path",
                "https://user:pass@example.org", "http://localhost:3211", "https://example.org?key=a",
                "https://example.org#", "https://shelf.example:0", "https://shelf.example:123456",
                "https://shelf.example:", "https://shelf.example\\@evil.example"}) {
            assertNull(bad, Links.origin(bad));
        }
    }

    @Test public void confinesNavigationToTheChosenServer() {
        String site = "https://shelf.example";
        assertTrue(Links.within(site, site+"/admin/library?view=collection"));
        for (String target : new String[]{site+"@other.example/", site+".other.example/", site+":8080/",
                site+"/\n", site+"/\\other.example", "intent://shelf.example/", "javascript:alert(1)",
                "file:///storage", "data:text/html,example"}) assertFalse(Links.within(site, target));
    }

    @Test public void acceptsOneDirectCatalogPage() {
        for (String link : new String[]{"https://www.themoviedb.org/movie/12-fiction",
                "https://myanimelist.net/anime/24", "https://openlibrary.org/books/OL12M",
                "https://musicbrainz.org/artist/11111111-1111-4111-8111-111111111111"}) {
            assertTrue(Links.catalog(link));
            assertFalse(Links.catalog(link+"?token=x"));
            assertFalse(Links.catalog(link+"\n"+link));
        }
        assertFalse(Links.catalog("https://openlibrary.org.fake.example/books/OL12M"));
    }

    @Test public void narrowExternalHandoffsOnly() {
        assertTrue(Links.harbor("harbor://detail/movie/tt1234567"));
        assertTrue(Links.harbor("stremio://detail/series/tmdb%3Atv%3A55"));
        assertTrue(Links.harbor("tastelog-harbor://watchlist/v1?type=movie&id=tt1234567&name=Winter+Tide"));
        assertFalse(Links.harbor("harbor://install/other"));
        assertFalse(Links.harbor("harbor://detail/movie/tt1234567?token=bad"));
        assertFalse(Links.harbor("tastelog-harbor://watchlist/v1?type=movie&id=tt1234567&name=Winter&callback=x"));
    }
}
