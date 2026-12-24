// Light on a grid. Colours are bit masks: red 1, green 2, blue 4, so white is 7 and yellow is 3.
export const G = 8;
export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

export type Piece = "/" | "\\" | "P"; // two mirror angles and a prism
export type Cell =
  | { k: "empty" }
  | { k: "wall" }
  | { k: "target"; want: number }
  | { k: "source"; dir: Dir; color: number }
  | { k: "piece"; p: Piece; fixed: boolean };

export type Level = { cells: Cell[]; mirrors: number; prisms: number; needed: number };
export type Seg = { x0: number; y0: number; x1: number; y1: number; color: number };

const turnMirror = (p: Piece, d: Dir): Dir => {
  if (p === "/") return ([1, 0, 3, 2] as Dir[])[d]; // up->right, right->up, down->left, left->down
  return ([3, 2, 1, 0] as Dir[])[d]; // "\": up->left, right->down, down->right, left->up
};

// Trace every beam. Returns the segments to draw and the colour that reaches each target.
export function trace(cells: Cell[]) {
  const segs: Seg[] = [];
  const got = new Map<number, number>();
  const hits = new Set<number>(); // cells a beam passes through
  const seen = new Set<string>();
  const queue: { x: number; y: number; d: Dir; c: number }[] = [];
  cells.forEach((cell, i) => { if (cell.k === "source") queue.push({ x: i % G, y: Math.floor(i / G), d: cell.dir, c: cell.color }); });
  let guard = 0;
  while (queue.length && guard++ < 2000) {
    const b = queue.shift()!;
    let x = b.x, y = b.y;
    for (let n = 0; n < 64; n++) {
      const nx = x + DX[b.d], ny = y + DY[b.d];
      const k = `${nx},${ny},${b.d},${b.c}`;
      if (seen.has(k)) break;
      seen.add(k);
      if (nx < 0 || ny < 0 || nx >= G || ny >= G) { segs.push({ x0: x, y0: y, x1: x + DX[b.d] * 0.5, y1: y + DY[b.d] * 0.5, color: b.c }); break; }
      const i = ny * G + nx;
      const cell = cells[i];
      if (cell.k === "wall" || cell.k === "source") { segs.push({ x0: x, y0: y, x1: x + DX[b.d] * 0.5, y1: y + DY[b.d] * 0.5, color: b.c }); break; }
      segs.push({ x0: x, y0: y, x1: nx, y1: ny, color: b.c });
      hits.add(i);
      if (cell.k === "target") { got.set(i, (got.get(i) ?? 0) | b.c); break; }
      if (cell.k === "piece") {
        if (cell.p === "P") {
          const parts = [1, 2, 4].filter((c) => b.c & c);
          if (parts.length > 1) {
            // red bends left, green goes straight, blue bends right
            for (const c of parts) {
              const nd = (c === 1 ? (b.d + 3) % 4 : c === 4 ? (b.d + 1) % 4 : b.d) as Dir;
              queue.push({ x: nx, y: ny, d: nd, c });
            }
            break;
          }
        } else {
          queue.push({ x: nx, y: ny, d: turnMirror(cell.p, b.d), c: b.c });
          break;
        }
      }
      x = nx; y = ny;
    }
  }
  return { segs, got, hits };
}

export function solved(cells: Cell[]) {
  const { got } = trace(cells);
  let any = false;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.k !== "target") continue;
    any = true;
    if ((got.get(i) ?? 0) !== c.want) return false;
  }
  return any;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Builds a level backwards: place pieces at random, follow the light, then put targets
