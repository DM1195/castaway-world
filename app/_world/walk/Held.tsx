"use client";

// The things you hold when a story step plays, drawn from boxes in the character's style, and the box
// drawing they share with the character. Each prop is placed as held at the right hand: the hand at its origin,
// +z pointing ahead along the hand (a tool's head is out front), y up. At most 6 boxes each, about life size.
import { useMemo } from "react";
import type { Prop } from "../../../engine/names";
import { flat, mergeBoxes, type BoxSpec } from "./art";

// A figure's or a prop's boxes as one mesh.
export function Boxes({ boxes }: { boxes: BoxSpec[] }) {
  const geometry = useMemo(() => mergeBoxes(boxes), [boxes]);
  return <mesh geometry={geometry} material={flat("#ffffff")} castShadow />;
}


const WOOD = "#8a6a45";
const IRON = "#7d858c";
export const PROP_BOXES: Record<Prop, BoxSpec[]> = {
  flint: [[0.12, 0.08, 0.1, 0, -0.03, 0.05, "#5b5f66"], [0.06, 0.05, 0.06, 0.03, 0.02, 0.06, "#7b7f86"]],
  driftwood: [[0.11, 0.11, 0.9, 0, -0.02, 0.2, "#b9a88c"], [0.06, 0.06, 0.25, 0.06, 0.04, 0.45, "#a8977b"]],
  rope: [[0.22, 0.08, 0.22, 0, -0.06, 0.06, "#c9a66b"], [0.12, 0.09, 0.12, 0, -0.06, 0.06, "#a88a55"]],
  shell: [[0.14, 0.05, 0.12, 0, -0.03, 0.06, "#e8d9c4"], [0.08, 0.04, 0.06, 0, 0.0, 0.08, "#d9b9a0"]],
  plank: [[0.24, 0.04, 1.2, 0, -0.03, 0.3, "#a8784a"]],
  log: [[0.22, 0.22, 0.9, 0, -0.06, 0.2, "#7a5636"], [0.2, 0.2, 0.02, 0, -0.06, 0.66, "#c9a477"], [0.2, 0.2, 0.02, 0, -0.06, -0.26, "#c9a477"]],
  stone: [[0.2, 0.16, 0.18, 0, -0.06, 0.06, "#8a8d90"], [0.12, 0.06, 0.12, 0.02, 0.04, 0.06, "#9a9da0"]],
  axe: [[0.05, 0.05, 0.7, 0, 0, 0.25, WOOD], [0.04, 0.2, 0.14, 0, 0.05, 0.56, IRON]],
  hammer: [[0.04, 0.04, 0.4, 0, 0, 0.15, WOOD], [0.08, 0.16, 0.08, 0, 0.02, 0.35, "#5c6168"]],
  shovel: [[0.05, 0.05, 0.9, 0, 0, 0.3, WOOD], [0.22, 0.02, 0.26, 0, 0, 0.86, IRON], [0.14, 0.04, 0.04, 0, 0, -0.14, WOOD]],
  rod: [[0.03, 0.03, 1.6, 0, 0, 0.75, WOOD], [0.008, 0.7, 0.008, 0, -0.35, 1.55, "#e8e4da"]],
  fish: [[0.08, 0.12, 0.32, 0, -0.1, 0.06, "#8fa3b0"], [0.02, 0.12, 0.08, 0, -0.1, -0.14, "#7a8f9c"], [0.02, 0.03, 0.03, 0.045, -0.07, 0.17, "#2b2420"]],
  book: [[0.22, 0.04, 0.3, 0, 0, 0.12, "#7a3b2e"], [0.2, 0.045, 0.28, 0.01, 0, 0.12, "#efe6d2"]],
  map: [[0.42, 0.01, 0.3, 0, 0, 0.14, "#e6d3a8"], [0.04, 0.03, 0.32, -0.21, 0, 0.14, "#c9b07e"], [0.04, 0.03, 0.32, 0.21, 0, 0.14, "#c9b07e"]],
  lamp: [[0.14, 0.04, 0.14, 0, -0.04, 0.05, "#5c4a2a"], [0.1, 0.12, 0.1, 0, -0.12, 0.05, "#ffe9a8"], [0.14, 0.04, 0.14, 0, -0.2, 0.05, "#5c4a2a"], [0.02, 0.06, 0.02, 0, 0.0, 0.05, "#5c4a2a"]],
  basket: [[0.36, 0.2, 0.28, 0, -0.14, 0.1, "#b08850"], [0.38, 0.04, 0.3, 0, -0.03, 0.1, "#8a6a3a"], [0.03, 0.16, 0.03, 0, 0.06, 0.1, "#8a6a3a"]],
};

// A prop as held, or (`down`) set on the ground: laid flat with its lowest box on y 0.
export function Held({ prop, down = false }: { prop: Prop; down?: boolean }) {
  const boxes = PROP_BOXES[prop];
  if (!down) return <Boxes boxes={boxes} />;
  const bottom = Math.min(...boxes.map(([, h, , , y]) => y - h / 2));
  return (
    <group position-y={-bottom}>
      <Boxes boxes={boxes} />
    </group>
  );
}
