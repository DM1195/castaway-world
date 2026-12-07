import { createElement, lazy, type ComponentType } from "react";
import type { DemoProps } from "../../puzzles/_engine/kit";

// Each type with drawn examples or lessons has puzzles/<type>/Demo.tsx: its board, read only, with taps for lessons.
// Used by How it works and by lessons, so it loads once per type.
const demos = new Map<string, ComponentType<DemoProps>>();
function demoFor(type: string): ComponentType<DemoProps> {
  let d = demos.get(type);
  if (!d) {
    d = lazy(() => import(`../../puzzles/${type}/Demo.tsx`));
    demos.set(type, d);
  }
  return d;
}

// A type's board. The same component every render for a type (made once, kept above), so its state is never lost.
export function Demo({ type, ...props }: DemoProps & { type: string }) {
  return createElement(demoFor(type), props);
}
