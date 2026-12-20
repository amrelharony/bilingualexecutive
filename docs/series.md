# The Bilingual Executive series

The root welcome screen is the series bookshelf. The original companion is still available at `?section=ebook`. Existing section, tool and Amr links use the original app. To return to the shelf from that app, use `?welcome=1`.

Book 2 lives under `human-ai/`. The reader uses `?chapter=1` through `?chapter=13`, plus `?extra=02` for the introduction and additional sections in EPUB order. Use `?view=tools` or `?view=academy` with or without a chapter number. Each worksheet in tools.js corresponds to the same numbered chapter. The reader position, type size, saved cards and explicitly saved worksheet drafts stay on this browser profile. The book requires no VIP or account access.

## Working with Book 2

Readers can start with `?trailer=1` or use Watch trailer on the book page. The player uses the approved Book 2 intro from R2. The new reader, chapter tools and Academy share one Amr controller. A tap opens chat. Quick actions, flashcard hints, quiz comparisons and result explanations run locally. For typed questions, the book service receives the question and public reading context. A failed request falls back to local guidance. Tilt requires opt-in per page. Use `?chapter=1&check=amr` on an HTTPS phone browser to check scrolling, tapping and tilt.

Radar lets readers diagnose a scenario, pin a result for this visit, change inputs and compare. Forge builds reviewable documents with steps, assumptions and checks. The five pairs are reach → agreement, queue → rota, release → evidence, exit → exit and value → memo. Use `?view=radar&app=queue` or `?view=forge&app=rota` for direct links. Transfers use a one-time session entry within the same tab. Explicitly saving in Forge replaces its prior browser draft. Clearing a worksheet removes its draft and comparison. Saved chapter-tool comparisons retain up to two distinct sets of numeric indicators in this browser. Examples are excluded.

## Updating the publication

1. Keep the approved digital cover at `human-ai/cover.jpg` and the approved chapter PDFs at `human-ai/chapters/01.pdf` through `13.pdf`.
2. Run `python scripts/import-human-ai.py --full-epub path/to/approved.epub` with PyMuPDF installed. This installs the supplied EPUB unchanged, generates reflowable web chapters and separate chapter EPUBs, and checks the print layout. Without that flag the complete book stays untouched.
3. Run `python scripts/import-human-ai-extras.py human-ai/leading-human-ai-teams.epub` to generate the other sections and their index.
4. Run `python scripts/import-human-ai-academy.py "path/to/Leading Human AI Teams"` after reviewing the source HTML exercises. This imports the standalone briefings and flashcards. Verify the generated material before publishing.
5. The public URLs for videos, audio discussions, slide decks, illustrated stories, infographics and mind maps are in `human-ai/media.js`. Absent resources are null. Bulk media belongs in the Book 2 prefix on R2. Publish only approved files. Keep API credentials out of this repository.
6. Run `npm run build`, `node scripts/build-welcome.mjs`, `node .github/scripts/validate.mjs` and `node --test scripts/test-human-ai-*.mjs scripts/test-amr-human-ai-*.mjs`. Check the complete EPUB and individual chapter downloads with EPUBCheck. Preview the original companion, reader, a tool and Academy at phone and desktop widths.

The Amazon purchase link for Book 1 belongs to that book. Book 2 uses the free EPUB until a separate Amazon listing is supplied.
