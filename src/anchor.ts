/**
 * Text anchoring. A highlight is stored as the visible text plus a little context,
 * with all whitespace removed, so the same anchor matches both the Markdown source
 * (editor) and the rendered HTML (reading view), and survives edits elsewhere.
 */
export interface Anchor { quote: string; prefix: string; suffix: string; hint: number }

/** Normalised text plus, for each character, its index in the original string. */
export interface Projection { text: string; map: number[] }

const CONTEXT = 32;

export function squash(s: string): Projection {
  let text = "";
  const map: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (!/\s/.test(s[i])) { text += s[i]; map.push(i); }
  }
  return { text, map };
}

/** Strip Markdown syntax that is invisible once rendered, keeping source positions. */
export function projectMarkdown(src: string): Projection {
  const hidden = new Uint8Array(src.length);
  const hide = (a: number, b: number) => hidden.fill(1, a, b);
  const each = (re: RegExp, fn: (m: RegExpExecArray) => void) => {
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      if (m[0] === "") re.lastIndex++;
      fn(m);
    }
  };
  // Code is shown literally, so nothing inside it counts as syntax.
  const code: [number, number][] = [];
  each(/^(```|~~~)[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm, (m) => {
    const open = m[0].indexOf("\n") + 1;
    hide(m.index, m.index + open);
    hide(m.index + open + m[2].length, m.index + m[0].length);
    code.push([m.index, m.index + m[0].length]);
  });
  const inCode = (i: number) => code.some(([a, b]) => i >= a && i < b);
  each(/`([^`\n]+)`/g, (m) => {
    if (inCode(m.index)) return;
    hide(m.index, m.index + 1);
    hide(m.index + m[0].length - 1, m.index + m[0].length);
    code.push([m.index, m.index + m[0].length]);
  });
  const syntax = (re: RegExp, fn: (m: RegExpExecArray) => void) =>
    each(re, (m) => { if (!inCode(m.index)) fn(m); });

  syntax(/^---\n[\s\S]*?\n---(\n|$)/g, (m) => hide(m.index, m.index + m[0].length));
  syntax(/%%[\s\S]*?%%/g, (m) => hide(m.index, m.index + m[0].length));
  syntax(/^[ \t]*(?:>[ \t]*)*(?:\[![\w-]+\][+-]?[ \t]*)?(?:#{1,6}[ \t]+|(?:[-*+]|\d+[.)])[ \t]+(?:\[.\][ \t]+)?)?/gm,
    (m) => hide(m.index, m.index + m[0].length));
  // [[target|alias]] and [[target]]
  syntax(/!?\[\[(?:[^\]\n|]*\|)?([^\]\n]*)\]\]/g, (m) => {
    const start = m.index + m[0].length - 2 - m[1].length;
    hide(m.index, start);
    hide(start + m[1].length, m.index + m[0].length);
  });
  // [label](url)
  syntax(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, (m) => {
    const start = m.index + m[0].indexOf("[") + 1;
    hide(m.index, start);
    hide(start + m[1].length, m.index + m[0].length);
  });
  syntax(/\*+|~~|==|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, (m) => hide(m.index, m.index + m[0].length));
  syntax(/<\/?[a-zA-Z][^>\n]*>/g, (m) => hide(m.index, m.index + m[0].length));
  syntax(/\|/g, (m) => hide(m.index, m.index + 1));

  let text = "";
  const map: number[] = [];
  for (let i = 0; i < src.length; i++) {
    if (!hidden[i] && !/\s/.test(src[i])) { text += src[i]; map.push(i); }
  }
  return { text, map };
}

/** Build an anchor for the normalised range [from, to). */
export function makeAnchor(text: string, from: number, to: number): Anchor {
  return {
    quote: text.slice(from, to),
    prefix: text.slice(Math.max(0, from - CONTEXT), from),
    suffix: text.slice(to, to + CONTEXT),
    hint: from,
  };
}

/** Find the best occurrence of an anchor. `useHint` only applies within the same projection. */
export function findAnchor(text: string, a: Anchor, useHint = true): [number, number] | null {
  if (!a.quote) return null;
  let best = -1, bestScore = -Infinity;
  for (let i = text.indexOf(a.quote); i !== -1; i = text.indexOf(a.quote, i + 1)) {
    let p = 0, s = 0;
    while (p < a.prefix.length && text[i - 1 - p] === a.prefix[a.prefix.length - 1 - p]) p++;
    const end = i + a.quote.length;
    while (s < a.suffix.length && text[end + s] === a.suffix[s]) s++;
    const score = p + s - (useHint ? Math.abs(i - a.hint) / (text.length + 1) : 0);
    if (score > bestScore) { best = i; bestScore = score; }
  }
  return best === -1 ? null : [best, best + a.quote.length];
}

/** Anchor for a source selection [from, to). */
export function anchorFromSource(src: string, from: number, to: number): Anchor | null {
  const p = projectMarkdown(src);
  let a = p.map.findIndex((i) => i >= from);
  if (a === -1) return null;
  let b = a;
  while (b < p.map.length && p.map[b] < to) b++;
  return b > a ? makeAnchor(p.text, a, b) : null;
}

/** Source range for an anchor, or null if the text is gone. */
export function locateInSource(p: Projection, a: Anchor): [number, number] | null {
  const hit = findAnchor(p.text, a);
  return hit ? [p.map[hit[0]], p.map[hit[1] - 1] + 1] : null;
}
