import { G, makeLevel, trace, solved, type Cell, type Piece } from "./optics";
import { store } from "./store";
import { sfx, unlockAudio, isMuted, setMuted } from "./sound";

const COUNT = 36;
const COLOUR: Record<number, string> = { 1: "#ff3b5c", 2: "#2bff88", 4: "#3b7bff", 3: "#ffe14d", 6: "#2bf6ff", 5: "#ff4dff", 7: "#ffffff" };
const NAME: Record<number, string> = { 1: "red", 2: "green", 4: "blue", 3: "yellow", 6: "cyan", 5: "magenta", 7: "white" };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $("cv") as HTMLCanvasElement;
const g = cv.getContext("2d")!;

let best: Record<number, number> = store.get("best", {}); // level -> fewest pieces used
let idx = 0;
let level = makeLevel(0);
let cells: Cell[] = level.cells.slice();
let pick: "mirror" | "prism" = "mirror";
let mode: "menu" | "play" | "paused" | "won" = "menu";
let wonAt = 0;
let litBefore = 0;

const unlocked = () => Math.min(COUNT - 1, Object.keys(best).length);
const starsFor = (i: number, used: number) => (used <= makeLevelCached(i).needed ? 3 : 2);
const cache = new Map<number, ReturnType<typeof makeLevel>>();
function makeLevelCached(i: number) { if (!cache.has(i)) cache.set(i, makeLevel(i)); return cache.get(i)!; }
const totalStars = () => Object.entries(best).reduce((s, [i, u]) => s + starsFor(Number(i), u), 0);

function show(id: "start" | "game" | "list") { for (const s of ["start", "game", "list"]) $(s).hidden = s !== id; }

const placedCount = (p: "mirror" | "prism") => cells.filter((c) => c.k === "piece" && !c.fixed && (p === "prism" ? c.p === "P" : c.p !== "P")).length;
const left = (p: "mirror" | "prism") => (p === "mirror" ? level.mirrors : level.prisms) - placedCount(p);

function load(i: number) {
  idx = i;
  level = makeLevelCached(i);
  cells = level.cells.slice();
  pick = level.mirrors > 0 ? "mirror" : "prism";
  mode = "play";
  $("win").hidden = true; $("pause").hidden = true;
  show("game");
  resize();
  litBefore = litCount();
  paint();
}

function litCount() {
  const { got } = trace(cells);
  let n = 0;
  cells.forEach((c, i) => { if (c.k === "target" && got.get(i) === c.want) n++; });
  return n;
}

function paint() {
  $("h-level").textContent = `Level ${idx + 1} of ${COUNT}`;
  const wants = [...new Set(cells.filter((c): c is Extract<Cell, { k: "target" }> => c.k === "target").map((c) => c.want))];
  const mix = wants.find((w) => w === 3 || w === 5 || w === 6);
  $("h-hint").textContent = mix === 3 ? "Red and green light make yellow" : mix === 6 ? "Green and blue light make cyan" : mix === 5 ? "Red and blue light make magenta" : level.prisms ? "A prism splits white into red, green and blue" : "Tap a square to place a mirror, tap it to turn it";
  $("n-mirror").textContent = `${left("mirror")} left`;
  $("n-prism").textContent = `${left("prism")} left`;
  ($("pick-mirror") as HTMLButtonElement).disabled = level.mirrors === 0;
  ($("pick-prism") as HTMLButtonElement).disabled = level.prisms === 0;
  $("pick-mirror").setAttribute("aria-pressed", String(pick === "mirror"));
  $("pick-prism").setAttribute("aria-pressed", String(pick === "prism"));
}

function tapCell(i: number) {
  if (mode !== "play") return;
  unlockAudio();
  const c = cells[i];
  if (c.k === "empty") {
    let p = pick;
    if (left(p) <= 0) p = p === "mirror" ? "prism" : "mirror";
    if (left(p) <= 0) { sfx.remove(); return; }
    cells[i] = { k: "piece", p: p === "prism" ? "P" : "/", fixed: false };
    sfx.place();
  } else if (c.k === "piece" && !c.fixed) {
    if (c.p === "/") { cells[i] = { k: "piece", p: "\\", fixed: false }; sfx.turn(); }
    else { cells[i] = { k: "empty" }; sfx.remove(); }
  } else return;
  const lit = litCount();
  if (lit > litBefore) sfx.lit();
  litBefore = lit;
  paint();
  if (solved(cells)) win();
}

function win() {
  mode = "won";
  wonAt = performance.now();
  sfx.win();
  const used = placedCount("mirror") + placedCount("prism");
  if (best[idx] === undefined || used < best[idx]) { best[idx] = used; store.set("best", best); }
  const s = starsFor(idx, used);
  $("w-title").textContent = `Level ${idx + 1}`;
  $("w-stars").textContent = "★".repeat(s) + "☆".repeat(3 - s);
  $("w-used").textContent = String(used);
  $("w-need").textContent = String(level.needed);
  $("w-total").textContent = `${totalStars()} / ${COUNT * 3}`;
  const last = idx === COUNT - 1;
  $("w-kicker").textContent = last ? "Every level lit. Dazzling!" : "All targets lit";
  $("btn-next").hidden = last;
  setTimeout(() => { if (mode === "won") $("win").hidden = false; }, 900);
}

