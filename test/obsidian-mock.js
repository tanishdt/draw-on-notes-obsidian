const make = function (tag, o = {}) { const el = document.createElement(tag); if (o.cls) el.className = o.cls; if (o.text) el.textContent = o.text; for (const [k, v] of Object.entries(o.attr || {})) el.setAttribute(k, v); this.appendChild(el); return el; };
HTMLElement.prototype.createEl = function (t, o) { return make.call(this, t, o); };
HTMLElement.prototype.createDiv = function (o) { return make.call(this, "div", o); };
HTMLElement.prototype.empty = function () { this.replaceChildren(); };
HTMLElement.prototype.addClass = function (c) { this.classList.add(c); };
HTMLElement.prototype.setText = function (t) { this.textContent = t; };
export class Plugin {
  constructor(app) { this.app = app; this.commands = {}; }
  registerView(t, f) { this.app.viewFactory = f; } registerEditorExtension() {} registerMarkdownPostProcessor(f) { this.post = f; }
  addSettingTab() {} addRibbonIcon() {} addCommand(c) { this.commands[c.id] = c; } registerEvent() {}
  registerDomEvent(t, e, f) { t.addEventListener(e, f); }
  async loadData() { return window.saved; } async saveData(d) { window.saved = JSON.parse(JSON.stringify(d)); }
}
export class ItemView { constructor(leaf) { this.leaf = leaf; this.contentEl = document.querySelector("#panel"); } }
export class MarkdownView {}
export class PluginSettingTab {} export class Setting {} export class Notice { constructor(m) { console.log(m); } }
export class TFile {} export class Editor {} export class WorkspaceLeaf {}
export const editorInfoField = {};
export const setIcon = (el, name) => { el.textContent = name.split("-")[0]; };
export const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
