# Amr in the book toolkit

The [Agile Toolkit](https://agile.amrelharony.com/) informed the interactions, chat layout and task search. The page, chat, speech, scene picker and tool demonstrations use the book's own illustrations and animation system. The only files retained in `assets/agile-amr` are the Shantell Sans font and its [Open Font License](../assets/agile-amr/OFL.txt).

## Controls

- Tap Amr to open chat. Ctrl or Command with J toggles chat outside editors. More options offers the four corners and automatic placement. In Balanced, drag or use the arrow keys for precise placement. In Playful, the arrows move between corners. Shift plus an arrow moves by 40 pixels.
- Hold Amr in an open tool to watch a short demonstration with that tool's own props. A demonstration plays neutral frames only. It never records work, creates a result or changes sync state.
- Elsewhere, hold his hand for a high-five, his head for a pat or his shoes for a surprised reaction. Playful adds movement when thrown and more spontaneous reactions.
- Choose Scenes to browse the book artwork. The current time, weather and calendar can supply additional choices. Check the seasonal setting and fasting rules when displaying and playing scenes.
- In Balanced, Amr follows touches, mouse movement and scroll direction. After a short greeting and another quiet gesture he rests until a new interaction. Idle scenes yield to tool work, text entry and cautious results. Quiet and reduced motion keep the artwork still.

## Amr 11

Open a tool, edit a field and tap Amr. **Walk me through** starts from that control. The spotlight points to the form and **Take over** returns focus to the field. A separate example never writes to your draft. After a run, tap Amr to review the result and open **Numbers** for the model, previous comparable reading and alternatives where available. Decision reviews cover the choice already made.

- **Mystery Shop** breaks down the weighted gap between the two journeys.
- **Fintech Immune** compares capability and threat scores.
- **ROI** tests a separate 10% increase in each eligible input. **Swamp Detector** tests a one-point change in each eligible dimension. These are sensitivity tests. They do not establish causality.
- Where an isolated calculation is unavailable, Amr uses the tool's guide, observed output and next step. Previews do not create a personal baseline.

### Preferences and progress

Choose **Personality** in the chat's More options menu or Settings → Amr’s behavior. Mentor is the default. Executive shortens guidance, Friendly adds encouragement, and Silent keeps visual cues with optional text chat and dictation. Interaction style and reduced motion remain independent. **Lighter animation** reduces rendering work without changing sprite size.

Open **My progress & goals** for weekly targets, summaries, recent activity, experience and unfinished tools. Weeks run Monday through Sunday in local time. The four-week view uses retained readings, so it may undercount older activity. Summaries are opt-in and shown in the app. Ratings, weekly settings and unfinished tool bookmarks are local. A bookmark reopens a tool without copying typed values. Use the existing device handoff to move a draft.

### How reactions are chosen

Direct actions and genuine outcomes take priority over ambient reactions. A pause, a correction and a repeated slider experiment have separate cues. Amr does not announce observations or diagnose the reader's mood. Scrolls, typing and keyboard transitions suppress incidental gestures. A few consistent thumb taps influence the side of a chat action for this session only. Crossing the screen never changes the mascot’s saved position.

### Animation checks

Run `node --test scripts/test-amr-*-outcomes.cjs` for the behavior and registration checks, or `node scripts/check-amr-quality.cjs` for the sprite report. With Sharp available to Node, add `--pixels` for transparency, edge and contact checks. The gate verifies known artwork hashes, proportions, joint registration and motion geometry. Review new art visually against the reference before accepting a new hash. These checks cannot judge facial likeness on their own.

## Tool gestures

Balanced mode uses the six existing drawings for each tool. The hands reach, press, write, turn or release according to the control. The eyes lead the head toward the prop, then return to the reader for a presentation. Playful adds the illustrated effects. Quiet and Professional skip input gestures.

- In Mystery Shop, change your click count, then your rival's. Watch Amr shift his attention between phones. The final comparison uses the actual scores.
- In Fintech Immune, add a competitor and adjust threat and capability separately. A row edit is a draft. It does not create a saved result.
- In Working Software, choose an approach and continue to the next quarter. Amr presses and then turns the page. Neither action is an approval.
- The motion plan uses control types, fixed markup and coarse direction. It never holds typed text or the exact slider value. A native change paired with input does not restart the gesture.

## Direct interactions

- In Balanced and Playful, tap either side of Amr's head to see him lean that way in chat. A body tap gets a poke reaction or continues a scene already in progress. Keep tapping his portrait, leaving less than a second between taps. The third tap tickles him and the seventh makes him dizzy. The first tap always opens chat without waiting for a second tap.
- In Balanced or Playful, hold Amr's head, jacket or shoe for half a second and release to see a smile, a high five or a little hop. During tool work, a hold keeps its tool demonstration. A short tap still opens chat.
- Move a finger or mouse left, right, then left on a clear patch beside Amr or just above the phone navigation bar. Pause for him to wave back. Scrolling and crossing a button cancel the wave. Open **Amr’s scenes → Try a gesture** to play the four reactions from the keyboard or preview them on any screen.
- When you correct a field that received inline guidance and leave the field, Amr can give a small nod. He keeps the tool in hand and lets you keep typing without interruption.
- For a brief moment of eye contact in Balanced or Playful, pause the pointer over Amr’s face. On a phone, tap open reading space and lift your finger. He follows your touch, then looks back. Scroll, resume typing or tap a control to cancel. This uses the pointer and touchscreen only. No camera access is needed.
- On desktop, rest the mouse on him for 1.2 seconds or stroke across his head. Draw a small circle or zigzag nearby, away from links and controls. Amr leaves active tool work alone.
- In chat, Amr answers what is there: he points at search results and opens his hand toward a note. Listen takes priority. In the scene picker, use the arrow keys, Home and End to move and Escape to leave.
- Under **Settings → Amr’s behavior → Interaction style**, choose **Playful** for more of the Agile interactions. A slow drop settles in the nearest corner, and a faster throw follows a short arc. After a quiet stretch he yawns, sits and dozes until you return. Ordinary scrolling never moves him to a new spot. Three quick taps on an unresponsive area can prompt a single offer of help. Playful also notices long work sessions, changes in connectivity and, where the browser supports it, a low battery or a charger being plugged in.
- With **Enable tilt** on, Playful can also react when you pick up a phone that was lying still or turn a face-down phone back over. Motion samples and gesture histories stay in memory on the page.

## Visibility and motion

A scroll never scales or fades the illustration. The head follows the reading direction briefly with a cooldown. A new touch after scrolling takes priority over tilt. A steady phone angle releases the lean after 2.6 seconds, preserving calibration. The gaze and head joints also track 16 pointer directions and optional tilt. Amr keeps his current props. Touch phones use a 48 by 64 CSS pixel frame in both orientations.

In the automatic or bottom-right corner, phone navigation leaves room for Amr. Portrait tools at least 500 CSS pixels tall use the same space for a single chat control. The prompt follows the same example, result or saved comparison that chat can discuss. It contracts to the figure while the keyboard or zoom reduces available room. In tighter layouts or other manually chosen positions, the hit area excludes underlying controls. Moving the character never changes the input or result.

## Extra controls

In Ask, type `/dance`, `/play high-five` or `/play x001` through `/play x124`. These local commands use book scenes and stay out of the message history. In Balanced or Playful, try ↑ ↑ ↓ ↓ ← → ← → B A away from controls and text fields.

See the [interaction comparison and device checks](amr-interaction-audit.md) for differences from Agile.

## Verification

Run `npm run build`, `node .github/scripts/validate.mjs` and `node --test scripts/test-*.cjs`. The motion and presence suites cover gaze, gesture ownership, quiet modes, artwork, timing, gallery restrictions and demonstrations.

On [the live book](https://bilingualexecutive.amrelharony.com/?amr=1), scroll in both directions, open chat with a tap and play a scene. In Swamp Detector, hold Amr and release, move the accuracy slider to its end, then tap Amr. Check that the slider remains reachable, a long press leaves the form alone, and a short tap opens chat. Repeat in landscape and with reduced motion.
