# Draw on Notes

Highlight, comment and draw on Markdown notes. Your note files are never modified.

<img width="1919" height="1079" alt="image" src="https://github.com/user-attachments/assets/80d82284-761d-4b5a-a14b-bfc57741e6c1" />


Use this plugin to annotate an existing Markdown note. For a separate drawing notebook with page templates and PDF markup, use [Draw Notes](https://github.com/tanishdt/draw-notes-obsidian#readme).

## Install

### BRAT (recommended)
BRAT installs the plugin straight from this repository and keeps it updated.

1. In Obsidian, open **Settings > Community plugins > Browse**, then install and enable **BRAT**.
2. Run the command `BRAT: Add a beta plugin for testing`.
3. Paste `https://github.com/tanishdt/draw-on-notes-obsidian`, pick the latest version if asked, and add it.
4. Check that **Draw on Notes** is enabled under **Settings > Community plugins**.

### Manual
1. Download `main.js`, `manifest.json` and `styles.css` from the
   [latest release](https://github.com/tanishdt/draw-on-notes-obsidian/releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/draw-on-notes/`.
3. In Obsidian: Settings > Community plugins > reload the list > enable **Draw on Notes**.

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

Tanish Vijay, [tanish.digital](https://tanish.digital)

## Usage guide

[Annotate Markdown notes](https://tools.tanish.digital/blog/obsidian/draw-on-notes-obsidian/annotate-markdown-notes/). Shows how to highlight and draw over an existing Markdown note without changing it.

## Reuse and attribution

This plugin was created by [Tanish Vijay](https://tanish.digital/). Under the [MIT License](LICENSE), retain the original copyright and license notices in copies and substantial portions of the software.
