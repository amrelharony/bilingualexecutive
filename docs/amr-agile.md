# Amr in the book toolkit

The visual reference is [Agile Toolkit](https://agile.amrelharony.com/). The browser comparison used a fresh session at phone and desktop widths. The [source snapshot](https://github.com/amrelharony/agile-toolkit/tree/498ebcda7ed7f2e683126b07c8dc50c0a98502ea/src/components/agent/mascot) supplied the drawings and frame timings.

## What travels with Amr

| Interaction | Agile Toolkit | Book app |
| --- | --- | --- |
| At rest | Six base frames in four seconds, including a short blink | Same timing. Quiet, Professional and reduced motion use a stationary resting frame. |
| Looking | Sixteen directions around the face, with a 48-pixel dead zone | The same directions and dead zone, with a small margin between sectors. Enabled tilt can direct the gaze. |
| Tap | Opens the tool finder, with a short contact reaction | Opens chat immediately. Home includes eight common tasks, search and a composer. Playful transfers the touch reaction to the chat character. |
| Hold | Offer and complete a high-five | A hand or jacket hold offers a high-five. Head and shoes have their own responses. |
| Drag | Lift, swing, fall or fly, land and dock | Playful uses the illustrated movement sequence. Balanced keeps the exact drop point. The More menu provides four corners and Automatic. |
| Idle | Time, weather, celebrations, small gestures and spontaneous movement | Existing book clock, weather, calendar, fasting, typing and quiet safeguards take precedence. Some scenes have book-specific illustrations and captions. |
| Tools | Reactions tied to Agile workspaces | The book’s registered Executive outfits, props, comparison history and tool-specific results stay in place for active tools. |
| Scenes | Searchable gallery with seven groups | All 133 gallery entries plus relevant Today choices. Play once on the page, or in chat when the companion is off or overlapping a control. |
| Conversation | Paper panel, ink border, shortcut, scenes and enlargement | Matching visual treatment with an accessible dialog, book search, voice, privacy, modes and result cards. The phone avatar uses header space to keep the composer unobstructed. |

Try [the Amr entry link](https://bilingualexecutive.amrelharony.com/?amr=1). Select **More options** to switch to **Executive Amr** or reposition the character. Ctrl or Command with J toggles the panel outside active editors. The book’s original preferences still govern automatic activity, sound and motion permissions.

## Artwork and playback

The 1× WebP files under `assets/agile-amr/` are byte-for-byte copies of the selected [public sprite sheets](https://github.com/amrelharony/agile-toolkit/tree/498ebcda7ed7f2e683126b07c8dc50c0a98502ea/public/mascot). Each name includes the first eight characters of its SHA-256 digest. The source also supplied the Shantell Sans semibold font. Its [Open Font License](../assets/agile-amr/OFL.txt) accompanies the font.

The runtime manifest combines the source pack lookup, scene clips, companion names, expansion titles and thumbnail indices. Base cells measure 192 by 208 and have 16 pixels of reserved headroom on the 192 by 224 drawing surface. The page button keeps the book's original dimensions. Painting one cell at a time keeps adjacent frames outside the canvas. Scene sheets load on demand and are released after playback. There is no runtime dependency on the reference site.

The book's animation clock still handles visibility, interruption and reduced motion. The existing phoneme clock selects four mouth frames across six speaking poses. The app keeps its own chat and sync endpoints. No visitor data is shared with Agile Toolkit.

## Verification

Run `node --test scripts/test-amr-agile.cjs` for sheet hashes, cell bounds, gallery coverage, timing, gaze and interaction safeguards. Run `npm run build`, `node .github/scripts/validate.mjs` and `node --test scripts/test-*.cjs` for the full regression suite.

Manual checks should include opening a fresh link, tapping Amr once, searching for a task, opening a saved result, changing corners with a draft present, selecting Dinosaur Priorities and switching appearances. Check both a clear corner and a form occupying that corner. Use Playful to check the lifted pose and the landing sequence. In Quiet or with reduced motion, a scene should use its representative still.
