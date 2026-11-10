# 100 Stickers of Me: Project Plan

> **Owner:** Amr Elharony, *The Bilingual Executive* (Cairo)
> **Image tool:** OpenAI Image 2.5 (ChatGPT or the API)
> **Platforms:** WhatsApp and Telegram
> **Total:** 100 stickers in 4 packs of 25

---

## 1. Project overview

**Goal:** A set of 100 personal stickers that star me. They recreate the reactions, poses and phrases Egyptians already send every day, plus global meme reactions and a pack for my banking × tech × agile world.

**Audience:** Family, friends, colleagues, and my fintech/agile community.

**Tone:** Warm, witty, very Egyptian. Self-aware executive humor: I'm a banker who makes fun of banking. The humor is never mean, political or religiously edgy.

**Success looks like:**
- People recognize me at thumbnail size.
- At least 30 stickers become "daily drivers" that I and others actually send.
- All 4 packs work on WhatsApp and Telegram with no rejected files.

**Mix**

| Pack | Theme | IDs | Count |
|---|---|---|---|
| 1 | **مصري أصلي · Masry Asli**: classic screen vibes and everyday Egyptian phrases | S001–S025 | 25 |
| 2 | **يوميات قاهرية · Cairo Diaries**: daily life, greetings and occasions | S026–S050 | 25 |
| 3 | **Reactions · ريأكشنز**: global meme reactions and universal emotions | S051–S075 | 25 |
| 4 | **The Bilingual Executive**: banking, fintech, agile and office life | S076–S100 | 25 |

About 60% Egyptian (Packs 1, 2 and the Arabic side of Pack 4) and 40% global.

---

## 2. Visual style guide

**Main style:** 3D cartoon caricature. The head is slightly oversized, the face is very expressive, the shading is glossy and soft, the lighting is studio-style and the colors are vibrant. This style stays consistent across 100 images and reads well at small sizes.

> **Optional Style B (photo-real cutout):** This is the classic Egyptian WhatsApp look. It shows a real-looking photo of me, cut out with a white border. To use it, swap the *Style* line in the Character Lock (section 3). Pick one style for each pack and never mix styles inside a pack.

**Retro variant:** A few Pack 1 stickers are marked **B&W**. Render those in black-and-white with vintage 1950s–60s film grain, as a nod to classic Egyptian cinema. Everything else stays the same.

**Signature outfit (default):** An olive-green blazer over a white open-collar shirt, with dark trousers. Individual prompts change it when the joke needs to (galabeya, pajamas, jersey and so on).

**Sticker format:**
- One character, centered, nothing cropped (hands and feet included in full-body shots)
- A thick white die-cut outline around the character
- Transparent background
- The bottom ~20% of the canvas stays empty for the caption

**Colors:**

| Role | Color | Hex |
|---|---|---|
| Brand warm (from my profile photo) | Sunny yellow | `#FFC93C` |
| Brand tech (from my site) | Cyan | `#00E1FF` |
| Accent | Indigo | `#6366F1` |
| Caption fill | White | `#FFFFFF` |
| Caption stroke | Near-black | `#111111` |

**Captions:** I add these in Canva, never inside the AI image, because AI tools garble Arabic letters.
- Arabic font: **Lalezar**, or **Cairo Black** / **Tajawal ExtraBold** if Lalezar isn't available
- English font: **Montserrat ExtraBold**
- Style: white fill with a thick black stroke (the classic Egyptian meme look)
- One line, 1–4 words, at least ~60 px tall on a 512 px canvas
- Franco-Arab spellings are for my reference only and don't go on the sticker unless the table says so

---

## 3. Character consistency guide

Keeping my face recognizable across 100 images is the hardest part of this project. Here is the method.

### 3.1 Reference photo shoot (do this first)
Shoot against a plain wall with daylight from a window. Don't wear sunglasses or hats, and keep the face sharp.
- [ ] Front, neutral
- [ ] Front, big smile with teeth
- [ ] 3/4 left and 3/4 right
- [ ] Side profile
- [ ] Full body standing, in the signature outfit (olive blazer and white shirt)
- [ ] Exaggerated expressions: shocked, crying-laughing, angry, sad, side-eye, confused squint, smug smirk

Exaggerated expression photos make a huge difference. The model copies **your** version of each emotion.

### 3.2 Build a "model sheet" (once)
1. Create a **ChatGPT Project** called "Stickers". Upload the reference photos to it and paste the Character Lock below as the project instructions.
2. Ask for the model sheet:
   ```text
   Create a character model sheet of me in the locked style: front view, 3/4 view, full body, and 6 expressions (happy, laughing, shocked, angry, sad, side-eye) on a plain white background. No text.
   ```
3. Regenerate until it really looks like me. **Save the approved sheet.** From now on, attach it together with 1–2 real photos to every new chat.

### 3.3 Character Lock (paste once at the start of each chat)
```text
You are my sticker artist. The person in the attached photos is me: Amr, an Egyptian banking and fintech executive from Cairo. Follow these rules for EVERY image in this chat:

CHARACTER: Me, matching my face from the reference photos and model sheet exactly (face shape, eyes, nose, smile, hairline). Short dark hair, clean-shaven. Keep me clearly recognizable even when the expression is exaggerated.
STYLE: 3D cartoon caricature, slightly oversized head, very expressive face, glossy soft shading, soft studio lighting, vibrant colors.
DEFAULT OUTFIT: Olive-green blazer over a white open-collar shirt, dark trousers, unless the sticker prompt says otherwise.
FORMAT: Square 1:1, 1024x1024. One character, centered, nothing cropped. A thick white die-cut sticker outline around the character. Transparent background, no background scenery unless the prompt asks for small props. Leave the bottom 20% of the canvas empty.
NEVER: No text, letters, numbers, logos, brand marks or watermarks anywhere. No other real people. Any extra figure is a generic cartoon character.

Reply "Ready" and wait for my sticker prompts. Then generate ONE sticker per message.
```

