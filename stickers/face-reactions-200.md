# 200 Face Reactions: Sticker Set

> **Owner:** Amr Elharony, *The Bilingual Executive* (Cairo)
> **Image tool:** OpenAI Image 2.5 (ChatGPT or the API)
> **Platforms:** WhatsApp and Telegram
> **Total:** 200 face-only reaction stickers in 8 packs of 25
> **Companion to:** [`sticker-project.md`](./sticker-project.md). IDs here start with **R** so they never clash with the **S** stickers. The photo shoot, model sheet, export specs and workflow are the same as in that file.

---

## 1. Overview

**What:** 200 reactions of my face only (head and shoulders). These are the stickers people send in almost every chat. Each one has an Egyptian-Arabic caption, a Franco-Arab spelling, an English meaning and a ready-to-paste face prompt.

**Rules for a good face sticker:**
- **The face fills about 70% of the canvas.** It has to read at thumbnail size (about 64 px on a phone).
- **Exaggerate everything about 30% beyond real life:** eyebrows, mouth and eyes.
- **One emotion per sticker.** If it needs explaining, redo it.
- **Hands only near the face**, and only when the prompt mentions them.
- **Small cartoon effects are fine:** tears, sweat drops, steam, hearts, sparkles, and ? or ! marks. No words.

| Pack | Name (AR · EN) | IDs | Tray icon |
|---|---|---|---|
| F1 | ضحك وفرحة · Laughs & Joy | R001–R025 | R001 |
| F2 | حب ودلع · Love & Sweet | R026–R050 | R026 |
| F3 | مصدوم · Shock & Surprise | R051–R075 | R051 |
| F4 | متعصب · Angry & Annoyed | R076–R100 | R077 |
| F5 | زعلان وتعبان · Sad & Tired | R101–R125 | R102 |
| F6 | تريقة ونظرات · Sarcasm & Side-Eyes | R126–R150 | R133 |
| F7 | محتار · Confused & Thinking | R151–R175 | R151 |
| F8 | وشوش مصرية · Egyptian Faces | R176–R200 | R200 |

> WhatsApp allows up to 30 stickers per pack, so this set uses 8 packs. Telegram allows 120, so there you can merge everything into 2 packs (F1–F4 and F5–F8) if you prefer.

---

## 2. Face Lock (paste once at the start of each chat)

Upload 3–5 reference photos and your approved model sheet first. Then paste:

```text
You are my sticker artist. The person in the attached photos is me: Amr, an Egyptian banking and fintech executive from Cairo. Follow these rules for EVERY image in this chat:

CHARACTER: Me, matching my face from the reference photos and model sheet exactly (face shape, eyes, nose, smile, hairline). Short dark hair, clean-shaven. Keep me clearly recognizable even when the expression is exaggerated.
STYLE: 3D cartoon caricature, slightly oversized head, very expressive face, glossy soft shading, soft studio lighting, vibrant colors.
FRAMING: Face reaction sticker. Head and shoulders only, facing the viewer, face fills about 70% of the canvas. Hands appear only when the prompt mentions them and stay close to the face. Collar of my default outfit visible: olive-green blazer over a white open-collar shirt.
EXPRESSION: Push every expression about 30% further than real life so it reads at thumbnail size.
FORMAT: Square 1:1, 1024x1024. Thick white die-cut sticker outline. Transparent background. Leave the bottom 15% of the canvas empty for a caption.
ALLOWED EFFECTS: Small cartoon effects only: tears, sweat drops, steam, hearts, sparkles, stars, and ? or ! marks.
NEVER: No words, letters, numbers, logos or watermarks. No other people.

Reply "Ready" and wait. When I send an ID and a description (e.g. "R001: ..."), generate ONE sticker.
```

**One at a time:** Send `R001: ` followed by the text from the **Face prompt** column.

---

## 3. Speed mode: 4 faces per image

With 200 stickers, a 2×2 grid cuts the work to about 50 generations. A 1024×1024 grid slices into four 512×512 tiles, which is exactly WhatsApp's size.

