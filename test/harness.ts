import Plugin from "../src/main";
import { MarkdownView } from "obsidian";
const source = "# Markets\n\nPerfect competition has **many firms** selling identical goods.\n\nA monopoly has a single seller.";
const content = document.querySelector<HTMLElement>("#view")!;
const view: any = new (MarkdownView as any)();
Object.assign(view, {
  contentEl: content, file: { path: "n.md", basename: "n" }, getMode: () => "preview", getViewData: () => source,
  editor: {}, previewMode: { containerEl: content, rerender() {} },
});
const leaves: any[] = [];
const app: any = {
  vault: { on() {} },
  workspace: {
    on() {}, onLayoutReady: (f: any) => setTimeout(f), getActiveFile: () => view.file,
    getActiveViewOfType: () => view,
    getLeavesOfType: (t: string) => (t === "markdown" ? [{ view }] : leaves),
    getRightLeaf: () => { const leaf: any = {}; leaf.setViewState = async () => { leaf.view = app.viewFactory(leaf); leaves.push(leaf); await leaf.view.onOpen(); }; return leaf; },
    revealLeaf: async () => {},
  },
};
const plugin: any = new (Plugin as any)(app);
document.querySelectorAll<HTMLElement>(".markdown-preview-sizer > div").forEach((d, i) => (d.dataset.imLine = String(i * 2)));
(window as any).plugin = plugin;
plugin.onload();
