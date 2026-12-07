import { RangeSetBuilder, StateEffect } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import { locateInSource, projectMarkdown } from "./anchor";
import type DrawOnNotesPlugin from "./main";

export const refresh = StateEffect.define<null>();

/** Paints highlights in Live Preview and Source mode. */
export function editorHighlights(plugin: DrawOnNotesPlugin) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) { this.decorations = this.build(view); }
      update(u: ViewUpdate) {
        if (u.docChanged || u.transactions.some((t) => t.effects.some((e) => e.is(refresh)))) {
          this.decorations = this.build(u.view);
        }
      }
      build(view: EditorView): DecorationSet {
        const builder = new RangeSetBuilder<Decoration>();
        const path = view.state.field(editorInfoField, false)?.file?.path;
        const list = path ? plugin.data.notes[path]?.highlights : undefined;
        if (!list?.length) return builder.finish();
        const projection = projectMarkdown(view.state.doc.toString());
        list
          .map((h) => ({ h, range: locateInSource(projection, h.anchor) }))
          .filter((x) => x.range)
          .sort((a, b) => a.range![0] - b.range![0])
          .forEach(({ h, range }) => {
            builder.add(range![0], range![1], Decoration.mark({
              class: `im-mark im-${h.color}${h.comment ? " im-has-comment" : ""}`,
              attributes: { "data-im-id": h.id, ...(h.comment ? { title: h.comment } : {}) },
            }));
          });
        return builder.finish();
      }
    },
    { decorations: (v) => v.decorations }
  );
}