```text
Make a 2x2 grid of 4 separate face stickers of me in the locked style. Each sticker sits centered in its own equal square cell with its own white outline and empty transparent space around it. No text.
Top-left: [face prompt 1]
Top-right: [face prompt 2]
Bottom-left: [face prompt 3]
Bottom-right: [face prompt 4]
```

**Tips:**
- Group similar emotions in the same grid. Each pack is already ordered this way.
- Start a new chat every ~10 grids and re-attach the model sheet so the face doesn't drift.
- If one face in a grid is off, regenerate just that one with the one-at-a-time prompt.
- **Captions:** add them in Canva. For 200 stickers, use **Canva Bulk Create** with [`face-reactions-captions.csv`](./face-reactions-captions.csv), which has every caption ready.

---

## 4. QC checklist (every face)

- [ ] Clearly me, even at thumbnail size
- [ ] The emotion reads in under a second
- [ ] Same style and lighting as the rest of the pack
- [ ] Hands, if any, look right (5 fingers)
- [ ] No stray letters or logos, and the background is transparent
- [ ] The bottom 15% is free for the caption

---

## 5. The 200 faces

### F1 · ضحك وفرحة · Laughs & Joy

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R001 | هههههه | Hhhhhh | LOL | Huge open-mouth laugh, eyes squeezed shut, head tilted back |
| R002 | ميت من الضحك | Mayet men el da7k | Dying of laughter | Crying with laughter, tears streaming, mouth wide open, cheeks red |
| R003 | ضحكة صفرا | Da7ka safra | Fake laugh | Stiff forced grin showing teeth, eyes not smiling, one eyebrow twitching |
| R004 | مبسوط | Mabsout | Happy | Huge toothy grin, raised cheeks, sparkling eyes |
| R005 | يا سلام! | Ya salam! | Wonderful! | Delighted open smile, eyebrows high, small sparkles around the head |
| R006 | هيييييه! | Heeeeeh! | Yay! | Excited scream-smile, eyes wide, both fists pumped beside the cheeks |
| R007 | ضحكة مكتومة | Da7ka maktouma | Trying not to laugh | Lips pressed tight, cheeks puffed, watery eyes, one hand over the mouth |
| R008 | أخيراً! | Akheeran! | Finally! | Overjoyed relieved grin, eyes looking up to the sky, fists raised near the face |
| R009 | غمزة | Ghamza | Wink | Playful wink, one-sided smile, one eyebrow raised |
| R010 | فخور بيك | Fakhour beek | Proud of you | Warm proud smile, chin slightly up, glistening eyes |
| R011 | أحسن خبر | A7san khabar | Best news ever | Joyful gasp turning into a smile, hands clasped under the chin |
| R012 | ضحكة شريرة | Da7ka shereera | Evil laugh | Evil grin, eyebrows low, eyes narrowed, dramatic shadow across the face |
| R013 | سعيد بجد | Sa3eed begad | Genuinely happy | Soft closed-eye content smile, head tilted to one side |
| R014 | انبسطت | Enbasatt | Loved it | Satisfied grin, thumbs up right beside the cheek |
| R015 | ههه ماشي | Hhh mashy | Awkward "ok" | Awkward nervous laugh, eyes looking sideways, sweat drop on the temple |
| R016 | ضحكتني | Da7aktny | You made me laugh | Laughing while pointing at the viewer, eyes squinted with joy |
| R017 | يا حلاوة! | Ya 7alawa! | How nice! | Delighted "ooh" face, eyebrows raised, lips pursed into a smile |
| R018 | صح صح | Sa7 sa7 | Exactly! | Laughing and nodding, index finger pointing up |
| R019 | منوّر | Menawwar | Welcome! You light up the place | Bright welcoming smile, eyebrows up, a small sparkle near the eye |
| R020 | يا معلم! | Ya me3allem! | My man! | Big cheeky grin, finger guns pointed at the viewer near the face |
| R021 | ههه لأ | Hhh la2 | Haha… no | Laughing while shaking the head, one palm raised toward the viewer |
| R022 | فرحة العيد | Far7et el 3eid | Childlike joy | Beaming childlike smile, eyes huge and shining, tiny confetti around |
| R023 | تحفة | To7fa | Awesome | Impressed smile, eyebrows raised high, slow nod |
| R024 | يا بختي | Ya bakhty | Lucky me! | Dreamy happy smile, eyes closed, face tilted up |
| R025 | الحمد لله | El7amdulillah | Relieved, thank God | Relieved smile, eyes closed, exhaling, hand on chest |

