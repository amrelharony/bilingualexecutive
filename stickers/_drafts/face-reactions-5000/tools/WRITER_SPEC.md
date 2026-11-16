# Writer spec: the 5,000 new face reactions (R701–R5700, packs F29–F228)

Work directory: /tmp/claude-0/-home-user-bilingualexecutive/021c4b95-06e5-5d87-b734-ea1c6cb7428a/scratchpad/v10k (`$V` below).

Read first: `$V/BRIEF.md` (who, what, hard rules), `$V/FACE_RUBRIC.md` (THE TEST and the face rules), and your packs in `$V/plan.json` (brief, faces, avoid, long_ok, seeds). Grep `$V/existing_all.tsv` (5,000 existing captions) before committing to a caption.

## How IDs map to packs
Pack F29 is R701–R725, F30 is R726–R750. In general, pack Fn covers R(701 + (n−29)×25) to that number + 24.

## Output format (follow exactly)
Write ONLY your assigned packs to your output file:

```
### F29 · <Arabic pack name from plan> · <English pack name from plan>

> Tray: R7xx · <one-line description of the pack>

| # | Caption | Franco | Meaning | Emoji | Keywords | Face prompt |
|---|---|---|---|---|---|---|
| R701 | أيوه كده | Aywa keda | That's more like it | 😎 👍 | أيوه كده, aywa keda, برافو, bravo, yes | Satisfied slow nod, eyebrows raised, lips pushed out in approval, one finger pointing at the viewer |
```

- One blank line between packs. No other headings or prose.
- Each pack has EXACTLY 25 rows, IDs contiguous. Seven columns. Never put "|" inside a cell.
- **Caption:** must pass THE TEST. Real Cairene, 1–3 words ideally, max 4 (max 8 only in `long_ok` packs, and only for real proverbs/idioms). One plain utterance: no `/ = ( ) :`, no `..` two-parters, no digits, no emoji. Use the plan's seeds first when they fit; you may replace a seed you think is weak.
- **Franco:** Arabizi as in earlier sets: 2 = ء/ق, 3 = ع, 7 = ح, kh = خ, gh = غ, sh = ش (e.g. "Ya salam", "Ma3lesh", "7abibi", "2eshta"). English captions repeat the English.
- **Meaning:** short English gloss, 2–8 words: what it means and when you send it.
- **Emoji** (WhatsApp search tag): 1–3 standard emojis separated by single spaces, best match first. No flags, letters or digits.
- **Keywords** (Telegram search): 3–8 search words separated by ", ", total ≤ 64 characters. Mix the Arabic word people would type (no diacritics), the Franco spelling and an English word. Search words, not the whole caption.
- **Face prompt:** 10–28 words, no "Face." prefix, describing only the face: eyes, brows, mouth, head angle, gaze, hands near the face, at most one small prop near the face, small cartoon effects (tears, sweat drop, steam, hearts, sparkles, ? !). Don't use pronouns ("one hand on the cheek", not "his hand"). Never: other people or hands, body below the shoulders, standing/sitting/walking, text, letters, numbers, logos, screens with readable content, signs.

## Quality bar
- Every caption must be something a real Egyptian would send as a reaction. No filler. If you're unsure whether an expression is natural or what it means, don't use it.
- Inside a pack: 25 different uses and 25 different faces. Vary eyes, mouth, brows, head angle, gaze and gestures; no two prompts that would draw the same face.
- No near-paraphrases of an existing caption or of another caption in your file (the checker catches exact and filler-padded repeats; you must catch paraphrases).

## Checker
Run this, fix everything it reports, and re-run until it prints `OK`:

```
python3 -I $V/check_face.py <your file> --packs F<first>-F<last>
```

It also flags collisions with other writers' files already in `$V/parts/`. If it flags yours, change YOUR caption.

Do NOT git commit or push. Do not touch any file except your own output file.
