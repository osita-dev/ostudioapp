# Stage 04: Requirements

## Functional requirements

### Import

- FR-1: Select many files at once through a plus button. Photos only, videos only, or a mix are all valid. CONFIRMED
- FR-2: Read each file's duration, size, orientation, audio presence and capture time. Default order of the edit follows capture time (photo EXIF date, video creation date, file modified date as last fallback). DEFAULT
- FR-3: Music is uploaded by the user as an audio file. CONFIRMED

### Length

- FR-4: A length dropdown with Auto, 30s, 60s, 1:30, 2:00 (2:00 is the maximum). CONFIRMED
- FR-5: Options the uploaded footage cannot fill well are greyed out, not hidden, with a note such as 'add more clips for this length'. Tapping one shows suggestions (see FR-7, FR-8). CONFIRMED
- FR-6: When there is very little footage (for example two photos), 10s and 15s are added at the top of the list. Auto is the default and always works. CONFIRMED
- FR-7: Too little footage suggestions, first is default: (1) fit to what you have, (2) reuse clips with different parts and motion, (3) stretch with slower speed and longer holds within comfortable limits. DEFAULT
- FR-8: Too much footage suggestions, first is default: (1) pick the best clips and show which were skipped so they can be added back, (2) use everything in a fast montage, (3) suggest a longer length. DEFAULT

### Automatic trimming

- FR-9: Right after import, the system finds the usable part of each video using rules (see Stage 07). The user can still fine-trim in the editor. CONFIRMED
- FR-10: Analysis starts as soon as files are selected, while the user is still choosing a length.

### Automatic edit

- FR-11: The system builds the full edit from the files, length, music (if any) and the style.
- FR-12: A style (cinematic, energetic and others) is a bundle of presets for pacing, speed, camera moves, transitions, effects, sound effects and colour look. The user can switch style after the first build. CONFIRMED
- FR-13: Every slot shows its current effect, transition and speed, and each can be changed from a dropdown, after which the engine redoes only that part. CONFIRMED
- FR-14: Presets are one-tap. Keyframes are never exposed to the user. CONFIRMED

### Shuffle and locks

- FR-15: A shuffle button re-runs the engine with a new seed. It stays available after a style is chosen. CONFIRMED
- FR-16: Each slot has its own lock. Shuffle changes everything that is not locked. There are no special fixed positions for the opening or ending. CONFIRMED
- FR-17: A lock freezes only the clip and its trimmed part. The effect and transition around it can still change. CONFIRMED
- FR-18: Shuffle keeps the captured order by default and changes only the looks. A toggle next to the shuffle button, Keep order / Random order, lets the user randomize order. Locked slots keep their position either way. CONFIRMED
- FR-19: A locked slot still counts toward total length. Lock all and unlock all buttons exist. If everything is locked, shuffle says so instead of doing nothing. DEFAULT

### Sound

- FR-20: Auto-ducking: music lowers when a clip has speech and returns after. CONFIRMED
- FR-21: A slider balances music against the clips' original sound. CONFIRMED
- FR-22: A double tick (as in InShot) applies 'no original sound' to all clips. CONFIRMED
- FR-23: Each transition preset can carry a sound effect (for example a whoosh with a snap zoom) that is placed automatically. CONFIRMED

### Canvas

- FR-24: The default canvas is 9:16 portrait. Photos and clips of other shapes are fitted with a blurred background fill. CONFIRMED

### Editing

- FR-25: Undo and redo. CONFIRMED
- FR-26: A normal timeline for manual adjusting: trim handles, reorder, delete, add more media with the red plus button.
- FR-27: Basic animated text (titles). Other motion graphics later.

### Saving and export

- FR-28: Projects save as drafts on the user's device, no account. CONFIRMED
- FR-29: Export as MP4 with the options InShot shows: resolution, frame rate, format, estimated file size. Default 1080x1920, 30 fps. DEFAULT
- FR-30: Preview uses lower quality for speed. Export uses full quality. CONFIRMED

### Responsive

- FR-31: Phone first. On tablet and desktop the preview and timeline get more room and the tools move to a side panel. CONFIRMED

## Non-functional requirements

- Never freeze the UI. Heavy work runs in Web Workers.
- Memory safe on mid-range phones: preview capped near 720p, one source clip decoded at a time during export, every decoded frame closed immediately.
- Works offline after first load (PWA shell). Nothing is sent to a server.
- Browsers (DEFAULT): Chrome on Android and desktop Chrome/Edge first. iPhone Safari after testing on a real device. Detect features at runtime and show a clear message when something is unsupported.
- All tunable numbers live in one config file, not scattered in code.
- Basic accessibility: keyboard reachable on desktop, labels on icon buttons, sufficient contrast.