### F2 · حب ودلع · Love & Sweet

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R026 | بحبك | Ba7ebak | I love you | Heart-shaped eyes, big smile, small floating hearts |
| R027 | وحشتني | Wa7ashtny | I miss you | Longing sweet-sad smile, puppy eyes, head tilted |
| R028 | بوسة | Bousa | Kiss | Blowing a kiss, lips puckered, one eye closed, a small heart floating away |
| R029 | يا قمر | Ya 2amar | Gorgeous! | Admiring smile, eyebrows raised, one hand on the cheek |
| R030 | دلع | Dala3 | Being cute | Cute pout, chin resting on both fists, big shiny eyes |
| R031 | حبيبي | 7abibi | My dear | Warm gentle smile, soft relaxed eyes |
| R032 | يا روحي | Ya rou7y | Sweetheart | Melting adoring face, hands clasped against one cheek |
| R033 | ربنا يخليك | Rabena ykhalleek | Bless you, thank you | Touched grateful smile, hand on heart, slightly teary eyes |
| R034 | تسلم إيدك | Teslam edak | Bless your hands | Appreciative smile, both palms pressed together near the face |
| R035 | ميرسي | Mersy | Thanks | Quick cheerful smile, small two-finger salute from the forehead |
| R036 | يا عسل | Ya 3asal | Sweetie | Charmed squinting smile, head tilted |
| R037 | حضن | 7odn | Hug | Comforting closed-eye smile, arms crossed hugging own shoulders |
| R038 | زعلان منك | Za3lan mennak | I'm upset with you (cute) | Cute sulking pout, cheeks puffed, looking away |
| R039 | صالحني | Sale7ny | Make up with me | Puppy eyes, trembling lower lip, pleading look |
| R040 | ماشي يا سيدي | Mashy ya sidi | Fine, sir (playful) | Playful eye-roll with a smile |
| R041 | إنت الأحسن | Enta el a7san | You're the best | Bright smile, both index fingers pointing at the viewer |
| R042 | قلبي | 2alby | My heart | Swooning, eyes closed, hand on heart, head tilted back |
| R043 | كسفتني | Kasaftny | You flattered me | Deep blush, hands partly covering the face, peeking smile between fingers |
| R044 | تعيش وتفتكر | Te3eesh w teftekr | Ah, memories | Nostalgic dreamy smile, eyes looking up and to the side |
| R045 | يا جدع | Ya gada3 | Good man! | Approving grin, fist bump toward the viewer |
| R046 | ونعم الأخلاق | We ne3m el akhla2 | What manners! | Impressed respectful nod, eyebrows raised, small smile |
| R047 | ألف شكر | Alf shokr | A thousand thanks | Beaming grateful smile, slight bow of the head |
| R048 | مستنيك | Mestaneek | Waiting for you | Chin on palm, hopeful sweet smile, eyes looking up |
| R049 | من عينيا | Men 3enaya | With pleasure | Fingertip touching the corner of one eye (Egyptian "anything for you" gesture), warm smile |
| R050 | ربنا ما يحرمني منك | Rabena ma ye7remny mennak | Grateful you exist | Emotional smile, both hands holding the cheeks, glossy eyes |

