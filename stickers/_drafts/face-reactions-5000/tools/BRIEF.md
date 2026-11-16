# Brief: 5,000 new face reactions (R701–R5700, packs F29–F228)

Work directory: /tmp/claude-0/-home-user-bilingualexecutive/021c4b95-06e5-5d87-b734-ea1c6cb7428a/scratchpad/v10k
(Below, `$V` means this directory.)

## Who the stickers star
Amr Elharony is an Egyptian banking and fintech executive in Cairo, author of *The Bilingual Executive: How to Build the Agile Bank and Survive the Fintech Tsunami*. DBA, PMP, SAFe Scrum Master, Product Owner, summit moderator, lifelong learner. The vibe is warm, witty and very Egyptian: never mean, political or religiously edgy.

Every sticker in this set is a **face reaction**: Amr's head and shoulders only, as a 3D cartoon caricature (olive-green blazer collar over a white open-collar shirt), one big readable expression, a short caption added later. These are the stickers people send in almost every chat, so they must be **things people actually send**.

## The library so far (5,000 stickers): read before writing
- `$V/existing_packs_all.md`: all 200 existing packs. F1–F28 are the earlier face packs (pure emotions, then situation faces). Do not recreate any existing pack's theme; a new pack must be a clearly different slice.
- `$V/existing_all.tsv`: all 5,000 existing captions (id, caption, franco, meaning). **None may be reused**, and neither may a filler-padded variant (adding والله / بقى / أوي / يا عم / طب / كده to an old caption). Grep it before you commit to a caption.
- `$V/FACE_RUBRIC.md`: **THE TEST every caption must pass** (sense, natural, sendable, short, clean form) plus the face rules. Read it fully. The previous round failed this test on 68% of captions, mostly in topic packs where captions became scene descriptions or translated English. Write reactions, not descriptions.

## What a good new pack looks like
A pack is 25 face stickers around one **reaction family** that people really send: an emotion nuance, a kind of reply, a stock-phrase family, a chat moment. Its captions are short, everyday Cairene lines (mostly 1–3 words, at most 4), each a different face and a different use.
- At least 70% of the 200 packs must be pure reaction / reply / phrase-family packs.
- At most 30% may be life-domain packs (money, work, food, family, football, weather, travel, study, tech, occasions, banking/agile), and even there every caption must be a reaction line said with a face, not a topic label.
- At most 8 packs may be `long_ok` (real proverbs and set idioms up to 8 words). Everything else is max 4 words.
- English or Franco only where Egyptians really mix them in (أوكي، سوري، ميتنج، ديدلاين، بليز، يس). One or two Franco-mix packs are fine.

## Hard rules
1. No written text in images, no real people besides Amr, no other people at all in a face sticker, no celebrities, films, shows or characters named.
2. No song lyrics, and no lines famous mainly as a quote from a specific film, play or series. Everyday phrases are fine.
3. No brands or logos. No politics or sectarian jokes. Religious phrases only sincere and warm (duas, الحمد لله), never the punchline. No alcohol, smoking or shisha. Nothing sexual. Don't mock any region, dialect, profession or body type.
4. Every caption must pass THE TEST in `$V/FACE_RUBRIC.md`. When in doubt, leave it out.
