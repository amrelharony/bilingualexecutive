# 5,000 New Face Reactions: R701–R5700

> **Owner:** Amr Elharony, *The Bilingual Executive* (Cairo)
> **Image tool:** OpenAI Image 2.5 (ChatGPT or the API)
> **Platforms:** WhatsApp and Telegram
> **Total:** 5,000 face reactions in 200 packs of 25 (F29–F228), in 20 volumes
> **Every sticker has:** a short Egyptian caption, Franco, meaning, search tags (Emoji + Keywords) and a face prompt

With this set, the library reaches **10,000 stickers**:

| Set | IDs | File |
|---|---|---|
| First 100 | S001–S100 | [`sticker-project.md`](./sticker-project.md) |
| 200 face reactions | R001–R200 | [`face-reactions-200.md`](./face-reactions-200.md) |
| 500 situation faces | R201–R700 | [`face-reactions-500.md`](./face-reactions-500.md) |
| 1,300 full stickers | S101–S1400 | [`stickers-1300.md`](./stickers-1300.md) |
| 2,900 tagged stickers | S1401–S4300 | [`stickers-2900.md`](./stickers-2900.md) |
| **5,000 face reactions** | **R701–R5700** | **this file + [`face-reactions-5000/`](./face-reactions-5000/)** |

No caption here repeats any of the other 5,000, not even with filler words added (والله، بقى، أوي، يا عم). Captions are compared after normalizing punctuation, spacing, emoji, stretched letters and alef/ya/ta-marbuta spellings.

---

## 1. What makes a caption here

Every caption passed one test: **if a friend sent you just these words on WhatsApp, with no picture, would it make sense straight away, and would an Egyptian really say it?** So captions are short (mostly 2–3 words), one plain line, and never describe the picture. The face carries the emotion; the caption is what that face says.

## 2. Setup

1. Start each chat by uploading your reference photos and model sheet. Paste the **Face Lock** from [`face-reactions-200.md`](./face-reactions-200.md), section 2.
2. Then paste this addendum:
   ```text
   ADDENDUM: A small prop mentioned in a prompt (phone, cup, tissue, sunglasses, etc.) may appear close to my face, but keep the head-and-shoulders framing and keep it simple. Background stays transparent.
   ```
3. Send `R701: ` followed by the face prompt, or use the **2×2 grid prompt** from `face-reactions-200.md`, section 3. Each pack is ordered so neighbouring faces vary; take them four at a time.
4. **Captions:** import [`face-reactions-5000-captions.csv`](./face-reactions-5000-captions.csv) into Canva Bulk Create. It also has the emoji and keywords columns for building packs.
5. **Production math:** {MATH}.
6. **Long captions:** a few proverb packs run longer; set those on two lines in a slightly smaller font.

## 3. Search tags

Keyboard search matches the tags stored with each sticker, not the caption on it. Every sticker here has two:

| Column | Used by | How |
|---|---|---|
| **Emoji** (1–3) | WhatsApp, and Telegram's emoji suggestions | Enter these emojis (best match first) when your sticker-maker app or the Telegram @Stickers bot asks for a sticker's emoji. |
| **Keywords** (≤ 64 characters) | Telegram search | Arabic, Franco and English search words, set through Telegram's sticker-keywords feature (up to 20 keywords, 64 characters in total). |

## 4. Volumes

| Volume | Theme | Packs | IDs |
|---|---|---|---|
{VOLUMES}

> **Packs:** WhatsApp allows up to 30 stickers per pack, so this set is 200 WhatsApp packs. Telegram allows 120, so each volume fits in about two Telegram packs.

## 5. Pack index

| Pack | Name (AR · EN) | IDs | Tray | Volume |
|---|---|---|---|---|
{PACKS}

## 6. Progress

| Volume | Packs | Generated | Captioned | Exported | Published |
|---|---|---|---|---|---|
{PROGRESS}