### F3 · مصدوم · Shock & Surprise

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R051 | إيه ده؟! | Eh da?! | What's this?! | Eyes very wide, eyebrows shot up, mouth open |
| R052 | يا خرابي! | Ya kharaby! | Oh, ruin! | Jaw dropped, both hands on the cheeks, eyes bulging |
| R053 | مستحيل | Mosta7eel | Impossible | Frozen stunned face, huge eyes with tiny pupils |
| R054 | بتهزر؟ | Bethazar? | Are you kidding? | Half-laughing disbelief, one eyebrow up, mouth hanging open |
| R055 | لأ مش ممكن | La2 msh momken | No way | Head shaking (motion lines), eyes wide, palms up beside the face |
| R056 | اتخضيت | Etkhadeit | You scared me | Startled jump, hair standing up, eyes bulging, hand on heart |
| R057 | بجد؟! | Begad?! | Really?! | Excited shocked smile, eyebrows high, leaning toward the viewer |
| R058 | صدمة | Sadma | Shock | Pale face, blank wide eyes, cartoon jaw dropped very low |
| R059 | إيه اللي حصل؟ | Eh elly 7asal? | What happened? | Confused shock, eyes darting sideways, mouth slightly open |
| R060 | مش لاقي كلام | Msh la2y kalam | Speechless | Mouth open with no words, eyebrows up, single sweat drop |
| R061 | عملتها إزاي؟ | 3amaltaha ezay? | How did you do that?! | Amazed "O" mouth, sparkling eyes |
| R062 | واو | Wow | Wow | Lips rounded in "wow", eyebrows up, stars in the eyes |
| R063 | اتصدمت فيك | Etsadamt feek | Disappointed in you | Betrayed shocked face, hand on chest, mouth open |
| R064 | قلبي وقع | 2alby we2e3 | My heart dropped | Clutching the chest, horrified wide eyes |
| R065 | أنا؟! | Ana?! | Me?! | Pointing at self, offended wide eyes, eyebrows up |
| R066 | إمتى ده حصل؟ | Emta da 7asal? | When did this happen? | Rapid blinking (motion lines on the eyelids), stunned face |
| R067 | الحق! | El7a2! | Quick, look! | Urgent alarmed face, eyes wide, pointing sideways |
| R068 | هزار ده؟ | Hazar da? | Is this a joke? | Suspicious squint, head pulled back, lips tight |
| R069 | أوبس | Oops | Oops | Guilty grimace, clenched teeth, eyes looking sideways |
| R070 | فاتني إيه؟ | Fatny eh? | What did I miss? | Curious surprised face, eyebrows up, head pushed forward |
| R071 | مخي ضرب | Mokhy darab | My brain crashed | Spiral eyes, dazed smile, little stars circling the head |
| R072 | يا ساتر! | Ya sater! | Good grief! | Recoiling in fear, huge eyes, hands raised defensively |
| R073 | هنّجت | Hannegt | I froze | Frozen blank stare, one eye twitching, a loading-circle symbol above the head |
| R074 | مش مصدق | Msh msada2 | Can't believe it | Rubbing both eyes with fists, mouth open in disbelief |
| R075 | قول والله! | 2ool wallahi! | No way, really?! (gossip) | Gossip shock: hand over open mouth, eyes wide, leaning in |