### 3.4 Standalone template (for a fresh chat or the API)
```text
Using the attached reference photos and model sheet of me, create one sticker.
[paste the CHARACTER / STYLE / DEFAULT OUTFIT / FORMAT / NEVER lines from the Character Lock]
STICKER: [paste the sticker prompt from section 6]
```

### 3.5 Consistency rules
- Start a **new chat every ~10 stickers** and re-attach the model sheet. Long chats drift.
- If a result drifts, reply: *"Same sticker, but make the face match the model sheet more closely."* Don't rewrite the whole prompt.
- Keep the style words in the lock **identical** across all chats. Only change the sticker line.
- **Speed mode (optional):** Ask for a 2×2 grid of 4 stickers in one 1024×1024 image and slice it into four 512×512 tiles. This is about 4× faster, but consistency is lower. Use it for Pack 3.

---

## 4. Technical specs

| | WhatsApp | Telegram |
|---|---|---|
| Static size | 512 × 512 px exactly | 512 px on the longest side, other side ≤ 512 |
| Format | WebP, transparent | PNG or WebP, transparent |
| File size | ≤ 100 KB static, ≤ 500 KB animated | Static: keep small. Video: WEBM (VP9) ≤ 256 KB, ≤ 3 s |
| Tray / pack icon | 96 × 96 px | Uses the first sticker, or a 100 × 100 icon |
| Pack size | 3–30 stickers | Up to 120 |
| Padding | Leave ~16 px inside the canvas edge | Same |

> ⚠️ Platforms change these limits. Check the current WhatsApp sticker guidelines and Telegram's @Stickers bot before the final export.

**Export pipeline:** generate at 1024 × 1024 PNG → downscale to 512 × 512 → WebP. Sticker-maker apps convert automatically.

---

## 5. Master index (all 100)

**Shot:** F = face / head and shoulders · H = half body · B = full body
**🎞️** = candidate for an animated version later (Phase 2)

### Pack 1: مصري أصلي · Masry Asli
| # | Caption (AR) | Franco | Meaning / use it when | Shot |
|---|---|---|---|---|
| S001 | متعودة.. دايماً | Met3awda.. dayman | "Used to it… always." Same old behavior | H |
| S002 | هههههههه | Hhhhhh | Giant belly laugh 🎞️ | F |
| S003 | يا لهوي! | Ya lahwy! | "Oh my God!" Dramatic shock | B |
| S004 | خطة جهنمية | Khetta gohanameya | "Evil masterplan." Scheming | H |
| S005 | الكبير أوي | El kebeer awi | "The big boss." Flexing authority | B |
| S006 | نمبر وان | Number one | Cocky win | H |
| S007 | إنت بتقول إيه؟ | Enta bet2oul eh? | "What are you even saying?" | F |
| S008 | مين اللي عمل كده؟! | Meen elly 3amal keda?! | "Who did this?!" | H |
| S009 | إنت عارف أنا مين؟ | Enta 3aref ana meen? | "Do you know who I am?" | H |
| S010 | اللــه! | Allah! | Tarab ecstasy. Something is beautiful | H |
| S011 | قشطة | 2eshta | "Cool / deal" | H |
| S012 | يا خبر أبيض! | Ya khabar abyad! | "What?! Oh no!" 🎞️ | F |
| S013 | يا نهار أسود! | Ya nahar eswed! | "Total disaster!" | H |
| S014 | طنّش تعيش تنتعش | Tanash te3eesh tenta3esh | "Ignore it, live happy" | B |
| S015 | فكك | Fokak | "Forget it, let it go" | H |
| S016 | معلش | Ma3lesh | "It's okay / never mind" | H |
| S017 | طب وأنا مالي؟ | Tab w ana maly? | "Not my problem" | H |
| S018 | ركز معايا | Rakez ma3aya | "Focus with me" | F |
| S019 | ميّة ميّة | Meya meya | "100%!" | H |
| S020 | شغل عالي | Shoghl 3aly | "Top-notch work" | F |
| S021 | نعم؟! | Na3am?! | "Excuse me?!" | H |
| S022 | حاضر يا ماما | Hader ya mama | "Yes, Mom." Obedient | H |
| S023 | ربنا يستر | Rabena yostor | "God help us." Nervous | F |
| S024 | إيه الجمال ده؟ | Eh el gamal da? | "How beautiful is this?" | F |
| S025 | خلاص ماشي | Khalas mashy | "Fine… OK." Reluctant | H |

