# Amr interaction audit · 13 December 2026

Compared the [Agile Toolkit](https://agile.amrelharony.com/) with [the book app](https://bilingualexecutive.amrelharony.com/?amr=1). The reference checkout was `498ebcd` and the book baseline was `da353e7`. Live checks used Chrome on a Samsung Galaxy S23 Ultra, plus desktop and phone browser layouts. The comparison covers interaction behavior. The book retains its own illustrations, outfits, speech controls and tool meanings.

## What changed

| Interaction | What the comparison found | How the book responds now |
| --- | --- | --- |
| Short drag | The same 11 px movement on the S23 lifted Agile’s Amr but opened chat in the book. | Tap, hold and drag now share the 8 px movement threshold. A drag suppresses the release click. |
| Tapping and playing | Both distinguish a head pat from a body poke. Agile lets the visitor continue a series inside the panel. | The first tap opens chat. Continue on the portrait with less than a second between taps. Three tickle him, seven make him dizzy. Repeated pokes gradually wear out his patience. |
| Holding | Agile offers a high-five at 500 ms. | Hold his hand for a high-five. Head and shoe holds keep their book reactions. In a tool, a hold demonstrates the prop without entering data. |
| Moving and landing | Agile docks to a corner by keyboard or after a drop. | Playful adds corner arrows, a short landing, a first corner acknowledgement, and distinct slower and faster releases. Balanced retains precise positioning. |
| Hover and pointer | A still mouse makes him bashful, directional strokes prompt pats and nearby circles or zigzags invite play. | The book preloads the relevant gesture on approach. A stroke has priority over a shy hover. Controls, active work and reduced motion take precedence. |
| Inert taps and help | Three stationary taps can mean someone expected an action. | A short, rate-limited Playful offer on inert content. It cannot launch a dialog, take focus or submit a form. |
| Phone motion | Agile distinguishes inversion from relative tilt, isolated knocks from shaking, and a phone at rest from one just picked up. | Playful and Enable tilt work together. Added orientation-aware inversion and recovery, flat rest, impact filtering, Z-axis shakes, rotation glances and recovery from missing samples. The reading and tool guards stay active. |
| Attention | Agile varies its timing with the session. A fixed cooldown in the book could suppress recovery. | Recent play, pats, thanks and startling events influence idle timing in memory. Sustained reading and typing leave more space. Offline and power recovery can follow their own alerts. |
| Focus and typing | A focused editor previously blocked even a glance. | Playful can look toward a desktop field without reading the text. A long-writing cue waits for a safe pause. Passwords, active tools and chat retain priority. |
| Idle and return | A mouse could fail to wake the idle sequence once its two invitations were used. | Activity wakes or resettles him without repeating invitations. A flat phone can rest sooner. A morning stretch and return wave use the existing artwork. |
| Chat | Selecting a scene could cancel an answer in progress. | An active reply survives scene selection. The portrait reflects writing, pauses, thanks and concern. Voice playback has priority. |
| Search and scenes | Agile has local play commands and scene shortcuts. | In Ask, try `/dance`, `/play`, `/play high-five` or `/play x001` through `/play x124`. Aliases reuse appropriate book scenes, so some share artwork. Availability rules still apply. The scene picker supports keyboard navigation and spoken search announcements. |
| Tools | The reference distinguishes genuine completions from ordinary activity. | A run of three positive results in five minutes can earn one brief Playful response. A comparison, warning, repeated receipt, lookup or preview cannot manufacture a win. A tool-specific response wins when applicable. |
| Keyboard play | Agile recognizes the Konami sequence. | Outside inputs and controls, ↑ ↑ ↓ ↓ ← → ← → B A prompts a brief reaction. No typed history or new rewards are stored. |

## What stays different

- The book keeps Amr anchored during scrolling and preserves his size through rotation. Agile can shift position as the browser chrome and page change. Balanced was the default at the time of this audit. Since 23 December 2026 Playful is the default, because the settings now offer a single motion switch.
- The first tap opens the existing chat immediately. The portrait handles further taps while the chat is open. In a tool, the relevant result or demonstration always comes first.
- The book has its own scene library, progress system and task-specific props. Agile’s wardrobe, aura colors, XP, ambient audio and automatic roaming were left out. Quiet and reduced motion stay still. Sound remains off by default.
- The tests used isolated tabs. Local settings and test data were kept separate from the reader’s saved app state. No test question was submitted to a live assistant.

## Verification and limits

On the physical S23 Ultra, Chrome ran the actual Agile and book pages. The baseline and the candidate were compared using the same browser touch events. The candidate used local script overrides in the test tab before deployment. It kept a 48 × 64 CSS pixel figure at an 8 px bottom gap in both orientations. Real tilt moved left and right, then returned to neutral. Touch checks covered scrolling in both directions, head pats, high-five, short drag, repeated taps, slow drop, quick throw, chat commands and Swamp Detector’s demo.

Desktop checks covered hover, strokes, circles, zigzags and chat. A follow-up S23 session captured physical shakes, pickup from a flat surface and holding the handset top-down. The rendered frames confirmed the dizzy reaction, upside-down hold and upright recovery. A second pickup during a yawn exposed a priority conflict. A deliberate pickup now takes precedence over idle gestures. Sensor tests also cover knocks, interrupted motion, diagonal shake and rotation.

Chrome's isolated S23 test tab went offline and reconnected while the phone’s other connections stayed available. The check verified the actual expression and acknowledgement frames. A network change while seated and a short second outage exposed missed reactions. Playful now prepares both animation sheets when online unless data saving is enabled. Acknowledgements follow a recognized loss even when connectivity returns quickly. Active tools, typing, prolonged absence and reduced motion still take precedence. Power changes, long timers and streaming responses used controlled tests. The numbered aliases were checked as a mapping, with a sample played interactively. They were not all individually watched on the phone.

On the published version the handset completed the full five-frame pickup reaction after a fresh rest. A physical shake, a face-down return and two top-down holds also registered. The top-down test worked with Android reporting either portrait or landscape. A timed browser replay verified that pickup now interrupts the yawn without a second startle.

The S23’s Chrome test tab also acknowledged a brief outage while Amr was seated and returned him to the seat. During the separate device-wide test the reader reported switching off the phone’s connections and restoring them, but Chrome recorded no additional offline event in the tab. Amr now also checks the connection when Chrome regains focus, resumes a page or reports a transport change. Android subsequently showed no default network while Chrome still reported online and the site timed out. With the checkout served to the isolated tab and Android offline, a focus check failed twice and Amr played the full offline expression. On touch devices in Playful, an ambiguous handoff or failed asset can trigger up to two same-origin HEAD requests for /robots.txt. They omit credentials, referrer and app data. Any HTTP response establishes reachability. After a failure a later interaction can check again. No background polling is used. Data saving, hidden pages, dialogs, focused editors, active tasks and reduced motion suppress the checks. The offline reaction requires an already loaded app.

To repeat local verification, run `npm run build`, `node .github/scripts/validate.mjs` and `node --test scripts/test-*.cjs`. The interaction, motion, life and chat suites contain the boundary cases.