### F4 · متعصب · Angry & Annoyed

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R076 | اتخنقت | Etkhana2t | I'm fed up | Exasperated, eyes closed, deep frown, exhaling hard through the nose |
| R077 | أنا متعصب | Ana met3aseb | I'm angry | Red face, clenched teeth, throbbing vein on the forehead |
| R078 | كفاية بقى | Kefaya ba2a | Enough already! | Shouting, eyebrows sharply down, mouth wide open |
| R079 | ما تستفزنيش | Ma testafezneesh | Don't provoke me | Forced calm smile, one eye twitching, fists clenched near the face |
| R080 | هتجنن | Hatgannen | I'm going crazy | Pulling at the hair with both hands, wild eyes |
| R081 | ششش | Shhhh | Shh | Index finger on lips, stern eyes |
| R082 | إنت مستفز | Enta mostafez | You're so annoying | Hard glare, flared nostrils, lips pressed tight |
| R083 | خلقي ضيق | Khol2y daye2 | Short-tempered today | Grumpy scowl, a small dark cloud above the head |
| R084 | زهقت منك | Zeh2t mennak | Sick of you | Maximum eye-roll, head tilted back |
| R085 | مش طايق نفسي | Msh taye2 nafsy | Can't stand myself today | Grumpy frown, cheek squished against one hand |
| R086 | يا صبر أيوب | Ya sabr Ayoub | Patience of a saint | Eyes closed, deep inhale, palms pressed together, strained calm |
| R087 | بقولك إيه | Ba2olak eh | Listen here | Leaning in, finger pointing at the viewer, serious narrowed eyes |
| R088 | عيب كده | 3eib keda | Shame on you | Disapproving frown, index finger wagging |
| R089 | هو ده؟! | Howa da?! | That's it?! | Unimpressed annoyed frown, palms up beside the face |
| R090 | مش هسكت | Msh haskot | I won't stay quiet | Determined angry stare, rolling up a sleeve near the face |
| R091 | ابعد عني | Eb3ed 3anny | Stay away from me | Palm blocking toward the viewer, annoyed look away |
| R092 | مستني الرد | Mestanny el rad | Still waiting for a reply | Impatient side-eye, finger tapping the cheek |
| R093 | والله لأوريك | Wallahi la2warrek | I'll show you! | Playful threatening glare, fist raised by the cheek |
| R094 | بلاش | Balash | Don't even | Stern stop hand, one eyebrow raised, flat mouth |
| R095 | متضايق | Metdaye2 | Upset | Downturned mouth, furrowed brows, looking down |
| R096 | أنا قلت إيه؟! | Ana 2olt eh?! | What did I just say?! | Exasperated wide eyes, both palms up near the face |
| R097 | ده استفزاز | Da estefzaz | This is provocation | Twitching eye, tight lips, steam puffing from one ear |
| R098 | غلطان | Ghaltan | You're wrong | Stern head shake, index fingers crossed in an X |
| R099 | لأ يعني لأ | La2 ya3ny la2 | No means no | Firm stern face, forearms crossed in an X in front of the chest |
| R100 | هفرقع | Hafar2a3 | About to explode | Puffed red cheeks, steam from both ears, eyes squeezed shut |

### F5 · زعلان وتعبان · Sad & Tired

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R101 | زعلت | Ze3elt | I'm hurt | Wobbly lower lip, big glossy eyes, inner eyebrows raised |
| R102 | بعيط | Ba3ayat | Crying | Bawling, mouth wide, waterfall tears |
| R103 | ليه كده؟ | Leh keda? | Why like this? | Sad pleading face, palms up |
| R104 | تعبان | Ta3ban | Tired | Dark eye bags, droopy eyelids, slumped shoulders |
| R105 | خلاص فصلت | Khalas fasalt | Out of battery | Blank exhausted stare, a small empty-battery symbol floating beside the head |
| R106 | نعسان | Na3san | Sleepy | Giant yawn, watery eyes, hand half covering the mouth |
| R107 | محبط | Mo7bat | Disappointed | Heavy sigh, head lowered, eyes half shut |
| R108 | وحيد | Wa7eed | Lonely | Gloomy face resting on one hand, small rain cloud above |
| R109 | قلبي اتكسر | 2alby etkasar | Heartbroken | Teary eyes, holding a cracked cartoon heart near the face |
| R110 | يا حرام | Ya 7aram | Poor thing | Sympathetic sad face, head tilted, hand on the cheek |
| R111 | مش قادر | Msh 2ader | I can't anymore | Face sagging, eyes rolled up in exhaustion, mouth drooping |
| R112 | نفسي اتقطع | Nafasy et2ata3 | Out of breath | Panting open mouth, sweaty forehead, flushed cheeks |
| R113 | عيان | 3ayan | Sick | Thermometer in the mouth, red nose, ice pack on the head |
| R114 | ماليش نفس | Maleesh nefs | Not in the mood | Flat sad face, cheek on hand, half-lidded eyes |
| R115 | بعيط من جوه | Ba3ayat men gowa | Crying inside | Brave smile with a single tear rolling down |
| R116 | مكسوف | Maksouf | Embarrassed | Face hidden behind both hands, bright red ears |
| R117 | ندمان | Nadman | Regretful | Palm gently on the forehead, wincing, eyes closed |
| R118 | تايه | Tayeh | Lost | Blank lost stare, swirling ? marks around the head |
| R119 | متوتر | Metwatar | Anxious | Biting lip, sweat drops, eyes darting |
| R120 | خايف | Khayef | Scared | Trembling, eyes wide, teeth chattering |
| R121 | مصدّع | Mesadda3 | Headache | Rubbing both temples, eyes squeezed shut |
| R122 | جعان أوي | Ga3an awi | Starving | Weak dreamy face, drooling, a food-shaped thought bubble |
| R123 | بردان | Bardan | Freezing | Shivering, bluish tint, scarf up to the chin, chattering teeth |
| R124 | حرّان | 7arran | Too hot | Sweating, red cheeks, fanning the face with one hand |
| R125 | منمتش | Ma nemtesh | Didn't sleep | Bloodshot wide eyes, messy hair, holding a coffee cup near the face |