### Pack 2: يوميات قاهرية · Cairo Diaries
| # | Caption (AR) | Franco | Meaning / use it when | Shot |
|---|---|---|---|---|
| S026 | في الطريق | Fel taree2 | "On my way" (still in pajamas) 🎞️ | B |
| S027 | أنا في الدائري | Ana fel da2ery | "Stuck on the Ring Road" | H |
| S028 | الكهربا قطعت | El kahraba 2ata3et | "Power's out" | H |
| S029 | الجو نار | El gaw nar | "It's boiling" | B |
| S030 | ماما بتتصل | Mama betetesel | "Mom is calling (again)" | H |
| S031 | والله ما إنت دافع | Wallahi ma enta dafe3 | "No way, I'm paying!" | H |
| S032 | فول وطعمية | Fool w ta3meya | Breakfast of champions | H |
| S033 | يلا كشري | Yalla koshary | Lunch plans | H |
| S034 | شاي بلبن؟ | Shay b laban? | "Tea with milk?" Offering | H |
| S035 | ابعتلي لوكيشن | Eb3atly location | "Send me the location" | H |
| S036 | فويس ٧ دقايق؟! | Voice 7 de2ayi2?! | Someone sent a 7-minute voice note | F |
| S037 | شُفتها.. وطنّشت | Shoftaha.. w tanasht | "Seen… and ignored" | H |
| S038 | جووووون! | Gooooon! | Goal celebration 🎞️ | B |
| S039 | الواي فاي فاصل | El wifi fasel | "Wi-Fi is down" | B |
| S040 | خمسة وخميسة | Khamsa w khamesa | Warding off the evil eye | H |
| S041 | صباح الفل | Sabah el fol | Good morning | H |
| S042 | مساء الخير | Masa2 el kheir | Good evening | H |
| S043 | تصبح على خير | Tesbah 3ala kheir | Good night | H |
| S044 | جمعة مباركة | Gom3a mobaraka | Blessed Friday | H |
| S045 | رمضان كريم | Ramadan kareem | Ramadan greeting 🎞️ | H |
| S046 | المدفع ضرب! | El madfa3 darab! | "Iftar cannon fired, let's eat!" | H |
| S047 | عيد سعيد | 3eid sa3eed | Happy Eid | H |
| S048 | كل سنة وإنت طيب | Kol sana w enta tayeb | Happy birthday / many happy returns | H |
| S049 | ألف مبروك | Alf mabrook | Congratulations | B |
| S050 | ألف سلامة | Alf salama | Get well soon | H |

### Pack 3: Reactions · ريأكشنز
| # | Caption (EN) | Arabic alt | Meaning / use it when | Shot |
|---|---|---|---|---|
| S051 | Hmm… 👀 | امممم | Side-eye, suspicious | F |
| S052 | Seriously? | مش معقول | Facepalm | H |
| S053 | Mind = blown 🤯 | عقلي طار | Amazed 🎞️ | F |
| S054 | Wait… what? | استنى.. إيه؟ | Blinking in disbelief | F |
| S055 | I'm fine 🙂 | أنا كويس | Hiding the pain | F |
| S056 | Just sipping my tea ☕ | بشرب الشاي بس | Watching the drama | H |
| S057 | Bravo 👏 | برافو عليك | Sarcastic slow clap 🎞️ | H |
| S058 | ¯\\\_(ツ)\_/¯ | معرفش | Shrug, no idea | H |
| S059 | This is getting good 🍿 | استمر.. استمر | Popcorn, enjoying drama | H |
| S060 | This is fine 🔥 | كله تمام | Calm in chaos | B |
| S061 | Mic drop 🎤 | خلصت الكلام | Won the argument 🎞️ | B |
| S062 | Big brain 🧠 | دماغ عالية | Clever idea | F |
| S063 | Dead 😂 | موتني من الضحك | Crying laughing | B |
| S064 | I'm out 🏃 | أنا ماشي | Leaving the chat | B |
| S065 | Just checking 👀 | بطمن بس | Peeking in | H |
| S066 | Love you ❤️ | بحبك | Heart hands | H |
| S067 | Angry 😤 | اتعصبت | Steaming mad | F |
| S068 | Sad 😭 | زعلان | Waterfall tears | F |
| S069 | Sleepy 😴 | عايز أنام | Exhausted | H |
| S070 | Hungry 🍽️ | جعان | Food, now | H |
| S071 | Bored 🥱 | زهقت | Bored to death | H |
| S072 | Yesss! 🎉 | أيوه بقى! | Pure excitement | B |
| S073 | Thank you 🙏 | شكراً يا غالي | Grateful | H |
| S074 | Hugs 🤗 | حضن | Comforting | H |
| S075 | Sorry 🥺 | حقك عليا | Apologizing | H |

### Pack 4: The Bilingual Executive
| # | Caption (EN / AR) | Franco | Meaning / use it when | Shot |
|---|---|---|---|---|
| S076 | هو أنا بنك؟! | Howa ana bank?! | "Do I look like a bank?!" Someone asks for money | B |
| S077 | ابعتها انستاباي ⚡ | Eb3atha InstaPay | "Just send it instantly" | H |
| S078 | المرتب نزل! | El morattab nezel! | "Salary's in!" | B |
| S079 | آخر الشهر | Akher el shahr | End-of-month broke | B |
| S080 | Status: Green 🟢 / كله تمام يا فندم | — | The "green" report that's a lie | H |
| S081 | Ship it 🚀 | — | Launch it 🎞️ | B |
| S082 | Per my last email 🙂 / زي ما قلت في الإيميل | — | Polite rage | H |
| S083 | You're on mute 🔇 / إنت عامل ميوت | — | Every call ever | H |
| S084 | Could've been an email | — | Pointless meeting | H |
| S085 | Let's take this offline / نتكلم بعدين | — | Escaping a debate | H |
| S086 | Add it to the backlog 📌 / حطها في الباكلوج | — | Not now, maybe never | H |
| S087 | Standup: 15 min?! ⏰ | — | The "quick" daily standup | B |
| S088 | Excel Factory 📊 / مصنع الإكسيل | — | Drowning in spreadsheets | B |
| S089 | Digital lipstick 💄 | — | Shiny app, legacy core | H |
| S090 | Transformation Theater 🎭 | — | Fake change | H |
| S091 | Fintech Tsunami 🌊 | — | Riding the wave | B |
| S092 | Approved ✅ / موافقة | — | Yes! 🎞️ | H |
| S093 | Rejected ❌ / مرفوض | — | No. | H |
| S094 | Wet ink?! 🖋️ / لسه بإمضا؟! | — | Paper processes in 2026 | H |
| S095 | Works on my machine 💻 / شغالة عندي! | — | Classic dev excuse | H |
| S096 | Deadline! 😰 / الديدلاين! | — | Panic mode | B |
| S097 | OOO 🏖️ / في إجازة | — | Out of office | B |
| S098 | Coffee first ☕ / القهوة الأول | — | Don't talk to me yet | H |
| S099 | Read the book 📘 / اقرا الكتاب | — | Plugging *The Bilingual Executive* | H |
| S100 | The Bilingual Executive 🏦💻 | — | Signature sticker, fluent in banking and tech | B |

