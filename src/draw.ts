import { setIcon } from "obsidian";
import { hitsPolyline, toPath } from "./geometry";
import { COLORS, Color, Stroke, newId } from "./types";

export interface DrawHost {
  strokes(): Stroke[];
  setStrokes(next: Stroke[]): void;
  stylusOnly(): boolean;
}

type Tool = "pen" | "marker" | "eraser";
const SVG = "http://www.w3.org/2000/svg";
const squashKey = (el: Element) => (el.textContent ?? "").replace(/\s+/g, "").slice(0, 80) || `<${el.firstElementChild?.tagName ?? ""}>`;

/** Ink overlay for one reading view. */
export class InkLayer {
  svg: SVGSVGElement;
  active = false;
  private toolbar: HTMLElement | null = null;
  private tool: Tool = "pen";
  private color: Stroke["color"] = "red";
  private width = 3;
  private undoStack: Stroke[][] = [];
  private redoStack: Stroke[][] = [];
  private live: { id: number; pts: number[]; path: SVGPathElement } | null = null;
  private erasing: number | null = null;
  private pan: { id: number; y: number } | null = null;
  private observer: ResizeObserver;

  constructor(private scroller: HTMLElement, private pane: HTMLElement, private host: DrawHost) {
    this.svg = scroller.ownerDocument.createElementNS(SVG, "svg");
    this.svg.classList.add("im-ink");
    scroller.classList.add("im-scroller");
    scroller.appendChild(this.svg);
    this.svg.addEventListener("pointerdown", this.down);
    this.svg.addEventListener("pointermove", this.move);
    this.svg.addEventListener("pointerup", this.up);
    this.svg.addEventListener("pointercancel", this.cancel);
    this.observer = new ResizeObserver(() => this.render());
    this.observer.observe(scroller);
    const sizer = scroller.querySelector(".markdown-preview-sizer");
    if (sizer) this.observer.observe(sizer);
  }

  destroy() {
    this.setActive(false);
    this.observer.disconnect();
    this.svg.remove();
    this.scroller.classList.remove("im-scroller");
  }

  private blocks(): HTMLElement[] {
    return Array.from(this.scroller.querySelectorAll<HTMLElement>(".markdown-preview-sizer > div"))
      .filter((el) => !el.matches(".markdown-preview-pusher, .mod-header, .mod-footer") && el.offsetHeight > 0);
  }

  /** Top-left of an element in the overlay's coordinates. */
  private origin(el: Element) {
    const a = el.getBoundingClientRect(), b = this.svg.getBoundingClientRect();
    return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
  }

  private findBlock(s: Stroke, blocks: HTMLElement[]): HTMLElement | undefined {
    const line = (el: HTMLElement) => Number(el.dataset.imLine ?? -1);
    const same = blocks.filter((b) => squashKey(b) === s.block);
    if (same.length) return same.sort((a, b) => Math.abs(line(a) - s.line) - Math.abs(line(b) - s.line))[0];
    // The block's text was edited: fall back to whatever is on that line now.
    return s.line >= 0 ? blocks.find((b) => line(b) === s.line) : undefined;
  }

  private placed(s: Stroke, blocks: HTMLElement[]): { points: number[]; scale: number } | null {
    const block = this.findBlock(s, blocks);
    if (!block) return null;
    const o = this.origin(block), k = o.w / s.ref || 1;
    return { points: s.points.map((v, i) => (i % 2 ? o.y : o.x) + v * k), scale: k };
  }

  private path(color: Stroke["color"], tool: string, width: number): SVGPathElement {
    const p = this.svg.ownerDocument.createElementNS(SVG, "path");
    p.style.stroke = color === "ink" ? "var(--text-normal)" : COLORS[color];
    p.style.strokeWidth = String(width);
    if (tool === "marker") p.classList.add("im-marker");
    this.svg.appendChild(p);
    return p;
  }

  render() {
    const sizer = this.scroller.querySelector<HTMLElement>(".markdown-preview-sizer");
    // Match the content height without ever adding scroll space of our own.
    this.svg.style.height = "0px";
    this.svg.style.height = `${Math.max(this.scroller.clientHeight, sizer ? sizer.offsetTop + sizer.offsetHeight : 0)}px`;
    this.svg.replaceChildren();
    const blocks = this.blocks();
    for (const s of this.host.strokes()) {
      const at = this.placed(s, blocks);
      if (at) this.path(s.color, s.tool, s.width * at.scale).setAttribute("d", toPath(at.points));
    }
    if (this.live) this.svg.appendChild(this.live.path);
  }

  setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    this.svg.classList.toggle("im-active", on);
    this.toolbar?.remove();
    this.toolbar = null;
    if (on) { this.buildToolbar(); this.render(); }
    else this.cancel();
  }

  private buildToolbar() {
    const bar = this.pane.createDiv({ cls: "im-toolbar" });
    this.toolbar = bar;
    const button = (icon: string, label: string, run: () => void, on = false) => {
      const b = bar.createEl("button", { cls: on ? "is-on" : "", attr: { "aria-label": label } });
      setIcon(b, icon);
      b.addEventListener("click", run);
    };
    const redraw = () => { bar.remove(); this.buildToolbar(); };
    button("pencil", "Pen", () => { this.tool = "pen"; redraw(); }, this.tool === "pen");
    button("highlighter", "Marker", () => { this.tool = "marker"; redraw(); }, this.tool === "marker");
    button("eraser", "Eraser", () => { this.tool = "eraser"; redraw(); }, this.tool === "eraser");
    for (const c of ["ink", ...Object.keys(COLORS)] as ("ink" | Color)[]) {
      const b = bar.createEl("button", { cls: `im-dot${this.color === c ? " is-on" : ""}`, attr: { "aria-label": c } });
      b.style.setProperty("--im-dot", c === "ink" ? "var(--text-normal)" : COLORS[c]);
      b.addEventListener("click", () => { this.color = c; redraw(); });
    }
    const size = bar.createEl("input", { attr: { type: "range", min: "1", max: "10", "aria-label": "Thickness" } });
    size.value = String(this.width);
    size.addEventListener("input", () => (this.width = Number(size.value)));
    button("undo-2", "Undo", () => this.undo());
    button("redo-2", "Redo", () => this.redo());
    button("check", "Done drawing", () => this.setActive(false));
  }

  private commit(next: Stroke[]) {
    this.undoStack.push(this.host.strokes());
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this.host.setStrokes(next);
    this.render();
  }

  undo() { this.step(this.undoStack, this.redoStack); }
  redo() { this.step(this.redoStack, this.undoStack); }
  private step(from: Stroke[][], to: Stroke[][]) {
    const next = from.pop();
    if (!next) return;
    to.push(this.host.strokes());
    this.host.setStrokes(next);
    this.render();
  }

  private point(e: PointerEvent): [number, number] {
    const r = this.svg.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private down = (e: PointerEvent) => {
    if (!this.active || e.button > 0 && e.button !== 5) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.pointerType === "touch" && this.host.stylusOnly()) {
      this.pan = { id: e.pointerId, y: e.clientY };
      this.svg.setPointerCapture(e.pointerId);
      return;
    }
    if (this.live || this.erasing !== null) return; // ignore second finger or palm
    this.svg.setPointerCapture(e.pointerId);
    const [x, y] = this.point(e);
    // button 5 is the eraser end of a stylus.
    if (this.tool === "eraser" || e.button === 5) { this.erasing = e.pointerId; this.erase(x, y); return; }
    const width = this.tool === "marker" ? this.width * 5 : this.width;
    this.live = { id: e.pointerId, pts: [x, y], path: this.path(this.color, this.tool, width) };
    this.live.path.setAttribute("d", toPath(this.live.pts));
  };

  private move = (e: PointerEvent) => {
    if (this.pan?.id === e.pointerId) {
      this.scroller.scrollTop -= e.clientY - this.pan.y;
      this.pan.y = e.clientY;
      return;
    }
    if (this.erasing === e.pointerId) return this.erase(...this.point(e));
    if (this.live?.id !== e.pointerId) return;
    const [x, y] = this.point(e);
    const p = this.live.pts;
    if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < 1.5) return;
    p.push(x, y);
    this.live.path.setAttribute("d", toPath(p));
  };

  private up = (e: PointerEvent) => {
    if (this.pan?.id === e.pointerId) { this.pan = null; return; }
    if (this.erasing === e.pointerId) { this.erasing = null; return; }
    if (this.live?.id !== e.pointerId) return;
    const { pts } = this.live;
    this.live = null;
    const stroke = this.anchor(pts);
    if (stroke) this.commit([...this.host.strokes(), stroke]);
    else this.render();
  };

  private cancel = () => {
    this.live?.path.remove();
    this.live = null;
    this.erasing = null;
    this.pan = null;
  };

  /** Attach a finished stroke to the block nearest its starting point. */
  private anchor(pts: number[]): Stroke | null {
    const y = pts[1];
    let best: HTMLElement | null = null, distance = Infinity;
    for (const b of this.blocks()) {
      const o = this.origin(b);
      const d = y < o.y ? o.y - y : y > o.y + o.h ? y - o.y - o.h : 0;
      if (d < distance) { best = b; distance = d; }
    }
    if (!best) return null;
    const o = this.origin(best);
    return {
      id: newId(),
      tool: this.tool === "marker" ? "marker" : "pen",
      color: this.color,
      width: this.tool === "marker" ? this.width * 5 : this.width,
      block: squashKey(best),
      line: Number(best.dataset.imLine ?? -1),
      ref: o.w,
      points: pts.map((v, i) => Math.round((v - (i % 2 ? o.y : o.x)) * 10) / 10),
    };
  }

  private erase(x: number, y: number) {
    const blocks = this.blocks();
    const keep = this.host.strokes().filter((s) => {
      const at = this.placed(s, blocks);
      return !at || !hitsPolyline(at.points, x, y, 8 + (s.width * at.scale) / 2);
    });
    if (keep.length !== this.host.strokes().length) this.commit(keep);
  }
}