### F6 · تريقة ونظرات · Sarcasm & Side-Eyes

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R126 | يا سلام عليك | Ya salam 3aleik | Oh, look at you | Smug side-look, one eyebrow raised, mocking half-smile |
| R127 | آه طبعاً | Ah tab3an | Oh, sure | Exaggerated sarcastic nod, half-closed eyes, smirk |
| R128 | يا راجل؟ | Ya ragel? | Oh really, man? | Fake-interested face, chin on hand, flat eyes |
| R129 | جامد يعني | Gamed ya3ny | So cool… not | Unimpressed flat stare, slow nod |
| R130 | طيب | Tayeb | OK… | Tight-lipped flat smile, dead eyes |
| R131 | والله؟ | Wallahi? | Is that so? | One eyebrow raised very high, lips pursed |
| R132 | شكلك كده | Shaklak keda | Looks like it, huh | Squinting judging eyes, head tilted |
| R133 | نظرة | Nazra | The look | Long judging stare down the nose, chin slightly raised |
| R134 | هعمل نفسي مصدق | Ha3mel nafsy msada2 | I'll pretend I believe you | Forced smile, skeptical eyes looking sideways |
| R135 | ماشي يا عم | Mashy ya 3am | Sure, buddy | Dismissive smirk, hand waving it off |
| R136 | إيه الثقة دي | Eh el the2a dy | Such confidence! | Mock-impressed raised eyebrows, lips in an "ooh" |
| R137 | حلو أوي | 7elw awi | Very nice (sarcastic) | Deadpan face, limp thumbs up beside the cheek |
| R138 | شايفك | Shayfak | I see you | Narrowed eyes peeking over sunglasses pulled down the nose |
| R139 | كمّل كمّل | Kammel kammel | Go on, go on | Amused smirk, rolling "continue" hand gesture near the face |
| R140 | مين ده؟ | Meen da? | Who's this? | Squinting, leaning back, judging |
| R141 | أكيد | Akeed | Definitely (sarcastic) | Slow blink, completely flat mouth |
| R142 | ده إنت بطل | Da enta batal | What a hero (sarcastic) | Mock salute, sarcastic smile, one eyebrow up |
| R143 | أوامرك يا فندم | Awamrak ya fandem | As you command, sir | Exaggerated fake-polite smile, slight bow of the head |
| R144 | بلاش أوفر | Balash over | Don't be dramatic | Eye-roll, palm facing the viewer |
| R145 | فاكر نفسك مين؟ | Faker nafsak meen? | Who do you think you are? | Head tilted back, unimpressed squint |
| R146 | هه | Heh | Heh. | Half-smirk with one corner of the mouth, unimpressed eyes |
| R147 | على أساس | 3ala asas | As if! | Mocking squint, lips twisted to one side, head tilted |
| R148 | عادي | 3ady | Whatever | Indifferent blank look, tiny shrug |
| R149 | ولا يهمني | Wala yhemmeny | Don't care | Looking up and away, eyes closed, whistling |
| R150 | مسرحية | Masra7eya | What a performance | Unimpressed theater-critic face, monocle, eyebrow raised |

