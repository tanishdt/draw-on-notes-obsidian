# Draw on Notes

Highlight, comment and draw on Markdown notes. Your note files are never modified.

## Install
1. Get `main.js`, `manifest.json` and `styles.css` from the latest release (or build them, see below)
   and put them in `<your vault>/.obsidian/plugins/draw-on-notes/`.
2. In Obsidian: Settings > Community plugins > reload the list > enable **Draw on Notes**.

## Use
- **Highlight:** select text (editing or reading view) and pick a colour in the pop-up.
- **Comment:** select text and press **Comment**, then type in the side panel.
- **Open a comment:** click the highlight in reading view, or Ctrl/Cmd+click it in editing view.
- **Draw:** press the pencil icon in the ribbon (switches to reading view). Pen, marker, eraser,
  colours, thickness, undo/redo. Esc exits.
- **Export:** the panel's "Export to note" collects quotes and comments into a new note.
- **Stylus:** turn on "Draw with stylus only" in settings so fingers scroll.

Commands for each action can be given hotkeys under Settings > Hotkeys.

## Limits
- Drawings show in reading view only. Each stroke follows the paragraph it started on; if the
  window width changes and the text re-wraps, ink can drift from the exact words.
- A highlight whose text you rewrite is listed as "text not found".
- Text inside embeds, math and some tables may not highlight reliably.
- Reading view highlights need iOS/iPadOS 17.2 or later.
- Annotations are not included in PDF export.

## Data
Everything is stored in `.obsidian/plugins/draw-on-notes/data.json`. Back it up with your vault.
When updating, replace only `main.js`, `manifest.json` and `styles.css`.

## Develop
    npm install
    npm run build
    npm test

## Author

Tanish Vijayvargiya, [tanish.digital](https://tanish.digital)
