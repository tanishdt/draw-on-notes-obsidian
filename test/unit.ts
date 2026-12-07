import assert from "node:assert/strict";
import { anchorFromSource, findAnchor, locateInSource, makeAnchor, projectMarkdown, squash } from "../src/anchor";
import { hitsPolyline, toPath } from "../src/geometry";

const roundTrip = (src: string, pick: string, nth = 0) => {
  let from = -1;
  for (let i = 0; i <= nth; i++) from = src.indexOf(pick, from + 1);
  const a = anchorFromSource(src, from, from + pick.length)!;
  return { a, range: locateInSource(projectMarkdown(src), a)!, from };
};

const src = "---\ntags: x\n---\n# Markets\n\n- A **perfect** market has [[Firm|many firms]] and `a_b * c`.\n> [!note] See [docs](http://x.y/z) for _more_ ==detail==.\n\nrepeat here. repeat here.\n";
assert.equal(projectMarkdown(src).text, "MarketsAperfectmarkethasmanyfirmsanda_b*c.Seedocsformoredetail.repeathere.repeathere.");

// Source selection comes back to the same place.
const r = roundTrip(src, "many firms");
assert.equal(src.slice(...r.range), "many firms");
// The second of two identical phrases stays the second.
const second = roundTrip(src, "repeat here", 1);
assert.equal(second.range[0], second.from);
// Survives edits above it.
const edited = src.replace("# Markets", "# Markets\n\nA new paragraph with repeat here inside.");
assert.equal(locateInSource(projectMarkdown(edited), second.a)![0], edited.lastIndexOf("repeat here"));
// Reading view text (no syntax, block newlines) matches a source anchor.
const dom = squash("Markets\nA perfect market has many firms and a_b * c.\nSee docs for more detail.").text;
assert.ok(findAnchor(dom, roundTrip(src, "perfect** market").a, false));
// A reading view anchor maps back to the source.
const i = dom.indexOf("docsfor");
assert.equal(src.slice(...locateInSource(projectMarkdown(src), makeAnchor(dom, i, i + 7))!), "docs](http://x.y/z) for");
// Deleted text is reported as missing.
assert.equal(locateInSource(projectMarkdown("nothing"), r.a), null);

assert.ok(hitsPolyline([0, 0, 10, 0], 5, 3, 4));
assert.ok(!hitsPolyline([0, 0, 10, 0], 5, 9, 4));
assert.ok(toPath([0, 0, 5, 5, 10, 0]).startsWith("M0 0Q"));
console.log("all unit tests passed");