---

## 6. Sticker prompts

Paste each block **after** the Character Lock. Tick the box when the sticker is generated, captioned and exported.

### Pack 1: مصري أصلي · Masry Asli

- [ ] **S001 · متعودة.. دايماً** · *Inspired by Adel Imam's famous deadpan line*
  ```text
  Sticker S001: Half body. Deadpan, totally unimpressed face, heavy-lidded eyes, mouth flat and pulled to one side, one palm raised casually at shoulder height. Default outfit.
  ```
- [ ] **S002 · هههههههه** · *Inspired by Ismail Yassin's legendary wide-mouth laugh* · B&W
  ```text
  Sticker S002: Head and shoulders. Enormous wide open-mouth laugh, eyes squeezed shut, head tilted back, shoulders shaking. Black-and-white with vintage 1950s film grain.
  ```
- [ ] **S003 · يا لهوي!** · *Inspired by classic black-and-white melodrama faints* · B&W
  ```text
  Sticker S003: Full body. Dramatic theatrical fainting pose, back of one hand on forehead, leaning far backward, eyes closed, mouth open. Black-and-white with vintage film grain.
  ```
- [ ] **S004 · خطة جهنمية** · *Inspired by the classic villains of golden-age Egyptian cinema* · B&W
  ```text
  Sticker S004: Half body. Sly evil grin, eyebrows low, slowly rubbing hands together, dramatic light from below. Black-and-white with vintage film grain.
  ```
- [ ] **S005 · الكبير أوي** · *Inspired by the swagger of the Upper-Egyptian "big boss" (El Kebeer Awi)*
  ```text
  Sticker S005: Full body. Chin up, arms crossed, smug confident smirk, wearing a dark Upper-Egyptian galabeya with a shawl over the shoulders and holding a wooden cane.
  ```
- [ ] **S006 · نمبر وان** · *Inspired by the "Number One" swagger meme*
  ```text
  Sticker S006: Half body. Pointing index finger straight up to the sky, chest puffed out, black sunglasses, cocky grin. Default outfit with blazer collar popped.
  ```
- [ ] **S007 · إنت بتقول إيه؟** · *Inspired by El Limby-style comic confusion*
  ```text
  Sticker S007: Head and shoulders. Extreme confused squint, one eye much bigger than the other, mouth twisted sideways, head tilted, one finger scratching the head.
  ```
- [ ] **S008 · مين اللي عمل كده؟!** · *Inspired by the strict school headmaster (El Nazer)*
  ```text
  Sticker S008: Half body. Stern glare over the top of small reading glasses, eyebrows furrowed hard, holding a wooden ruler in one hand, tapping it on the other palm.
  ```
- [ ] **S009 · إنت عارف أنا مين؟** · *Inspired by the arrogant Pasha of old Egyptian films* · B&W
  ```text
  Sticker S009: Half body. Arrogant raised chin, half-closed eyes looking down the nose, wearing a red tarboush (fez) and a classic 1940s suit with a pocket watch chain, hand on a cane. Black-and-white with vintage film grain.
  ```
- [ ] **S010 · اللــه!** · *Inspired by the tarab moments of classic Egyptian concerts*
  ```text
  Sticker S010: Half body. Eyes closed in musical ecstasy, head tilted, mouth open as if singing, one hand raised holding a white handkerchief.
  ```
- [ ] **S011 · قشطة** *(Pack 1 tray icon)*
  ```text
  Sticker S011: Half body. Big confident thumbs up toward the viewer, playful wink, wide smile.
  ```
- [ ] **S012 · يا خبر أبيض!**
  ```text
  Sticker S012: Head and shoulders. Shocked face, eyes wide, mouth in a big "O", both hands pressed on the cheeks.
  ```
- [ ] **S013 · يا نهار أسود!**
  ```text
  Sticker S013: Half body. Horrified face, both hands grabbing the top of the head, eyes huge, a small dark storm cloud above the head.
  ```
- [ ] **S014 · طنّش تعيش تنتعش**
  ```text
  Sticker S014: Full body. Lying relaxed on a beach lounge chair, sunglasses on, sipping a glass of mango juice through a straw, totally carefree smile. Casual summer shirt.
  ```
- [ ] **S015 · فكك**
  ```text
  Sticker S015: Half body. Looking away, eyes half closed, dismissive backhand wave of one hand, slight smirk.
  ```
- [ ] **S016 · معلش**
  ```text
  Sticker S016: Half body. Apologetic soft smile, small shrug, one hand on the chest, head slightly tilted.
  ```
- [ ] **S017 · طب وأنا مالي؟**
  ```text
  Sticker S017: Half body. Exaggerated shrug, both palms up, eyebrows raised high, lips pressed in a flat innocent line.
  ```