// ---------- Layout, input ----------
let dpr = 1, cell = 30, ox = 0, oy = 0;
function resize() {
  const r = cv.getBoundingClientRect();
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  cell = Math.floor(Math.min(r.width - 16, r.height - 16) / G);
  ox = Math.round((r.width - cell * G) / 2);
  oy = Math.round((r.height - cell * G) / 2);
}
addEventListener("resize", resize);
new ResizeObserver(resize).observe(cv);
cv.addEventListener("pointerdown", (e) => {
  const r = cv.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left - ox) / cell), y = Math.floor((e.clientY - r.top - oy) / cell);
  if (x >= 0 && y >= 0 && x < G && y < G) tapCell(y * G + x);
});
$("pick-mirror").addEventListener("click", () => { pick = "mirror"; paint(); });
$("pick-prism").addEventListener("click", () => { pick = "prism"; paint(); });
$("btn-clear").addEventListener("click", () => { if (mode === "play") { cells = level.cells.slice(); litBefore = litCount(); paint(); sfx.remove(); } });

// ---------- Drawing ----------
const cx = (x: number) => ox + x * cell + cell / 2, cy = (y: number) => oy + y * cell + cell / 2;

function frame(now: number) {
  if (!$("game").hidden) {
    const t = now / 1000;
    const W = cv.width / dpr, H = cv.height / dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // grid
    g.fillStyle = "rgba(255,255,255,0.025)";
    g.beginPath(); g.roundRect(ox - 6, oy - 6, cell * G + 12, cell * G + 12, 14); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.06)"; g.lineWidth = 1;
    for (let k = 0; k <= G; k++) { g.beginPath(); g.moveTo(ox + k * cell, oy); g.lineTo(ox + k * cell, oy + G * cell); g.moveTo(ox, oy + k * cell); g.lineTo(ox + G * cell, oy + k * cell); g.stroke(); }
    const { segs, got } = trace(cells);
    // beams, added together so crossing colours mix
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    const flick = mode === "won" ? 1 + Math.sin((now - wonAt) / 80) * 0.15 : 1;
    for (const pass of [{ w: cell * 0.32, a: 0.12 }, { w: cell * 0.14, a: 0.35 }, { w: cell * 0.05, a: 1 }]) {
      for (const s of segs) {
        g.strokeStyle = COLOUR[s.color];
        g.globalAlpha = pass.a * flick;
        g.lineWidth = pass.w;
        g.beginPath(); g.moveTo(cx(s.x0), cy(s.y0)); g.lineTo(cx(s.x1), cy(s.y1)); g.stroke();
      }
    }
    g.restore();
    // cells
    cells.forEach((c, i) => {
      const x = i % G, y = Math.floor(i / G), px = cx(x), py = cy(y);
      if (c.k === "wall") {
        g.fillStyle = "#1b1b2e"; g.strokeStyle = "#2c2c48"; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(px - cell * 0.44, py - cell * 0.44, cell * 0.88, cell * 0.88, cell * 0.14); g.fill(); g.stroke();
        g.strokeStyle = "rgba(255,255,255,0.05)";
        for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(px - cell * 0.4 + k * cell * 0.2, py + cell * 0.4); g.lineTo(px - cell * 0.2 + k * cell * 0.2, py - cell * 0.4); g.stroke(); }
      } else if (c.k === "source") {
        g.fillStyle = "#cfd8ff";
        g.beginPath(); g.roundRect(px - cell * 0.36, py - cell * 0.3, cell * 0.72, cell * 0.6, cell * 0.14); g.fill();
        g.fillStyle = COLOUR[c.color];
        g.shadowColor = COLOUR[c.color]; g.shadowBlur = 16;
        const dx = [0, 1, 0, -1][c.dir], dy = [-1, 0, 1, 0][c.dir];
        g.beginPath(); g.arc(px + dx * cell * 0.3, py + dy * cell * 0.3, cell * 0.12, 0, 6.28); g.fill();
        g.shadowBlur = 0;
      } else if (c.k === "target") {
        const have = got.get(i) ?? 0;
        const ok = have === c.want;
        const col = COLOUR[c.want];
        g.strokeStyle = col; g.lineWidth = Math.max(2, cell * 0.07);
        g.shadowColor = col; g.shadowBlur = ok ? 24 + Math.sin(t * 5) * 6 : 6;
        g.beginPath(); g.arc(px, py, cell * 0.3, 0, 6.28); g.stroke();
        g.fillStyle = ok ? col : have ? COLOUR[have] ?? "#fff" : "rgba(255,255,255,0.06)";
        g.globalAlpha = ok ? 1 : have ? 0.45 : 1;
        g.beginPath(); g.arc(px, py, cell * 0.18, 0, 6.28); g.fill();
        g.globalAlpha = 1; g.shadowBlur = 0;
        if (have && !ok) { g.fillStyle = "#fff"; g.font = `700 ${Math.round(cell * 0.22)}px Futura, sans-serif`; g.textAlign = "center"; g.fillText("✕", px, py + cell * 0.08); }
      } else if (c.k === "piece") {
        drawPiece(c.p, px, py, c.fixed);
      }
    });
    // win sweep
    if (mode === "won") {
      const k = Math.min(1, (now - wonAt) / 900);
      g.fillStyle = `rgba(255,255,255,${0.12 * (1 - k)})`;
      g.fillRect(0, 0, W, H);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function drawPiece(p: Piece, px: number, py: number, fixed: boolean) {
  const r = cell * 0.4;
  if (fixed) { g.strokeStyle = "rgba(255,255,255,0.25)"; g.setLineDash([3, 3]); g.lineWidth = 1; g.strokeRect(px - cell * 0.46, py - cell * 0.46, cell * 0.92, cell * 0.92); g.setLineDash([]); }
  if (p === "P") {
    g.fillStyle = "rgba(200,215,255,0.22)"; g.strokeStyle = "#dfe6ff"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(px, py - r); g.lineTo(px + r * 0.9, py + r * 0.7); g.lineTo(px - r * 0.9, py + r * 0.7); g.closePath(); g.fill(); g.stroke();
    const grd = g.createLinearGradient(px - r, py, px + r, py);
    grd.addColorStop(0, "rgba(255,59,92,0.5)"); grd.addColorStop(0.5, "rgba(43,255,136,0.5)"); grd.addColorStop(1, "rgba(59,123,255,0.5)");
    g.fillStyle = grd; g.beginPath(); g.moveTo(px, py - r * 0.3); g.lineTo(px + r * 0.45, py + r * 0.5); g.lineTo(px - r * 0.45, py + r * 0.5); g.closePath(); g.fill();
    return;
  }
  const s = p === "/" ? 1 : -1;
  g.strokeStyle = "#f2f5ff"; g.lineWidth = Math.max(3, cell * 0.09); g.lineCap = "round";
  g.shadowColor = "#9fb3ff"; g.shadowBlur = 8;
  g.beginPath(); g.moveTo(px - r * 0.8, py + s * r * 0.8); g.lineTo(px + r * 0.8, py - s * r * 0.8); g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = "rgba(120,140,200,0.7)"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(px - r * 0.8 + 3, py + s * r * 0.8 + 3 * s); g.lineTo(px + r * 0.8 + 3, py - s * r * 0.8 + 3 * s); g.stroke();
}

// ---------- Menus ----------
function setPaused(p: boolean) {
  if (mode !== "play" && mode !== "paused") return;
  mode = p ? "paused" : "play";
  $("pause").hidden = !p;
}
function openList() {
  mode = "menu";
  const grid = $("list-grid");
  grid.innerHTML = "";
  const open = unlocked();
  for (let i = 0; i < COUNT; i++) {
    const b = document.createElement("button");
    b.type = "button";
    const done = best[i] !== undefined;
    b.className = "lvl" + (i > open ? " locked" : "") + (i === open && !done ? " next" : "");
    b.innerHTML = `${i + 1}<small>${done ? "★".repeat(starsFor(i, best[i])) : ""}</small>`;
    if (i <= open) b.addEventListener("click", () => load(i));
    grid.appendChild(b);
  }
  $("list-stars").textContent = `★ ${totalStars()} / ${COUNT * 3}`;
  show("list");
}
function home() {
  mode = "menu";
  $("play-note").textContent = Object.keys(best).length ? `Carry on at level ${unlocked() + 1}` : `${COUNT} levels`;
  show("start");
}
$("btn-play").addEventListener("click", () => { unlockAudio(); load(unlocked()); });
$("btn-open-list").addEventListener("click", openList);
$("btn-list-back").addEventListener("click", home);
$("btn-levels").addEventListener("click", openList);
$("btn-pause").addEventListener("click", () => setPaused(mode === "play"));
$("btn-resume").addEventListener("click", () => setPaused(false));
$("btn-restart").addEventListener("click", () => load(idx));
$("btn-quit").addEventListener("click", openList);
$("btn-next").addEventListener("click", () => load(Math.min(idx + 1, COUNT - 1)));
$("btn-again").addEventListener("click", () => load(idx));
$("btn-list").addEventListener("click", openList);
addEventListener("blur", () => setPaused(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
addEventListener("keydown", (e) => { if (!$("game").hidden && (e.key === "p" || e.key === "P" || e.key === "Escape")) { setPaused(mode === "play"); e.preventDefault(); } });

const muteBtns = document.querySelectorAll<HTMLButtonElement>(".mute");
const paintMute = () => muteBtns.forEach((b) => { b.textContent = isMuted() ? "🔇" : "🔊"; b.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on"); });
muteBtns.forEach((b) => b.addEventListener("click", () => { unlockAudio(); setMuted(!isMuted()); paintMute(); }));
paintMute();
home();
void NAME;

declare global { interface Window { __game: unknown } }
window.__game = {
  get mode() { return mode; },
  get level() { return level; },
  load,
  tapCell,
};