// where the beams end and hand the pieces back to the player. So every level has an answer.
export function makeLevel(n: number): Level & { solution: { i: number; p: Piece }[] } {
  const r = rng(n * 104729 + 7);
  const prismsOn = n >= 6;
  const mixOn = n >= 14;
  const want = n < 3 ? 1 : n < 6 ? 2 : n < 14 ? 2 + (n % 2) : n < 26 ? 3 : 4;
  for (let attempt = 0; attempt < 4000; attempt++) {
    const cells: Cell[] = Array.from({ length: G * G }, () => ({ k: "empty" }));
    // source on the left edge pointing right, or the top edge pointing down
    const fromTop = r() < 0.4;
    const s = fromTop ? Math.floor(1 + r() * (G - 2)) : Math.floor(1 + r() * (G - 2)) * G;
    cells[s] = { k: "source", dir: fromTop ? 2 : 1, color: prismsOn ? 7 : [7, 1, 2, 4][Math.floor(r() * 4)] };
    const walls = Math.floor(r() * (n < 6 ? 3 : 7));
    for (let k = 0; k < walls; k++) { const i = Math.floor(r() * G * G); if (cells[i].k === "empty") cells[i] = { k: "wall" }; }
    // place pieces along the light so they actually get used
    const placed: { i: number; p: Piece }[] = [];
    const prismCount = prismsOn ? (n >= 24 && r() < 0.5 ? 2 : 1) : 0;
    let prismsLeft = prismCount;
    for (let step = 0; step < want + prismCount; step++) {
      const { hits } = trace(cells);
      const options = [...hits].filter((i) => cells[i].k === "empty");
      if (!options.length) break;
      const i = options[Math.floor(r() * options.length)];
      const p: Piece = prismsLeft > 0 && (step === 0 || r() < 0.5) ? "P" : r() < 0.5 ? "/" : "\\";
      if (p === "P") prismsLeft--;
      cells[i] = { k: "piece", p, fixed: false };
      placed.push({ i, p });
    }
    if (prismsLeft > 0) continue;
    // where does each beam end?
    const { segs, got } = trace(cells);
    if (got.size) continue;
    const ends = new Map<number, number>();
    for (const sg of segs) {
      if (Number.isInteger(sg.x1) && Number.isInteger(sg.y1)) continue;
      const i = sg.y0 * G + sg.x0;
      if (cells[i].k === "empty") ends.set(i, (ends.get(i) ?? 0) | sg.color);
    }
    const endList = [...ends.entries()];
    if (!endList.length) continue;
    const mixed = endList.filter(([, c]) => c !== 1 && c !== 2 && c !== 4 && c !== 7);
    if (mixOn && !mixed.length && attempt < 3000) continue;
    // choose targets: up to 3, preferring mixed colours on later levels
    endList.sort(() => r() - 0.5);
    if (mixOn) endList.sort((a, b) => Number(mixed.includes(b)) - Number(mixed.includes(a)));
    const chosen = endList.slice(0, Math.min(endList.length, n < 6 ? 1 : 3));
    for (const [i, c] of chosen) cells[i] = { k: "target", want: c };
    // every placed piece must matter: removing it must break the level
    const used = placed.filter(({ i }) => {
      const copy = cells.slice();
      copy[i] = { k: "empty" };
      return !solved(copy);
    });
    if (used.length !== placed.length) continue;
    if (!solved(cells)) continue;
    // some later levels keep one piece fixed in place as a clue
    const solution = placed.slice();
    if (n >= 10 && placed.length >= 3 && r() < 0.5) {
      const keep = placed[Math.floor(r() * placed.length)];
      cells[keep.i] = { k: "piece", p: keep.p, fixed: true };
      solution.splice(solution.indexOf(keep), 1);
    }
    for (const { i } of solution) cells[i] = { k: "empty" };
    if (solved(cells)) continue;
    const mirrors = solution.filter((s) => s.p !== "P").length;
    const prisms = solution.filter((s) => s.p === "P").length;
    const spare = n >= 8 ? 1 : 0; // one spare mirror later on, so using fewer earns more stars
    return { cells, mirrors: mirrors + spare, prisms, needed: solution.length, solution };
  }
  throw new Error(`could not make level ${n}`);
}
