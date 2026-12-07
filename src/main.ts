import { Editor, MarkdownView, Notice, Plugin, PluginSettingTab, Setting, TFile, App, debounce } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { Anchor, anchorFromSource, locateInSource, projectMarkdown } from "./anchor";
import { InkLayer } from "./draw";
import { editorHighlights, refresh } from "./editor";
import { AnnotationPanel, PANEL } from "./panel";
import { anchorFromRange, clearReading, paintReading } from "./reading";
import { COLORS, Color, Highlight, NoteData, PluginData, newId } from "./types";

export default class DrawOnNotesPlugin extends Plugin {
  data: PluginData = { notes: {}, stylusOnly: false };
  private layers = new Map<MarkdownView, InkLayer>();
  private ranges = new Map<string, Range>();
  private popup: HTMLElement | null = null;
  private lastFile: TFile | null = null;
  private quotes = new Map<string, string>();
  private save = debounce(() => void this.saveData(this.data), 600, true);
  private repaintSoon = debounce(() => this.repaint(), 120, true);
  private observers = new Map<HTMLElement, MutationObserver>();

  async onload() {
    await this.load_();
    this.registerView(PANEL, (leaf) => new AnnotationPanel(leaf, this));
    this.registerEditorExtension(editorHighlights(this));
    // Remember each rendered block's source line so drawings can follow it.
    this.registerMarkdownPostProcessor((el, ctx) => {
      const info = ctx.getSectionInfo(el);
      if (info) el.dataset.imLine = String(info.lineStart);
      this.repaintSoon();
    });
    this.addSettingTab(new Settings(this.app, this));
    this.addRibbonIcon("highlighter", "Annotations", () => void this.openPanel());
    this.addRibbonIcon("pencil", "Draw on note", () => void this.toggleDrawing());

    this.addCommand({ id: "open-panel", name: "Open annotations panel", callback: () => void this.openPanel() });
    this.addCommand({ id: "toggle-drawing", name: "Toggle drawing mode", callback: () => void this.toggleDrawing() });
    this.addCommand({ id: "comment", name: "Comment on selection", callback: () => this.highlightSelection("yellow", true) });
    for (const color of Object.keys(COLORS) as Color[]) {
      this.addCommand({ id: `highlight-${color}`, name: `Highlight selection (${color})`, callback: () => this.highlightSelection(color) });
    }
    this.addCommand({ id: "export", name: "Export annotations to a note", callback: () => {
      const f = this.currentFile();
      if (f) void this.exportNotes(f);
    } });

    this.registerEvent(this.app.workspace.on("editor-menu", (menu, _editor: Editor) => {
      if (!_editor.somethingSelected()) return;
      menu.addItem((i) => i.setTitle("Highlight").setIcon("highlighter").onClick(() => this.highlightSelection("yellow")));
      menu.addItem((i) => i.setTitle("Comment").setIcon("message-square").onClick(() => this.highlightSelection("yellow", true)));
    }));
    this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => {
      if (leaf?.view instanceof MarkdownView) { this.lastFile = leaf.view.file; this.repaintSoon(); }
    }));
    this.registerEvent(this.app.workspace.on("file-open", (f) => { if (f) this.lastFile = f; this.repaintSoon(); }));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.repaintSoon()));
    this.registerEvent(this.app.vault.on("rename", (f, old) => {
      // Covers renaming a single note and moving a whole folder.
      for (const path of Object.keys(this.data.notes)) {
        if (path !== old && !path.startsWith(old + "/")) continue;
        this.data.notes[f.path + path.slice(old.length)] = this.data.notes[path];
        delete this.data.notes[path];
        this.save();
      }
      this.repaintSoon();
    }));

    this.registerDomEvent(document, "pointerup", (e) => this.onPointerUp(e));
    this.registerDomEvent(document, "selectionchange", debounce(() => this.showPopup(), 250, true));
    this.registerDomEvent(document, "keydown", (e) => this.onKey(e));
    this.app.workspace.onLayoutReady(() => {
      this.lastFile = this.app.workspace.getActiveFile();
      this.app.workspace.getLeavesOfType("markdown").forEach((l) => (l.view as MarkdownView).previewMode?.rerender(true));
      this.repaintSoon();
    });
  }

  onunload() {
    void this.saveData(this.data);
    this.layers.forEach((l) => l.destroy());
    this.observers.forEach((o) => o.disconnect());
    this.popup?.remove();
    clearReading();
  }

  private async load_() {
    this.data = Object.assign({ notes: {}, stylusOnly: false }, await this.loadData());
  }

  /** Called by Obsidian when sync changes data.json. */
  async onExternalSettingsChange() { await this.load_(); this.repaint(); }

  note(path: string): NoteData {
    return (this.data.notes[path] ??= { highlights: [], strokes: [] });
  }

  currentFile(): TFile | null {
    return this.app.workspace.getActiveViewOfType(MarkdownView)?.file ?? this.lastFile;
  }

  changed(repaint = true) {
    this.save();
    if (repaint) this.repaint();
  }

  private views(): MarkdownView[] {
    return this.app.workspace.getLeavesOfType("markdown").map((l) => l.view).filter((v): v is MarkdownView => v instanceof MarkdownView);
  }

  repaint(focusId?: string) {
    const targets: { root: HTMLElement; highlights: Highlight[] }[] = [];
    const views = this.views();
    for (const [view, layer] of this.layers) {
      if (!views.includes(view) || view.getMode() !== "preview") { layer.destroy(); this.layers.delete(view); }
    }
    for (const view of views) {
      const path = view.file?.path;
      if (!path) continue;
      const cm = (view.editor as any)?.cm as EditorView | undefined;
      cm?.dispatch({ effects: refresh.of(null) });
      if (view.getMode() !== "preview") continue;
      const scroller = view.previewMode.containerEl.querySelector<HTMLElement>(".markdown-preview-view");
      if (!scroller) continue;
      this.watch(scroller);
      targets.push({ root: scroller, highlights: this.data.notes[path]?.highlights ?? [] });
      let layer = this.layers.get(view);
      if (layer && layer.svg.parentElement !== scroller) { layer.destroy(); layer = undefined; }
      if (!layer) {
        layer = new InkLayer(scroller, view.contentEl, {
          strokes: () => (view.file ? this.data.notes[view.file.path]?.strokes ?? [] : []),
          setStrokes: (next) => {
            if (!view.file) return;
            this.note(view.file.path).strokes = next;
            this.save();
            this.refreshPanel();
          },
          stylusOnly: () => this.data.stylusOnly,
        });
        this.layers.set(view, layer);
      }
      layer.render();
    }
    this.ranges = paintReading(targets);
    this.refreshPanel(focusId);
  }

  /** Reading view renders lazily while scrolling, so repaint as blocks appear. */
  private watch(scroller: HTMLElement) {
    if (this.observers.has(scroller)) return;
    const o = new MutationObserver((records) => {
      const ours = (n: Node) => n instanceof Element && n.classList.contains("im-ink");
      const relevant = records.some((r) =>
        !(r.target as Element).closest?.(".im-ink") && ![...r.addedNodes, ...r.removedNodes].every(ours));
      if (relevant) this.repaintSoon();
    });
    o.observe(scroller, { childList: true, subtree: true });
    this.observers.set(scroller, o);
  }

  private refreshPanel(focusId?: string) {
    for (const leaf of this.app.workspace.getLeavesOfType(PANEL)) {
      if (leaf.view instanceof AnnotationPanel) leaf.view.render(focusId);
    }
  }

  async openPanel(focusId?: string) {
    let leaf = this.app.workspace.getLeavesOfType(PANEL)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false)!;
      await leaf.setViewState({ type: PANEL });
    }
    await this.app.workspace.revealLeaf(leaf);
    if (focusId) this.refreshPanel(focusId);
  }

  async toggleDrawing() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) { new Notice("Open a note first."); return; }
    if (view.getMode() !== "preview") {
      // Drawing needs the stable layout of Reading view.
      const state = view.leaf.getViewState();
      await view.leaf.setViewState({ ...state, state: { ...state.state, mode: "preview" } });
    }
    this.repaint();
    const layer = this.layers.get(view);
    layer?.setActive(!layer.active);
  }

  /** Anchor for whatever is selected in the active note. */
  private selectionAnchor(): { path: string; anchor: Anchor; rect: DOMRect } | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file) return null;
    const sel = view.contentEl.ownerDocument.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!view.contentEl.contains(range.commonAncestorContainer)) return null;
    let anchor: Anchor | null = null;
    if (view.getMode() === "preview") {
      const root = view.previewMode.containerEl.querySelector<HTMLElement>(".markdown-preview-view");
      if (root?.contains(range.commonAncestorContainer)) anchor = anchorFromRange(root, range);
    } else if (view.editor.somethingSelected()) {
      const e = view.editor;
      anchor = anchorFromSource(e.getValue(), e.posToOffset(e.getCursor("from")), e.posToOffset(e.getCursor("to")));
    }
    return anchor ? { path: view.file.path, anchor, rect: range.getBoundingClientRect() } : null;
  }

  highlightSelection(color: Color, comment = false) {
    const picked = this.selectionAnchor();
    if (!picked) { new Notice("Select some text first."); return; }
    const h: Highlight = { id: newId(), anchor: picked.anchor, color, comment: "", created: Date.now() };
    this.note(picked.path).highlights.push(h);
    this.save();
    document.getSelection()?.removeAllRanges();
    this.popup?.remove();
    this.repaint();
    if (comment) void this.openPanel(h.id);
  }

  removeHighlight(path: string, id: string) {
    const note = this.note(path);
    note.highlights = note.highlights.filter((h) => h.id !== id);
    this.changed();
  }

  clearStrokes(path: string) {
    this.note(path).strokes = [];
    this.changed();
  }

  /** Small colour bar next to a text selection. */
  private showPopup() {
    this.popup?.remove();
    this.popup = null;
    const picked = this.selectionAnchor();
    if (!picked) return;
    const bar = document.body.createDiv({ cls: "im-popup" });
    this.popup = bar;
    bar.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the selection
    for (const color of Object.keys(COLORS) as Color[]) {
      const b = bar.createEl("button", { cls: "im-dot", attr: { "aria-label": `Highlight ${color}` } });
      b.style.setProperty("--im-dot", COLORS[color]);
      b.addEventListener("click", () => this.highlightSelection(color));
    }
    bar.createEl("button", { text: "Comment" }).addEventListener("click", () => this.highlightSelection("yellow", true));
    const { rect } = picked;
    // Below the selection, so it doesn't collide with the system menu on phones.
    bar.style.left = `${Math.max(8, Math.min(window.innerWidth - bar.offsetWidth - 8, rect.left))}px`;
    bar.style.top = `${Math.min(window.innerHeight - bar.offsetHeight - 8, rect.bottom + 8)}px`;
  }

  /** Clicking an existing highlight opens its comment. */
  private onPointerUp(e: PointerEvent) {
    const target = e.target as HTMLElement;
    if (target.closest?.(".im-popup, .im-toolbar, .im-panel, .im-ink")) return;
    if (!document.getSelection()?.isCollapsed) return;
    const marked = target.closest?.<HTMLElement>("[data-im-id]")?.dataset.imId;
    // In the editor a plain click must still place the cursor.
    if (marked) { if (e.ctrlKey || e.metaKey) void this.openPanel(marked); return; }
    for (const [id, range] of this.ranges) {
      if (!range.startContainer.parentElement?.closest(".markdown-preview-view")?.contains(target)) continue;
      for (const r of Array.from(range.getClientRects())) {
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          void this.openPanel(id);
          return;
        }
      }
    }
  }

  private onKey(e: KeyboardEvent) {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const layer = view && this.layers.get(view);
    if (!layer?.active) return;
    const key = e.key.toLowerCase();
    if (key === "escape") layer.setActive(false);
    else if ((e.ctrlKey || e.metaKey) && key === "z") e.shiftKey ? layer.redo() : layer.undo();
    else if ((e.ctrlKey || e.metaKey) && key === "y") layer.redo();
    else return;
    e.preventDefault();
  }

  /** Readable quote: the source text if it can be found, otherwise the stored form. */
  quoteText(path: string, h: Highlight): string {
    const view = this.views().find((v) => v.file?.path === path);
    const source = view?.getViewData();
    if (source) {
      const range = locateInSource(projectMarkdown(source), h.anchor);
      if (!range) return `${this.quotes.get(h.id) ?? h.anchor.quote} (text not found)`;
      this.quotes.set(h.id, source.slice(...range));
    }
    return (this.quotes.get(h.id) ?? h.anchor.quote).replace(/\*\*|==|~~/g, "");
  }

  async jumpTo(file: TFile, h: Highlight) {
    let view = this.views().find((v) => v.file?.path === file.path);
    if (!view) {
      const leaf = this.app.workspace.getLeaf(false);
      await leaf.openFile(file);
      view = leaf.view as MarkdownView;
    }
    await this.app.workspace.revealLeaf(view.leaf);
    const range = locateInSource(projectMarkdown(view.getViewData()), h.anchor);
    if (!range) { new Notice("That text is no longer in the note."); return; }
    const from = view.editor.offsetToPos(range[0]);
    if (view.getMode() === "preview") view.setEphemeralState({ line: from.line });
    else {
      const to = view.editor.offsetToPos(range[1]);
      view.editor.setSelection(from, to);
      view.editor.scrollIntoView({ from, to }, true);
    }
  }

  async exportNotes(file: TFile) {
    const note = this.data.notes[file.path];
    if (!note?.highlights.length) { new Notice("No highlights to export."); return; }
    const source = await this.app.vault.cachedRead(file);
    const p = projectMarkdown(source);
    const items = [...note.highlights]
      .sort((a, b) => a.anchor.hint - b.anchor.hint)
      .map((h) => {
        const range = locateInSource(p, h.anchor);
        const quote = (range ? source.slice(...range) : h.anchor.quote).replace(/\n/g, "\n> ");
        return `> ${quote}\n${h.comment ? `\n${h.comment}\n` : ""}`;
      });
    const path = `${file.path.replace(/\.md$/, "")} (annotations).md`;
    const body = `# Annotations: [[${file.path.replace(/\.md$/, "")}]]\n\n${items.join("\n")}`;
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) await this.app.vault.modify(existing, body);
    else await this.app.vault.create(path, body);
    new Notice(`Saved to ${path}`);
  }
}

class Settings extends PluginSettingTab {
  constructor(app: App, private plugin: DrawOnNotesPlugin) { super(app, plugin); }
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl)
      .setName("Draw with stylus only")
      .setDesc("In drawing mode, fingers scroll the note and only a stylus or mouse draws.")
      .addToggle((t) => t.setValue(this.plugin.data.stylusOnly).onChange((v) => {
        this.plugin.data.stylusOnly = v;
        this.plugin.changed(false);
      }));
  }
}
