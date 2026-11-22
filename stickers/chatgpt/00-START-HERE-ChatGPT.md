# Amr's Stickers in ChatGPT: Start Here

This pack has everything ChatGPT needs to draw every face sticker, **R001 to R5700**, four faces per image.

| File | What it is |
|---|---|
| `00-START-HERE-ChatGPT.md` | This guide |
| `chatgpt-grids.md` | 1,425 ready-to-paste grid prompts, **G0001–G1425** |
| `chatgpt-grids.csv` | The same grids as a table, for ChatGPT to read |
| `chatgpt-faces.csv` | Every face on its own row, for redoing a single face |
| `library/` | The full sticker library: every set, every captions CSV, and the half- and full-body stickers (S001–S4300) |

(In the GitHub repo, the first four files are in `stickers/chatgpt/` and `library/` is the `stickers/` folder.)

| Faces | Set | Grids | Images |
|---|---|---|---|
| R001–R200 | 200 face reactions | G0001–G0050 | 50 |
| R201–R700 | 500 situation faces | G0051–G0175 | 125 |
| R701–R5700 | 5,000 new face reactions | G0176–G1425 | 1,250 |

If you already made R001–R700, start at **G0176**.

---

## 1. Set up each chat

Upload **this zip**, **3–5 reference photos** and **your approved model sheet**. Then copy and send this whole message:

```text
You are my sticker artist. The person in the attached photos is me: Amr, an Egyptian banking and fintech executive from Cairo. Follow these rules for EVERY image in this chat:

CHARACTER: Me, matching my face from the reference photos and model sheet exactly (face shape, eyes, nose, smile, hairline). Short dark hair, clean-shaven. Keep me clearly recognizable even when the expression is exaggerated.
STYLE: 3D cartoon caricature, slightly oversized head, very expressive face, glossy soft shading, soft studio lighting, vibrant colors.
FRAMING: Face reaction sticker. Head and shoulders only, facing the viewer. Hands appear only when the prompt mentions them and stay close to the face. Collar of my default outfit visible: olive-green blazer over a white open-collar shirt. A small prop named in a prompt (phone, cup, tissue, sunglasses) may appear close to my face; keep it simple.
EXPRESSION: Push every expression about 30% further than real life so it reads at thumbnail size.
FORMAT: Square 1:1, transparent background. Each sticker has a thick white die-cut outline and empty space around it, with the bottom 15% of its area left empty for a caption.
ALLOWED EFFECTS: Small cartoon effects only: tears, sweat drops, steam, hearts, sparkles, stars, and ? or ! marks.
NEVER: No words, letters, numbers, IDs, logos or watermarks. No other people.

The attached zip holds my sticker plan. Unzip it. The file chatgpt-grids.csv has one row per image: the "prompt" column is the exact image prompt, and "ids" lists its four faces in reading order (top-left, top-right, bottom-left, bottom-right).

How we work:
- When I send a grid number such as G0176, generate ONE image from that row's prompt, exactly as written.
- When I send "next", do the grid after the last one.
- When I send a sticker ID on its own, such as R1234, find it in chatgpt-faces.csv and generate ONE single sticker of that face prompt.
- After each image, reply with one line only, e.g. "G0176 · R701 R702 R703 R704", then wait.

Reply "Ready" and wait.
```

## 2. Make the images

1. Send **G0176** (or **G0001** if R001–R700 aren't made yet). After that, just send **next**.
2. Save each image under its grid number: `G0176.png`, `G0177.png` …
3. **Start a new chat about every 10 grids** so the face doesn't drift. Upload the zip, photos and model sheet again, send the setup message, then the next grid number.
4. **If ChatGPT can't open the zip or the CSV**, send the setup message anyway, then paste the grid's block from `chatgpt-grids.md`. It works the same.
5. **One face wrong?** Send its ID (for example `R1234`) to redo just that face. Save it as `R1234.png`.
6. Keep a note of the last grid you finished.

## 3. Check every image

- It looks like you, even with the exaggerated expression.
- Four separate stickers, each with its own white outline, in the right order.
- Head and shoulders only, no other people, no text, letters or numbers.
- The expression reads at thumbnail size.
- Transparent background. If it comes back on white, remove the background later in Canva.

## 4. Captions and export

- **Captions are not drawn in the images.** Add them afterwards with Canva Bulk Create, using the captions CSVs in `library/`:
  - `face-reactions-captions.csv` for R001–R200
  - `face-reactions-500-captions.csv` for R201–R700
  - `face-reactions-5000-captions.csv` for R701–R5700
- The `files` column in `chatgpt-grids.csv` gives the four final filenames for each grid (for example `r701-omal-eh`).
- **WhatsApp:** 512×512 WebP, about 100 KB or less each, up to 30 per pack, plus a 96×96 tray icon.
- **Telegram:** PNG or WebP with one side at 512 px. Use the `emoji` and `keywords` columns from the captions CSV.

## 5. The other stickers (S001–S4300)

These are mostly half-body and full-body stickers with scenes and props, so they aren't in the grid list. Each set file in `library/` says which lock to paste (the Character Lock is in `sticker-project.md`, section 3.3) and has a prompt for every sticker:

| Stickers | File |
|---|---|
| S001–S100 | `sticker-project.md` |
| S101–S1400 | `stickers-1300.md` |
| S1401–S4300 | `stickers-2900.md` and the `expansion-2900/` folder |

Finish the faces first, then work through these one set at a time.
