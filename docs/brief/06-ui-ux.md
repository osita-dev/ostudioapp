# Stage 06: UI / UX

Reference: the InShot screenshot folder (see docs/reference/inshot/). Follow the structure and feel, use our own icons, colours and wording.

## Screens

1. **Home**
   - Warm gradient header with the app name and a settings icon.
   - A prominent plus / New button as the main action.
   - A drafts list below (thumbnail, date, length, three-dot menu for delete or duplicate).
   - No ads, no upgrade crown, no sign-in prompt.
2. **Picker**
   - Tabs for All, Video, Photo. Grid of thumbnails with a tick circle for multi-select and a selected count. Album switcher at the bottom. A single Add button confirms.
   - On web this is the file picker plus our own grid of the selected items (the browser does not expose a gallery).
3. **Length sheet**
   - A bottom sheet with the dropdown (Auto first). Greyed options show their note. A single Build button.
4. **Building screen**
   - A calm progress view with named steps. Cancel allowed.
5. **Editor (the main screen)**
   - Top bar: back arrow, help icon, Export on the right.
   - Preview canvas in the center, 9:16, with play/pause, current time and fullscreen.
   - Undo and redo near the controls.
   - A bottom tool row that scrolls horizontally: Style, Shuffle, Music, Sound, Text, Canvas, Effects, Speed (more later). Each opens a bottom drawer.
   - A timeline under the preview: slot thumbnails, a playhead in the middle, trim handles, a lock icon on each slot, the red round plus button at the left to add more media, and a music waveform row when music exists.
   - Tapping a slot opens its panel: Effect, Transition, Speed, Camera, Replace, Delete, Lock.
6. **Shuffle drawer**
   - Big Shuffle button, the Keep order / Random order toggle, Lock all and Unlock all.
7. **Sound drawer**
   - Music volume against original sound slider, auto-ducking switch, and a double-tick 'no original sound' option.
8. **Export sheet**
   - Rows for Resolution, Frame rate, Format, and Estimated size (as in InShot's export screen), with an Export button.

## Look and feel

Dark editor with a light preview area, a red circular add button, a mint/teal primary action button, rounded cards, and small icon-over-label buttons in the tool row. Home screen uses a warm peach/orange gradient. Treat these as DEFAULT starting values for our own design tokens (colours, radius, spacing defined once in Tailwind config).

Use shadcn/ui components (Drawer for bottom sheets, Dropdown, Slider, Tabs, Toast).

## Responsive behavior

- Phone: exactly the layout above.
- Tablet and desktop: preview on the left, timeline along the bottom with more room, tool panels in a side panel instead of bottom drawers. Same components and state.

## Microcopy tone

Short, calm, helpful. Examples: 'Add more clips for this length', 'Three photos make a good 15-second video', 'That's a lot of clips for 30 seconds. Try 60s or remove some', 'Everything is locked. Unlock a clip to shuffle'.
