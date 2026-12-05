# Keyflow — Typing Speed Lab

A responsive, front-end-only typing practice app built with HTML, CSS, and vanilla JavaScript. No application backend, account, or build step is required.

## Run locally

1. Extract the project ZIP.
2. Open `index.html` in a modern browser, or open the folder in VS Code and use a local static server such as Live Server.
3. Internet access is optional. The app attempts to load random public quotes; if the request is unavailable, it uses built-in offline passages. Google Fonts are also optional and fall back to system fonts.

## Included features

- Time tests: 15, 30, 60, 120 seconds, and 5 minutes.
- Word-count tests and short/medium/long quote practice.
- Easy, medium, and advanced passages.
- Live WPM, accuracy, errors, timer, progress, character highlighting, and session graph.
- Pause/resume overlay, restart, exit, and finish-early controls.
- Keyboard shortcuts: `Esc` exits, `Ctrl/⌘ + P` pauses/resumes, and `Ctrl/⌘ + R` restarts. Normal `Tab` navigation is preserved for accessibility.
- Dark/light theme and Mint, Violet, Ocean, and Coral accents.
- Typing font-size and caret settings, optional completion sound, and reduced visual effects.
- Daily practice goal, streak count, and locally calculated achievements.
- Practice history, WPM chart, keyboard accuracy heatmap, session mode filter, and CSV export.
- Shareable result text via the device share sheet or clipboard where supported.
- Local browser storage only. Data is not synchronized between browsers or devices.
- Responsive layouts, focus indicators, accessible status messages, and reduced-motion support.

## Data and privacy

Session history, preferences, and the daily goal are saved in the browser's `localStorage`. Clearing browser site data can remove them. The quote source is a public third-party endpoint; built-in passages are used when it cannot be reached. No user data is sent to an application backend.

## Validation notes

The JavaScript syntax check and static HTML ID-reference checks are run during packaging. Automated browser testing could not be completed in the packaging environment because browser navigation was blocked by its administrator policy. Please test the complete typing journey in your own browser before deploying publicly.