### F7 · محتار · Confused & Thinking

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R151 | مش فاهم | Msh fahem | Don't get it | Squinting, head tilted, ? mark above the head |
| R152 | ها؟ | Ha? | Huh? | Blank open-mouth confusion, one eyebrow raised |
| R153 | ثانية واحدة | Sanya wa7da | One second | Index finger raised, eyes closed in thought |
| R154 | خليني أفكر | Khaleeny afakkar | Let me think | Hand on chin, eyes looking up |
| R155 | فكرة! | Fekra! | Idea! | A glowing lightbulb above the head, excited wide eyes |
| R156 | يعني إيه؟ | Ya3ny eh? | Meaning what? | Confused frown, palms up beside the face |
| R157 | مش عارف | Msh 3aref | I don't know | Crooked mouth, shoulders raised to the ears |
| R158 | محتار | Me7tar | Torn | Eyes looking left and right, biting lip |
| R159 | إزاي يعني؟ | Ezay ya3ny? | How though? | Squinted eyes, open-palm questioning gesture |
| R160 | استنى أفهم | Estanna afham | Wait, let me understand | Fingers rubbing the forehead, eyes closed |
| R161 | قول تاني؟ | 2ool tany? | Say that again? | Hand cupped behind one ear, squinting |
| R162 | بحسبها | Ba7sebha | Calculating | Eyes looking up, floating abstract arrows and geometric shapes around the head |
| R163 | منطقي | Mante2y | Makes sense | Thoughtful nod, pursed lips, eyebrows raised |
| R164 | مش متأكد | Msh met2aked | Not sure | Wavy grimace, flat hand wobbling "so-so" near the face |
| R165 | سؤال حلو | So2al 7elw | Good question | Impressed thoughtful look, finger pointing up, eyebrows raised |
| R166 | دماغي لفّت | Demaghy laffet | My head is spinning | Dizzy spiral eyes, wobbly smile |
| R167 | مين قال كده؟ | Meen 2al keda? | Who said that? | Skeptical squint, head pulled back |
| R168 | طب وبعدين؟ | Tab w ba3deen? | And then what? | Curious impatient face, eyebrows up, palms open |
| R169 | ممكن | Momken | Maybe | Lips pushed to one side, eyes sideways, head tilted |
| R170 | نسيت | Neseet | I forgot | Palm on forehead, wincing smile showing teeth |
| R171 | اتلخبطت | Etlakhbatt | Mixed up | Crossed eyes, a tangled scribble cloud above the head |
| R172 | مركّز | Merakkez | Focused | Laser-focused narrowed eyes, tip of the tongue out |
| R173 | بحلل الموقف | Ba7allel el maw2ef | Analyzing the situation | Magnifying glass held to one eye, that eye hugely magnified |
| R174 | لقيتها! | La2etha! | Eureka! | Snapping fingers, eyes lit up, wide smile |
| R175 | ومالو | W malo | Why not | Considering face, lips pushed out, eyebrows up, slow nod |

### F8 · وشوش مصرية · Egyptian Faces