- [ ] **S018 · ركز معايا**
  ```text
  Sticker S018: Head and shoulders. Intense serious look, pointing two fingers at own eyes, then the other hand pointing at the viewer.
  ```
- [ ] **S019 · ميّة ميّة**
  ```text
  Sticker S019: Half body. Excited grin, both hands making OK signs, eyebrows up, leaning toward the viewer.
  ```
- [ ] **S020 · شغل عالي**
  ```text
  Sticker S020: Head and shoulders. Chef's kiss gesture, fingertips at lips, eyes closed with satisfaction, tiny sparkles around the hand.
  ```
- [ ] **S021 · نعم؟!**
  ```text
  Sticker S021: Half body. Offended lean back, one eyebrow raised very high, one hand on the hip, lips pursed.
  ```
- [ ] **S022 · حاضر يا ماما**
  ```text
  Sticker S022: Half body. Standing straight, military salute, obedient big innocent eyes, tight polite smile.
  ```
- [ ] **S023 · ربنا يستر**
  ```text
  Sticker S023: Head and shoulders. Nervous face, biting fingernails, eyes looking up, a drop of sweat on the temple.
  ```
- [ ] **S024 · إيه الجمال ده؟**
  ```text
  Sticker S024: Head and shoulders. Heart-shaped eyes, hands clasped together under the chin, dreamy smile, small hearts floating.
  ```
- [ ] **S025 · خلاص ماشي**
  ```text
  Sticker S025: Half body. Arms crossed, eyes rolled upward, reluctant small nod, mouth in a grumpy line.
  ```

### Pack 2: يوميات قاهرية · Cairo Diaries

- [ ] **S026 · في الطريق** *(the classic Egyptian "on my way" while still at home)*
  ```text
  Sticker S026: Full body. Rushing in striped pajamas and one sock, toothbrush in mouth, holding car keys up, panicked running pose.
  ```
- [ ] **S027 · أنا في الدائري**
  ```text
  Sticker S027: Half body. Sitting in a small car, forehead resting on the steering wheel in defeat, tiny cartoon cars packed tightly around.
  ```
- [ ] **S028 · الكهربا قطعت**
  ```text
  Sticker S028: Half body. Dark scene, face lit only by a phone flashlight from below, holding a candle in the other hand, deadpan expression.
  ```
- [ ] **S029 · الجو نار**
  ```text
  Sticker S029: Full body. Melting in the heat, sweating heavily, blazer slung over shoulder, fanning face with a folded newspaper, a blazing cartoon sun above.
  ```
- [ ] **S030 · ماما بتتصل**
  ```text
  Sticker S030: Half body. Staring at a ringing phone held at arm's length with wide panicked eyes, motion lines showing it vibrating.
  ```
- [ ] **S031 · والله ما إنت دافع** *(the Egyptian fight over who pays)*
  ```text
  Sticker S031: Half body. Dramatically lunging forward holding out a wallet, the other arm blocking someone off-frame, determined face, a restaurant bill flying in the air.
  ```
- [ ] **S032 · فول وطعمية**
  ```text
  Sticker S032: Half body. Happily biting a big taameya (Egyptian falafel) sandwich in baladi bread, eyes closed in joy, a small bowl of foul beside.
  ```
- [ ] **S033 · يلا كشري**
  ```text
  Sticker S033: Half body. Holding a big steaming bowl of koshary with a spoon, sparkling hungry eyes, wide smile.
  ```
- [ ] **S034 · شاي بلبن؟**
  ```text
  Sticker S034: Half body. Warmly offering a clear glass of milky tea toward the viewer, friendly host smile.
  ```
- [ ] **S035 · ابعتلي لوكيشن**
  ```text
  Sticker S035: Half body. Squinting at a phone showing a cartoon map, turning it sideways, lost and confused, a question mark above the head.
  ```
- [ ] **S036 · فويس ٧ دقايق؟!**
  ```text
  Sticker S036: Head and shoulders. Jaw dropped, staring at a phone screen showing a very long audio waveform, eyes bulging.
  ```
- [ ] **S037 · شُفتها.. وطنّشت**
  ```text
  Sticker S037: Half body. Holding a phone away, side glance at it with a smug tiny smirk, other hand in pocket, totally unbothered.
  ```
- [ ] **S038 · جووووون!**
  ```text
  Sticker S038: Full body. Knee-slide goal celebration, arms wide, screaming with joy, wearing a plain red football jersey with no logos or numbers.
  ```
- [ ] **S039 · الواي فاي فاصل**
  ```text
  Sticker S039: Full body. Holding a Wi-Fi router high up toward the sky with both hands, desperate pleading face, standing on tiptoes.
  ```
- [ ] **S040 · خمسة وخميسة**
  ```text
  Sticker S040: Half body. Holding up a blue hamsa hand amulet toward the viewer, winking, playful protective smile.
  ```
- [ ] **S041 · صباح الفل** *(Pack 2 tray icon)*
  ```text
  Sticker S041: Half body. Fresh morning smile, holding a glass of tea in one hand and a small white jasmine (fol) flower in the other, soft sunrise glow behind.
  ```
- [ ] **S042 · مساء الخير**
  ```text
  Sticker S042: Half body. Relaxed friendly wave, warm smile, a small crescent moon and stars beside.
  ```
- [ ] **S043 · تصبح على خير**
  ```text
  Sticker S043: Half body. Wearing pajamas and a sleeping cap, yawning, hugging a pillow, sleepy half-closed eyes, a few small floating sleep bubbles.
  ```
- [ ] **S044 · جمعة مباركة**
  ```text
  Sticker S044: Half body. Peaceful gentle smile, wearing a clean white galabeya, holding prayer beads, calm soft light.
  ```
