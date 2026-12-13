# Amr in the book toolkit

The [Agile Toolkit](https://agile.amrelharony.com/) informed the interactions, chat layout and task search. The page, chat, speech, scene picker and tool demonstrations use the book's own illustrations and animation system. The only files retained in `assets/agile-amr` are the Shantell Sans font and its [Open Font License](../assets/agile-amr/OFL.txt).

## Controls

- Tap Amr to open chat. Ctrl or Command with J toggles chat outside editors. More options offers the four corners and automatic placement. Drag or use the arrow keys for precise placement.
- Hold Amr in an open tool to watch a short demonstration with that tool's own props. A demonstration plays neutral frames only. It never records work, creates a result or changes sync state.
- Elsewhere, hold his hand for a high-five, his head for a pat or his shoes for a surprised reaction. Playful adds movement when thrown and more spontaneous reactions.
- Choose Scenes to browse the book artwork. The current time, weather and calendar can supply additional choices. Check the seasonal setting and fasting rules when displaying and playing scenes.
- In Balanced, Amr follows touches, mouse movement and scroll direction. After a short greeting and another quiet gesture he rests until a new interaction. Idle scenes yield to tool work, text entry and cautious results. Quiet and reduced motion keep the artwork still.

## Visibility and motion

A scroll never scales or fades the illustration. The head follows the reading direction briefly with a cooldown. A new touch after scrolling takes priority over tilt. A steady phone angle releases the lean after 2.6 seconds, preserving calibration. The gaze and head joints also track 16 pointer directions and optional tilt. Amr keeps his current props. Touch phones use a 48 by 64 CSS pixel frame in both orientations.

In the automatic or bottom-right corner, phone navigation leaves room for Amr. Portrait tools at least 500 CSS pixels tall use the same space for a single chat control. The prompt follows the same example, result or saved comparison that chat can discuss. It contracts to the figure while the keyboard or zoom reduces available room. In tighter layouts or other manually chosen positions, the hit area excludes underlying controls. Moving the character never changes the input or result.

## Verification

Run `npm run build`, `node .github/scripts/validate.mjs` and `node --test scripts/test-*.cjs`. The motion and presence suites cover gaze, gesture ownership, quiet modes, artwork, timing, gallery restrictions and demonstrations.

On [the live book](https://bilingualexecutive.amrelharony.com/?amr=1), scroll in both directions, open chat with a tap and play a scene. In Swamp Detector, hold Amr and release, move the accuracy slider to its end, then tap Amr. Check that the slider remains reachable, a long press leaves the form alone, and a short tap opens chat. Repeat in landscape and with reduced motion.
