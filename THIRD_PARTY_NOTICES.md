# Third-party notices

The Android source uses Kotlin, AndroidX, Jetpack Compose, Material icons, Kotlin coroutines, Coil and OkHttp. Their notices and licenses are separate from the application license. Before distributing binaries, review the resolved Android dependency graph and include applicable notices with the package. The offline benchmark generates its own images. Harbor and Octo are independent projects. The optional handoff code and fictional report fixture do not bundle those applications.

The MIT license covers the application code and original test artwork. It does not cover provider trademarks, third-party metadata/posters, or dependency licenses.

- `public/trakt-logo-dark.svg` is Trakt attribution artwork. Trakt is a third-party service and retains its branding rights. It is not relicensed under MIT.
- TMDB, MyAnimeList, IGDB, Twitch, and Trakt retain rights to their services and content. API access requires your own settings and compliance with their terms. Keep in-app provider credits when using their data.
- Dependency packages retain their own licenses and notices distributed in npm packages. The lockfile records the resolved versions. Next.js/React, Supabase clients, Radix, Zod, and development tools are separate upstream projects.
- `public/library/test-poster.svg` is original placeholder artwork used by automated tests. The current screenshots and recordings use fictional private samples and the built-in illustrations. The recorder blocks external image requests. Older revisions of the demo used TMDB and IGDB images, which remain outside the MIT license.
- Open Library and MusicBrainz are optional catalog sources. Their names and any metadata, images or links retrieved through them remain subject to the relevant provider and rightsholder terms. Review [provider boundaries](docs/provider-review.md) before enabling a service or redistributing media.