- [ ] **S045 · رمضان كريم**
  ```text
  Sticker S045: Half body. Holding a glowing colorful Ramadan fanous (lantern) up beside the face, warm golden light, joyful smile.
  ```
- [ ] **S046 · المدفع ضرب!**
  ```text
  Sticker S046: Half body. Excitedly holding a date in one hand and a glass of orange qamar el-din drink in the other, mouth open ready to eat, a tiny cartoon cannon puffing smoke beside.
  ```
- [ ] **S047 · عيد سعيد**
  ```text
  Sticker S047: Half body. Holding a plate of powdered-sugar kahk (Eid cookies), sugar on the lips, big festive smile, wearing a new crisp shirt.
  ```
- [ ] **S048 · كل سنة وإنت طيب**
  ```text
  Sticker S048: Half body. Wearing a party hat, holding a birthday cake with lit candles, cheerful blowing pose.
  ```
- [ ] **S049 · ألف مبروك**
  ```text
  Sticker S049: Full body. Jumping and throwing colorful confetti in the air, both arms up, huge celebratory smile.
  ```
- [ ] **S050 · ألف سلامة**
  ```text
  Sticker S050: Half body. Sympathetic caring face, holding a bouquet of flowers and a small fruit basket toward the viewer.
  ```

### Pack 3: Reactions · ريأكشنز

- [ ] **S051 · Hmm… 👀** *(Pack 3 tray icon)*
  ```text
  Sticker S051: Head and shoulders. Strong suspicious side-eye glance to the left, head facing forward, lips pressed tight.
  ```
- [ ] **S052 · Seriously?**
  ```text
  Sticker S052: Half body. Classic facepalm, one hand covering the face, head bowed in disappointment.
  ```
- [ ] **S053 · Mind = blown 🤯**
  ```text
  Sticker S053: Head and shoulders. Both hands at the temples, cartoon explosion of colorful sparks bursting from the top of the head, stunned open mouth.
  ```
- [ ] **S054 · Wait… what?**
  ```text
  Sticker S054: Head and shoulders. Blinking in disbelief, head pulled back slightly, eyebrows raised, mouth slightly open.
  ```
- [ ] **S055 · I'm fine 🙂**
  ```text
  Sticker S055: Head and shoulders. Forced, strained wide smile with sad eyes, one eye twitching slightly, holding a coffee mug.
  ```
- [ ] **S056 · Just sipping my tea ☕**
  ```text
  Sticker S056: Half body. Calmly sipping tea from a cup, eyes looking sideways with knowing amusement, pinky raised.
  ```
- [ ] **S057 · Bravo 👏**
  ```text
  Sticker S057: Half body. Slow sarcastic clap, unimpressed half-lidded eyes, flat mouth.
  ```
- [ ] **S058 · ¯\\\_(ツ)\_/¯**
  ```text
  Sticker S058: Half body. Big shrug with both palms up, shoulders raised to the ears, clueless smile.
  ```
- [ ] **S059 · This is getting good 🍿**
  ```text
  Sticker S059: Half body. Leaning forward eagerly eating popcorn from a striped bucket, eyes wide with entertainment.
  ```
- [ ] **S060 · This is fine 🔥** *(calm-in-chaos meme concept)*
  ```text
  Sticker S060: Full body. Sitting calmly at a small desk with a coffee mug, relaxed polite smile, cartoon flames around the edges of the scene.
  ```
- [ ] **S061 · Mic drop 🎤**
  ```text
  Sticker S061: Full body. Confident pose, arm extended dropping a microphone, smug satisfied face, walking away.
  ```
- [ ] **S062 · Big brain 🧠**
  ```text
  Sticker S062: Head and shoulders. Tapping temple with one finger, sly clever smile, one eyebrow raised.
  ```
- [ ] **S063 · Dead 😂**
  ```text
  Sticker S063: Full body. Rolling on the floor laughing, tears of laughter streaming, holding the stomach.
  ```
- [ ] **S064 · I'm out 🏃**
  ```text
  Sticker S064: Full body. Running away fast in cartoon style, legs blurred, small dust cloud behind, looking back over the shoulder.
  ```
- [ ] **S065 · Just checking 👀**
  ```text
  Sticker S065: Half body. Peeking out from behind the edge of a wall, only half the face and one hand visible, curious eyes.
  ```
- [ ] **S066 · Love you ❤️**
  ```text
  Sticker S066: Half body. Making a heart shape with both hands in front of the chest, warm smile, small floating hearts.
  ```
- [ ] **S067 · Angry 😤**
  ```text
  Sticker S067: Head and shoulders. Red angry face, steam puffing from the ears, clenched teeth, furrowed brows.
  ```
- [ ] **S068 · Sad 😭**
  ```text
  Sticker S068: Head and shoulders. Crying dramatically with waterfall tears streaming from both eyes, wobbly mouth.
  ```
- [ ] **S069 · Sleepy 😴**
  ```text
  Sticker S069: Half body. Head resting on folded arms on a desk, eyes closed, a small drool drop, peaceful.
  ```
- [ ] **S070 · Hungry 🍽️**
  ```text
  Sticker S070: Half body. Holding a fork and knife upright in both fists, drooling, eyes sparkling with hunger, napkin tucked in collar.
  ```
- [ ] **S071 · Bored 🥱**
  ```text
  Sticker S071: Half body. Chin resting on one hand, eyes half closed, slouched, deeply bored expression.
  ```
- [ ] **S072 · Yesss! 🎉**
  ```text
  Sticker S072: Full body. Jumping high in the air with a fist pump, huge excited open-mouth smile.
  ```