| # | Caption | Franco | Meaning | Face prompt |
|---|---|---|---|---|
| R176 | اصبر | Esbar | Wait! | Egyptian "wait" gesture: fingertips pinched together pointing up, shaken near the face, serious eyes |
| R177 | يا عم الحاج | Ya 3am el 7ag | Come on, man | Exasperated pleading face, both palms out |
| R178 | يا شيخ! | Ya sheikh! | Oh, come on! | Disbelieving amused smile, head shaking |
| R179 | يا دي النيلة! | Ya dy el neela! | Ugh, what a mess! | Grimacing "ugh" face, both hands raised beside the cheeks |
| R180 | ربنا يهديك | Rabena yehdeek | May God guide you (sigh) | Tired patient face, eyes looking up, deep sigh |
| R181 | يا ابني! | Ya ebny! | Oh, son! | Exasperated head shake, eyes closed, palm on forehead |
| R182 | حلاوتك | 7alawtak | Aren't you sweet (teasing) | Cheeky teasing grin, fingers pinching the air like a cheek-pinch |
| R183 | ما تقلقش | Ma te2la2sh | Don't worry | Reassuring calm smile, palm-down "relax" gesture |
| R184 | سيبها على الله | Sebha 3ala Allah | Leave it to God | Serene face, eyes closed, both palms open and facing up |
| R185 | ابعد عن الشر | Eb3ed 3an el sharr | Stay out of trouble | Innocent whistling face, eyes looking up and away |
| R186 | عشان خاطري | 3ashan khatry | Please, for my sake | Pleading puppy eyes, hands pressed together |
| R187 | يا بيه | Ya beih | Sir! (playful) | Mock-respectful head bow, hand on chest, cheeky smile |
| R188 | هشوف | Hashouf | I'll see (= probably not) | Vague noncommittal smile, eyes drifting sideways |
| R189 | ماشي الحال | Mashy el 7al | Getting by | Mild half-smile, flat hand wobbling "so-so" |
| R190 | يا صاحبي | Ya sa7by | My buddy! | Big friendly grin, fist on chest |
| R191 | سامحتك | Same7tak | I forgive you | Magnanimous closed-eye smile, one palm raised |
| R192 | يا فرحة ما تمت | Ya far7a ma tammet | Joy cut short | Smile collapsing into disappointment, one half of the face still smiling |
| R193 | هو ده الكلام | Howa da el kalam | Now you're talking! | Approving grin, nodding, pointing at the viewer |
| R194 | نورت مصر | Nawwart Masr | Welcome to Egypt! | Beaming welcoming smile, open palms beside the face |
| R195 | تعيش وتاكل غيرها | Te3eesh w takol gherha | Better luck next time | Consoling smile, gentle head tilt, thumbs up |
| R196 | ده أنا غلبان | Da ana ghalban | I'm just a poor guy | Innocent humble face, palms together, big round eyes |
| R197 | يلا سلام | Yalla salam | Bye! | Cheerful two-finger salute, wink |
| R198 | خلي بالك | Khally balak | Watch out | Warning look, index finger pulling down the lower eyelid |
| R199 | على راسي | 3ala rasy | With pleasure, gladly | Hand touching the top of the head, respectful smile |
| R200 | ابن بلد | Ebn balad | A true Egyptian | Proud confident grin, hand on chest, slight nod |

---

## 6. Export and naming

- **Specs:** same as `sticker-project.md` section 4. That's 512 × 512 WebP, transparent, ≤ 100 KB, with a 96 × 96 tray icon.
- **Folders:**
  ```
  stickers/05-faces/
  ├── raw/        # r001-raw.png (1024px or grid tiles)
  ├── captioned/  # r001-hhhhhh.png (512px)
  ├── export/     # r001-hhhhhh.webp (≤100 KB)
  └── trays/      # f1-tray.png … f8-tray.png (96×96)
  ```
- **Naming:** `r###-short-franco-name.ext`, all lowercase, with hyphens. Example: `r176-esbar.webp`.

## 7. Progress

| Pack | Generated | Captioned | Exported | Published |
|---|---|---|---|---|
| F1 Laughs & Joy | ☐ | ☐ | ☐ | ☐ |
| F2 Love & Sweet | ☐ | ☐ | ☐ | ☐ |
| F3 Shock & Surprise | ☐ | ☐ | ☐ | ☐ |
| F4 Angry & Annoyed | ☐ | ☐ | ☐ | ☐ |
| F5 Sad & Tired | ☐ | ☐ | ☐ | ☐ |
| F6 Sarcasm & Side-Eyes | ☐ | ☐ | ☐ | ☐ |
| F7 Confused & Thinking | ☐ | ☐ | ☐ | ☐ |
| F8 Egyptian Faces | ☐ | ☐ | ☐ | ☐ |
