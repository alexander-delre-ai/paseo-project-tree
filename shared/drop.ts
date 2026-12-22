export interface DropRect {
  id: string;
  stack: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

// Stack targets sit inside their project's target, so a stack hit wins over the project
// (which means "remove from stack").
export function pickTarget(rects: readonly DropRect[], x: number, y: number): DropRect | null {
  const hits = rects.filter((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  return hits.find((r) => r.stack !== null) ?? hits[0] ?? null;
}