- [ ] **S073 · Thank you 🙏**
  ```text
  Sticker S073: Half body. Hand on heart, slight grateful bow, warm closed-eye smile.
  ```
- [ ] **S074 · Hugs 🤗**
  ```text
  Sticker S074: Half body. Arms wide open for a hug toward the viewer, kind comforting smile.
  ```
- [ ] **S075 · Sorry 🥺**
  ```text
  Sticker S075: Half body. Big puppy-dog eyes, holding out a single red rose, apologetic pout.
  ```

### Pack 4: The Bilingual Executive

- [ ] **S076 · هو أنا بنك؟!**
  ```text
  Sticker S076: Full body. Pulling both empty trouser pockets inside out, offended disbelieving face, a single moth flying out of one pocket. Default outfit.
  ```
- [ ] **S077 · ابعتها انستاباي ⚡**
  ```text
  Sticker S077: Half body. Holding up a phone toward the viewer with a glowing lightning-bolt transfer animation on the screen (no logos, no text), confident smile.
  ```
- [ ] **S078 · المرتب نزل!**
  ```text
  Sticker S078: Full body. Happy dance, throwing generic green banknotes (no real currency details) into the air.
  ```
- [ ] **S079 · آخر الشهر**
  ```text
  Sticker S079: Full body. Thin and weary, holding open an empty wallet with a cobweb inside, sad sigh, tumbleweed rolling past.
  ```
- [ ] **S080 · Status: Green 🟢** *(from the book: the "green" report everyone knows is a lie)*
  ```text
  Sticker S080: Half body. Holding up a big green circle sign with a forced confident smile, sweating heavily, papers flying chaotically behind.
  ```
- [ ] **S081 · Ship it 🚀**
  ```text
  Sticker S081: Full body. Riding a small cartoon rocket like a horse, one arm pointing forward, determined excited face, smoke trail.
  ```
- [ ] **S082 · Per my last email 🙂**
  ```text
  Sticker S082: Half body. Tight, overly polite smile with intense eyes, holding up a printed email page toward the viewer (no readable text).
  ```
- [ ] **S083 · You're on mute 🔇**
  ```text
  Sticker S083: Half body. Sitting at a laptop with headset on, pointing at own ear and waving the other hand, exaggerated "can't hear you" face.
  ```
- [ ] **S084 · Could've been an email**
  ```text
  Sticker S084: Half body. Slumped deep in an office chair, soul leaving the body as a small ghost, wall clock behind, dead tired eyes.
  ```
- [ ] **S085 · Let's take this offline**
  ```text
  Sticker S085: Half body. Polite smile, both palms out in a "let's pause" gesture, stepping backward away from the viewer.
  ```
- [ ] **S086 · Add it to the backlog 📌**
  ```text
  Sticker S086: Full body. Casually tossing a yellow sticky note onto a huge towering pile of sticky notes, innocent whistling face.
  ```
- [ ] **S087 · Standup: 15 min?! ⏰**
  ```text
  Sticker S087: Full body. Standing at a whiteboard covered in sticky notes, exhausted and leaning, cobwebs on the shoulders, a big wall clock.
  ```
- [ ] **S088 · Excel Factory 📊** *(from the book)*
  ```text
  Sticker S088: Full body. Buried up to the chest in a mountain of green spreadsheet printouts, one hand sticking out holding a calculator, overwhelmed face.
  ```
- [ ] **S089 · Digital lipstick 💄** *(from the book)*
  ```text
  Sticker S089: Half body. Carefully applying red lipstick to an old beige 1990s computer monitor, mischievous knowing smile.
  ```
- [ ] **S090 · Transformation Theater 🎭** *(from the book)*
  ```text
  Sticker S090: Half body. Holding up the comedy and tragedy theater masks, one in each hand, ironic raised eyebrow.
  ```
