package app.tastelog.client;

import java.net.URI;
import java.util.Locale;
import java.util.regex.Pattern;

/** No userinfo, redirects, auth tokens or guessed hosts in a shared link. */
final class Links {
    private Links() {}

    private static final Pattern CATALOG = Pattern.compile(
        "https://(?:(?:www\\.)?themoviedb\\.org/(movie|tv)/[1-9]\\d{0,9}(?:-[\\w-]+)?"
        + "|myanimelist\\.net/(anime|manga)/[1-9]\\d{0,9}(?:/[\\w-]+)?"
        + "|openlibrary\\.org/books/OL\\d{1,14}M"
        + "|musicbrainz\\.org/(release|recording|release-group|artist)/"
        + "[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[1-8][a-fA-F0-9]{3}-[89aAbB][a-fA-F0-9]{3}-[a-fA-F0-9]{12})/?");

    static boolean catalog(String text) {
        return text != null && text.length() <= 1500 && CATALOG.matcher(text).matches();
    }

    static String origin(String input) {
        if (input == null || input.length() > 320) return null;
        try {
            URI uri = URI.create(input);
            String host = uri.getHost();
            int port = uri.getPort();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null ||
                uri.getRawUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null ||
                !("".equals(uri.getRawPath()) || "/".equals(uri.getRawPath())) ||
                port == 0 || port > 65535 || host.endsWith(".") || host.contains("%")) return null;
            String authority = host + (port == -1 ? "" : ":" + port);
            if (!authority.equals(uri.getRawAuthority())) return null;
            return "https://" + host.toLowerCase(Locale.ROOT) +
                (port == -1 || port == 443 ? "" : ":" + port);
        } catch (IllegalArgumentException malformed) {
            return null;
        }
    }

    static boolean scriptsAllowed(String site, String trustedOrigin) {
        return site != null && site.equals(origin(site)) && site.equals(trustedOrigin);
    }

    static boolean within(String origin, String target) {
        if (origin == null || target == null || !target.startsWith(origin + "/")) return false;
        for (int i=0; i<target.length(); i++) {
            char c = target.charAt(i);
            if (c == '\\' || c <= 0x20 || c == 0x7f) return false;
        }
        return true;
    }

    static boolean harbor(String target) {
        return target != null && target.length() <= 2500 &&
            (target.matches("(?:harbor://|stremio:///?)detail/(?:movie|series)/(?:tt\\d{7,10}|(?:mal|tmdb%3A(?:tv|movie))%3A[1-9]\\d{0,9})")
            || target.matches("tastelog-harbor://watchlist/v1\\?type=(movie|series)&id=(?:tt\\d{7,10}|(?:mal|tmdb%3A(?:tv|movie))%3A[1-9]\\d{0,9})&name=[a-zA-Z0-9*._%+\\-]+"));
    }
}
