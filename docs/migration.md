# Bring your collection into TasteLog

Choose **Import a collection** on the welcome screen, or **Settings → Data and backups → Migration center**. If the library already has titles, download a complete JSON backup first.

## Prepare a file

Use UTF-8 CSV with a header row or uncompressed MyAnimeList XML. Keep each file within 2 MB and 5,000 entries. Extract the individual files from ZIP or gzip archives first. Try a small selection to confirm the category and ratings.

| Source | How it is read |
| --- | --- |
| Letterboxd | A Letterboxd URI or Watched Date column selects Movies. Only Watched Date creates a diary entry. A list date by itself is ignored. For a title without a status or watched date the default is Backlog. |
| Goodreads | Exclusive Shelf selects Books. Include Author. Read, currently-reading, to-read and did-not-finish map to the matching statuses. Date Read becomes a completion. Imported editions start as print. Valid ISBNs, publisher names and page counts are kept when present. For custom sheets choose Books before mapping those fields. If a supplied ISBN fails its check digit, fix the value or skip that column. |
| MyAnimeList | Choose the exported anime or manga XML. Scores use half the original points. Progress is episodes or chapters. Personal fields are skipped. |
| Other CSV | Select the category before loading. Choose **Map CSV columns**, map Title and any optional fields, choose a score scale and select **Preview mapped rows**. Compatible game and TV spreadsheets use this path. There is no direct Backloggd or Serializd account connection. |

The following fictional game file uses custom column names.

```csv
Game,Released,Score,Collection
"North, Again",2021,9,Playing
The Orchard,2020,0,Backlog
```

Choose Games, then map Game to Title, Released to Year, Score to Rating and Collection to Status. Use **Out of 10**. The first row should show 4½ stars and active progress. Zero means unrated.

- Use half steps for scores out of five and whole points for scores out of ten. Choose each column only once. Unmapped columns are skipped.
- Recognized internal statuses are `backlog`, `wishlist`, `active`, `completed`, `paused` and `dropped`. Review unfamiliar values in the spreadsheet.
- Books need an author and music albums need an artist. Use Creator for either. Map dates only for film watches and book completions in YYYY-MM-DD form. Map Progress for episodes of anime or TV shows and chapters of comics.
- A dated review becomes a private diary entry. Other reviews become private notes. CSV files cannot restore all TasteLog metadata, artwork, ordered lists or sharing settings. Use a complete JSON backup to move an installation.

## Review and save

The browser previews the file locally. Select individual rows, a page of 25 or **Select all ready** across pages. Check the count before choosing **Import privately**. The selected rows travel to your own server as one save. If an installation limit is reached, the batch fails as a unit. Splitting a batch cannot bypass the total library size limit.

Matching titles, known aliases, removed titles and repeated rows are blocked. Reopen the same file to continue after a partial selection. Already saved titles remain blocked. For repeated watches or reads, save the title first. Enable **Match additional dates** to attach distinct dates to an unambiguous active title with the exact name, year and matching book author. When an ISBN is supplied it must also match the saved edition. Equivalent ISBN-10 and ISBN-13 forms are accepted. The original collection record stays unchanged.

The last import receipt remains available after reload. **Undo import** removes the entire last batch, including additional diary dates, until another edit is saved. Review the batch before editing artwork. If you hide a category, its imports stay private and saved. Enable it in Library settings to find them.

## Review covers

File import does not contact external catalogs. In **Review covers and metadata**, open one title and choose to search a configured catalog. That sends the search term to the provider. For a unique same-category title and year match, TasteLog can open a candidate for review. Book suggestions must also match the author and any supplied ISBN. Music suggestions require the same kind of item and a shared artist credit. Check editions, credits and artwork before confirming. All candidates require your approval. The full queue remains under **Review imported titles**.