- [ ] **S091 · Fintech Tsunami 🌊** *(the book's core idea)*
  ```text
  Sticker S091: Full body. Surfing confidently on a giant cartoon wave made of glowing cyan app icons and coins, balanced pose, cool smile. Default outfit.
  ```
- [ ] **S092 · Approved ✅**
  ```text
  Sticker S092: Half body. Slamming a big rubber stamp onto a document with a large green check mark, satisfied grin.
  ```
- [ ] **S093 · Rejected ❌**
  ```text
  Sticker S093: Half body. Firmly stamping a document with a large red X, serious no-nonsense face.
  ```
- [ ] **S094 · Wet ink?! 🖋️**
  ```text
  Sticker S094: Half body. Holding a giant old fountain pen in one hand and a smartphone in the other, comparing them with a baffled face.
  ```
- [ ] **S095 · Works on my machine 💻**
  ```text
  Sticker S095: Half body. Hugging a laptop protectively against the chest, defensive innocent face, eyes darting sideways.
  ```
- [ ] **S096 · Deadline! 😰**
  ```text
  Sticker S096: Full body. Sprinting while carrying an open laptop, papers flying everywhere, a giant alarm clock chasing behind.
  ```
- [ ] **S097 · OOO 🏖️**
  ```text
  Sticker S097: Full body. On a beach in a floral shirt and sunglasses, holding a closed laptop under one arm like a surfboard, relaxed grin.
  ```
- [ ] **S098 · Coffee first ☕**
  ```text
  Sticker S098: Half body. Zombie-tired eyes, clutching a huge oversized coffee mug with both hands, steam rising.
  ```
- [ ] **S099 · Read the book 📘** *(I'll put the real book cover on in Canva)*
  ```text
  Sticker S099: Half body. Proudly holding up a hardcover book toward the viewer with a plain solid yellow cover (no text), confident teacher smile.
  ```
- [ ] **S100 · The Bilingual Executive 🏦💻** *(Pack 4 tray icon and signature sticker)*
  ```text
  Sticker S100: Full body. Split-outfit character: the left half wears a sharp navy banker suit and tie holding a classic briefcase, the right half wears a cyan hoodie holding a laptop with glowing code. Confident centered pose, big signature smile.
  ```

---

## 7. Pack plan

| Pack | Name (AR / EN) | Stickers | Tray icon | Publish to |
|---|---|---|---|---|
| 1 | مصري أصلي / Masry Asli | S001–S025 | S011 قشطة | WhatsApp + Telegram |
| 2 | يوميات قاهرية / Cairo Diaries | S026–S050 | S041 صباح الفل | WhatsApp + Telegram |
| 3 | ريأكشنز / Reactions | S051–S075 | S051 Hmm… 👀 | WhatsApp + Telegram |
| 4 | The Bilingual Executive | S076–S100 | S100 | WhatsApp + Telegram (share with my professional network) |

- **Phase 1:** Ship all 100 as static stickers.
- **Phase 2:** Animate the 🎞️ stickers (S002, S012, S026, S038, S045, S053, S057, S061, S081, S092). Use simple motion like a bounce, shake or pop from an image-to-video tool, or Canva animations. Export as animated WebP for WhatsApp and a ≤ 3 s WEBM for Telegram.

---

## 8. Production workflow

| Step | What | Tool |
|---|---|---|
| 1 | Reference photo shoot (section 3.1) | Phone camera |
| 2 | Model sheet, approved once (section 3.2) | ChatGPT · OpenAI Image 2.5 |
| 3 | Generate stickers in batches of ~10 per chat | ChatGPT · OpenAI Image 2.5 |
| 4 | QC each image (checklist below) | Me |
| 5 | Remove the background if it isn't truly transparent | Canva Background Remover / remove.bg |
| 6 | Add the caption and check the white outline | Canva (512 × 512 template) |
| 7 | Export PNG → WebP ≤ 100 KB | Canva export or the sticker app |
| 8 | Build the WhatsApp packs | "Sticker Maker" app (iOS / Android) |
| 9 | Build the Telegram packs | @Stickers bot (`/newpack`) |
| 10 | Test on my phone in light and dark chat themes | WhatsApp + Telegram |

**Batch plan:** about 4 sessions of 25 (one pack per session), roughly 10 stickers per chat.

**QC checklist for every sticker:**
- [ ] Clearly looks like me, even at thumbnail size
- [ ] Same style as the rest of the pack
- [ ] Hands and fingers look right (5 fingers, no extra limbs)
- [ ] No stray text, letters or logos
- [ ] White outline is clean and the background is transparent
- [ ] The bottom 20% is free for the caption
- [ ] The emotion reads instantly, with no explanation needed

**If the API is used instead of ChatGPT:** use the image *edit* endpoint with the model sheet and 1–2 photos as input images. Ask for 1024 × 1024, PNG and a transparent background, with the standalone template (section 3.4) as the prompt. Parameter names vary by model version, so check the current OpenAI docs.

---

## 9. File naming and folders

```
stickers/
├── 00-reference/            # my photos + approved model-sheet.png
├── 01-masry-asli/
│   ├── raw/                 # s001-raw.png (1024px, straight from the AI)
│   ├── captioned/           # s001-met3awda-dayman.png (512px, with caption)
│   └── export/              # s001-met3awda-dayman.webp (≤100 KB)
├── 02-cairo-diaries/
├── 03-reactions/
├── 04-bilingual-executive/
└── trays/                   # pack1-tray.png … pack4-tray.png (96×96)
```

**Naming rule:** `s###-short-franco-name.ext`, all lowercase, with hyphens and no spaces. Example: `s076-howa-ana-bank.webp`.

---

## 10. Legal and cultural notes

- **Recreate, don't copy.** These stickers recreate *poses, expressions and well-known phrases* with my own face. Never upload movie stills, actor photos or other people's sticker art to the generator. Never put another real person's face in a sticker.
- **No logos or brands.** No club badges (Al Ahly, Zamalek), no bank, InstaPay or app logos, no real currency designs. Names in captions are fine; logos in the art are not.
- **Pack 4 and my employer.** Keep employer names and branding out of the art. Check my employer's social-media policy before sharing Pack 4 publicly.
- **Respect.** Religious greetings (S044–S047) stay warm and sincere, never part of a joke. No political or sectarian humor anywhere.
- **Sharing.** Public Telegram packs can be found and forwarded by anyone. WhatsApp packs made with sticker-maker apps spread as people forward them. Only publish what I'm happy to see go viral.

---

## 11. Bench (spare ideas to swap in)

If any sticker flops, replace it with one of these:

| Idea | Caption | Pack |
|---|---|---|
| Sham El-Nessim with colored eggs | شم نسيم سعيد | 2 |
| Mother's Day (21 March) | كل سنة وإنتي طيبة يا ماما | 2 |
| Microbus chaos | الميكروباص طار | 2 |
| Exam season | بكرة الامتحان | 2 |
| Wedding dance (zaffa) | ألف مبروك يا عريس | 2 |
| Eyebrow-raise "really?" | بجد؟ | 3 |
| Typing… forever | بيكتب… | 3 |
| Data swamp (from the book) | Data swamp 🐊 | 4 |
| Agile ≠ no documentation | Agile ≠ chaos | 4 |
| Speedboat vs. supertanker (from the book) | Speedboat mode 🚤 | 4 |
