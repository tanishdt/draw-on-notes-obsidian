import { ItemView, WorkspaceLeaf, setIcon } from "obsidian";
import type DrawOnNotesPlugin from "./main";
import { COLORS, Color } from "./types";

export const PANEL = "draw-on-notes-panel";

export class AnnotationPanel extends ItemView {
  constructor(leaf: WorkspaceLeaf, private plugin: DrawOnNotesPlugin) { super(leaf); }
  getViewType() { return PANEL; }
  getDisplayText() { return "Annotations"; }
  getIcon() { return "highlighter"; }
  async onOpen() { this.render(); }

  render(focusId?: string) {
    const root = this.contentEl;
    // Don't rebuild under the user's cursor while they type a comment.
    if (!focusId && root.contains(root.ownerDocument.activeElement) && root.ownerDocument.activeElement?.tagName === "TEXTAREA") return;
    root.empty();
    root.addClass("im-panel");
    const file = this.plugin.currentFile();
    if (!file) { root.createEl("p", { text: "Open a note to see its annotations." }); return; }
    const note = this.plugin.data.notes[file.path];
    root.createEl("h4", { text: file.basename });
    if (!note?.highlights.length && !note?.strokes.length) {
      root.createEl("p", { text: "No annotations yet. Select some text to highlight it." });
      return;
    }
    const actions = root.createDiv({ cls: "im-actions" });
    actions.createEl("button", { text: "Export to note" }).addEventListener("click", () => void this.plugin.exportNotes(file));
    if (note.strokes.length) {
      const clear = actions.createEl("button", { text: `Clear drawings (${note.strokes.length})` });
      clear.addEventListener("click", () => {
        if (clear.dataset.sure) this.plugin.clearStrokes(file.path);
        else { clear.dataset.sure = "1"; clear.setText("Click again to clear"); }
      });
    }
    for (const h of [...note.highlights].sort((a, b) => a.anchor.hint - b.anchor.hint)) {
      const card = root.createDiv({ cls: "im-card" });
      card.style.setProperty("--im-dot", COLORS[h.color]);
      const quote = card.createDiv({ cls: "im-quote", text: this.plugin.quoteText(file.path, h) });
      quote.addEventListener("click", () => void this.plugin.jumpTo(file, h));
      const box = card.createEl("textarea", { attr: { placeholder: "Add a comment", rows: "2" } });
      box.value = h.comment;
      box.addEventListener("input", () => { h.comment = box.value; this.plugin.changed(false); });
      // Delayed, so a click on a button in this card isn't lost to the rebuild.
      box.addEventListener("blur", () => window.setTimeout(() => this.plugin.repaint(), 250));
      const row = card.createDiv({ cls: "im-row" });
      for (const c of Object.keys(COLORS) as Color[]) {
        const dot = row.createEl("button", { cls: `im-dot${h.color === c ? " is-on" : ""}`, attr: { "aria-label": c } });
        dot.style.setProperty("--im-dot", COLORS[c]);
        dot.addEventListener("click", () => { h.color = c; this.plugin.changed(); });
      }
      const del = row.createEl("button", { cls: "im-delete", attr: { "aria-label": "Delete highlight" } });
      setIcon(del, "trash-2");
      del.addEventListener("click", () => this.plugin.removeHighlight(file.path, h.id));
      if (h.id === focusId) { box.focus(); card.scrollIntoView({ block: "nearest" }); }
    }
  }
}
