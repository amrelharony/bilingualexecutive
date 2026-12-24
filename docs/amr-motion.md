# How Amr responds

We observed the Agile Toolkit mascot in a desktop browser and a phone-size touch browser. We recorded the changes in the visible figure during each gesture, including what happened after release. The timings below are observations from those sessions. [Agile Toolkit](https://agile.amrelharony.com/)

![Amr reacts to a head pat, gives a high-five, takes notes and jumps for joy.](amr-gestures.gif)

| Gesture | What the Agile mascot did | What to try in the book app |
| --- | --- | --- |
| Approach and linger | The head followed the pointer. A quick approach startled him. A still pointer over him for about 1.2 seconds brought out a bashful expression. | Move the pointer across the page. His head and eyes follow it in eight directions. A fast approach can startle him and lingering over him prompts him to cup his ear. |
| Touch the head or body | Touching the upper third or stroking the head prompted a pat. A body poke made him recoil. Repeated taps produced other reactions. | Tap or click once anywhere on Amr to open chat. Stroke across his hair with the pointer for a head-pat reaction. |
| Hold | After about half a second with no movement, he raised a hand for a high-five. | Press and hold the figure for half a second. Hold a hand for a high five, the hair for a pat, beside the ear for a cupped listening hand or a shoe to make him step aside. Release to finish the gesture. This works beside an open tool too, and a hold on the prop shows what the tool does. |
| Drag and release | The feet lifted, and the body swung as direction or speed changed. A gentle drop and a quick flick produced different airborne poses before the knees absorbed the landing. | Drag him up, down, sideways or diagonally and release him at the spot you want. He leans as you pull, swings when you change direction and hangs when you stop. Let go gently in the air and he drops to the floor, finds his feet and walks to the corner. Release him in the top quarter of the page, or flick him towards the top, and he stays there. The arrow keys move him too. In Book 2 and on the author pages he always walks back to his own corner. |
| Leave the page quiet | Idle frames mixed blinks and weight shifts with longer activities. One uninterrupted visit included lunch, a yawn and a review of his notes. The lunch drawings held for roughly a second at a time. | Amr stands, breathes, shifts his weight, puts his hands in his pockets, sets a cuff right and glances around, never twice in the same way. After 45 quiet seconds he yawns, and after about 90 he naps on his feet. Move, scroll or type and he wakes, stretches and carries on. In a tool he stays ready while you read or enter information. |
| Play an audio lesson | We did not see this in the Agile mascot. | Start a recording. He puts his headphones on, nods along and takes them off when it stops. In a Book 1 chapter this needs a window at least 1340 pixels wide, because he stands beside the page. |
| Point at a link | We did not see this in the Agile mascot. | Rest the mouse on a link or button. He leans towards it, shades his eyes and presents it. |
| Download, copy or watch | We did not see this in the Agile mascot. | Download a book and he catches it. Copy a passage and he pockets a strip of paper. Open a trailer and he brings popcorn. |
| Change the theme | We did not see this in the Agile mascot. | Switch between light and dark. He pulls the cord of a small lamp, off or on. |
| Scroll fast, leave or return | We did not see this in the Agile mascot. | Race down a long page and the wind takes his blazer. Move the mouse out of the page and he waves goodbye. Come back to the tab after 12 seconds or more and he jumps for joy. |
| Tap him three times quickly | Repeated taps produced other reactions. | Tap his portrait in the chat, or Amr himself on the author pages. He knocks on the other side of the glass. |
| Use phone motion | After permission, controlled orientation and acceleration readings produced gaze changes, surprise, flight and a landing. | Open chat on a supported phone and select **Allow tilt**. **Not now** dismisses the offer. Both books remember the grant in this tab, and Settings can turn it off or enable it later. Hold it comfortably to set the starting angle, then tip it gently to guide his gaze. A sudden change can startle him. |

## While using a tool

Each of the 163 tools has eight drawings of its own. In Experience Gap, Amr checks his phone while he steps across two blocks. In Pilot ROI, he works his calculator. When a tool commits a result, the caption reports a value or label from that tool. Amr presents his prop for an informational result, smiles at a favorable verdict, or inspects it closely when the result calls for attention. Tap Amr to open chat and read the latest result again. The chat also has a searchable tool directory.

He also answers you while you work. Move a slider and his eyes follow the thumb. Type and he leans in and reads along. Rest the mouse on a slider, field or chart and he studies it, reaches for his prop or shows it to you. Press a button and he presses one in the air. Press the same button four times quickly and he knocks on the glass. Give him a few quiet seconds and he tries the prop himself. After a poor result he only studies and tries his prop. Copying a passage, changing the theme, and leaving or returning to the page work inside a tool too.

Complete another run of the same task and tap **What changed?** to see the difference. In Experience Gap that can be a change in the gap index. In Daily Insight it can be the difference between a missed answer and a correct one. **What should I try next?** uses the tool’s recommendation or guidance. An identical rerun stays quiet, and starting a different task gives it a fresh comparison. The last completed result per task survives reloads and app restarts. Return to the tool and tap Amr to see the saved result and its completion time.

To compare a phone run with a desktop run, open **Settings → Saved tool results → Link a phone with QR** on the desktop. Scan with your phone’s camera, open the link and tap **Link this phone**. Rerun the same task there and ask Amr **What changed?** Each QR works once and expires after five minutes. Manual linking and unlinking are available in the same menu.

![Amr with the blocks of Experience Gap, the Daily Insight newspaper, the Lab Audit flask and the Pilot ROI calculator. Each stage is labeled.](amr-tool-props.gif)

The preview cycles through all three result poses. To try one on your phone, open **Daily Insight** and answer a question. After a correct answer, Amr smiles and the caption shows the XP you earned. After an incorrect answer, he looks back at his newspaper and the caption shows 0 XP.

## Artwork and playback

Every sheet in `assets/companion/motion/` is one continuous movement in eight drawings, and every sheet in `assets/companion/tools/` holds rest, reach, touch, use, done, present, approve and inspect for one tool. They play exactly as drawn. One more sheet, `stand.webp`, holds the parts of his standing figure, so his head, eyes, arm and weight move separately. `lips.webp` holds the six mouths he speaks with. When one drawing follows another, the new head starts where the old one was and settles, so he does not jump. While he does anything else beside an open tool, its prop stays where it is. The older scene drawings in `scenes/`, `life/` and `executive/` set his head straight on his collar and bend at measured joints. Where a finished drawing shows the same thing it takes over, cell by cell (`redraw` in `js/mascot/amr-art.js`). The rest play for the weather, an occasion, a milestone or on request, and he never picks one as a pastime. To bring one back, add its new sheet there. The browser loads a sheet when it is needed. The player suspends playback offscreen and in background tabs. With reduced motion enabled it displays one representative drawing for each action. Sound starts off.

We checked Amr’s face against the original portrait and the approved standing illustration, using enlarged crops to compare his hairline, eyes and smile. For poses where a visor, camera or binoculars cover part of his face, we also inspected the full figure. We checked the Daily Insight reactions in the app at 320 and 390 pixels wide.

Use the front-facing standing drawing to check new upright poses at their actual display size. The distance from the crown to eye level is about 15% of Amr’s standing height, and the belt-to-sole distance is about 40%. Compare the hands and shoes across successive poses as well. A tilt of the head or a bent knee changes these measurements naturally. The dawn alarm, June 30 rosette and storm jacket show the adjustments side by side. [Compare the figures](amr-figure-comparison.webp)

The bookmark and afternoon-tea poses use the same standing reference. In a 192 × 256 frame, the reference head measures about 62 pixels across the temples. The artwork includes this adjustment so resting, working and reacting use the same scale on a phone. [See the bookmark and tea comparison](amr-head-comparison.webp)

To verify the shipped artwork, run `node scripts/register-amr-sprites.cjs --check`. To rebuild the older scene drawings, use a checkout containing the source commit named in `scripts/amr-head-registration.json`, install Sharp with `npm install --no-save --package-lock=false sharp@0.35.5`, then run `node scripts/register-amr-sprites.cjs`.

## Weather, time and holidays

On the Book screen, open **Settings → Amr scenes** and choose an action to join him. The actions follow Cairo time, live Open-Meteo weather and the calendar. Take tea in the afternoon, pack up with him near the forecast sunset, or look up at the stars on a clear night. On Earth Day you can water the seedling. During Ramadan he brings out the dates after sunset. When a solar reading is unavailable, the evening invitation opens at 8 p.m. Cairo time.

The clock and calendar work offline. Weather invitations appear with a current reading. After a glance toward you, Amr resumes the illustration where he left off. You can tap him at any time to open chat. [Try all the scenes](https://bilingualexecutive.amrelharony.com/docs/amr-scenes.html) · [Open-Meteo forecast data](https://open-meteo.com/en/docs)
