import { findAnchor, makeAnchor, squash, Anchor } from "./anchor";
import { COLORS, Color, Highlight } from "./types";

interface TextIndex { text: string; nodes: Text[]; offsets: number[] }

/** Normalised text of a rendered note, with a way back to DOM positions. */
function indexDom(root: HTMLElement): TextIndex {
  const nodes: Text[] = [], offsets: number[] = [];
  let text = "";
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      n.parentElement?.closest(".mod-header, .mod-footer, .metadata-container, .copy-code-button")
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const p = squash(n.data);
    for (let i = 0; i < p.text.length; i++) { nodes.push(n); offsets.push(p.map[i]); }
    text += p.text;
  }
  return { text, nodes, offsets };
}

export function anchorFromRange(root: HTMLElement, range: Range): Anchor | null {
  const idx = indexDom(root);
  let from = -1, to = -1;
  for (let i = 0; i < idx.text.length; i++) {
    // Character i is selected if it lies inside the range.
    if (range.comparePoint(idx.nodes[i], idx.offsets[i]) >= 0 &&
        range.comparePoint(idx.nodes[i], idx.offsets[i] + 1) <= 0) {
      if (from === -1) from = i;
      to = i + 1;
    }
  }
  return from === -1 ? null : makeAnchor(idx.text, from, to);
}

const supported = () => typeof CSS !== "undefined" && "highlights" in CSS;

/**
 * Paints with the CSS Custom Highlight API, which leaves Obsidian's DOM untouched.
 * All panes share one registry, so every root is painted in a single pass.
 */
export function paintReading(targets: { root: HTMLElement; highlights: Highlight[] }[]): Map<string, Range> {
  const ranges = new Map<string, Range>();
  const groups = new Map<string, Range[]>();
  for (const { root, highlights } of targets) {
    if (!highlights.length) continue;
    const idx = indexDom(root);
    for (const h of highlights) {
      const hit = findAnchor(idx.text, h.anchor, false);
      if (!hit) continue;
      const r = root.ownerDocument.createRange();
      r.setStart(idx.nodes[hit[0]], idx.offsets[hit[0]]);
      r.setEnd(idx.nodes[hit[1] - 1], idx.offsets[hit[1] - 1] + 1);
      ranges.set(h.id, r);
      const names = [`im-${h.color}`, ...(h.comment ? ["im-comment"] : [])];
      for (const name of names) groups.set(name, [...(groups.get(name) ?? []), r]);
    }
  }
  if (supported()) {
    for (const name of [...(Object.keys(COLORS) as Color[]).map((c) => `im-${c}`), "im-comment"]) {
      const list = groups.get(name);
      if (list) (CSS as any).highlights.set(name, new (window as any).Highlight(...list));
      else (CSS as any).highlights.delete(name);
    }
  }
  return ranges;
}

export function clearReading() {
  if (!supported()) return;
  for (const c of [...Object.keys(COLORS), "comment"]) (CSS as any).highlights.delete(`im-${c}`);
}
