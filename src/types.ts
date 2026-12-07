import type { Anchor } from "./anchor";

export const COLORS = {
  yellow: "#f5c400", green: "#3fb950", blue: "#388bfd", pink: "#f778ba", red: "#f85149",
} as const;
export type Color = keyof typeof COLORS;

export interface Highlight { id: string; anchor: Anchor; color: Color; comment: string; created: number }

export interface Stroke {
  id: string;
  tool: "pen" | "marker";
  color: Color | "ink";
  width: number;
  /** Text of the block the stroke belongs to, and its source line. */
  block: string;
  line: number;
  /** Block width when drawn; points scale with it. */
  ref: number;
  /** [x, y, x, y, ...] relative to the block's top-left corner. */
  points: number[];
}

export interface NoteData { highlights: Highlight[]; strokes: Stroke[] }

export interface PluginData {
  notes: Record<string, NoteData>;
  stylusOnly: boolean;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
