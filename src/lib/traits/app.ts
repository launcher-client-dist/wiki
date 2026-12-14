/**
 * The trait calculator (/pt/talentos/ …): the game's trait wheel as an SVG star chart, a level field that sets the
 * points (1 every `pointsPerLevels` levels), and a build that lives in the query string so it can be shared:
 *   ?lv=40&b=0a0a0b…   lv = the character's level; b = the points in the order they were spent, 2 base-36 chars each
 *                      (the trait's index in src/data/trait-tree.json). The order is the leveling plan.
 * The rules are the game's: a rank needs the listed ranks of its parents (for the single-point capstones and the
 * nodes below them, any one of the listed capstones); a trait with exclusions can't be taken once one is owned.
 */

interface Rank { v: number | null; req: [number, number][] }
interface Trait { id: string; name: string; text: string; max: number; ranks: Rank[]; excl: number[]; tree: number; depth: number }
interface Preset { name: string; level: number; picks: string[] }
interface Config {
  version: string;
  per: number;
  roots: number[];
  branches: string[];
  traits: Trait[];
  presets: Preset[];
  s: Record<string, string>;
}

const COL = ["#ff8a5c", "#f4c542", "#7aa7ff", "#a9b4c8", "#e45fa8", "#58c7b8", "#b28cff", "#8f9bb0", "#7ed46b", "#5ec8f0"];
const R = [175, 310, 480, 690, 850];
const MAX_LEVEL = 200;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fill = (tpl: string, v: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

export function startTraits(root: HTMLElement): void {
  const C = JSON.parse(root.dataset.config!) as Config;
  const T = C.traits, N = T.length, S = C.s;
  const byId = new Map(T.map((t, i) => [t.id, i]));
  const $ = <E extends Element>(sel: string) => root.querySelector<E>(sel)!;
  const svg = $<SVGSVGElement>("[data-svg]");
  const lv = $<HTMLInputElement>("[data-level]");

  let order: number[] = [];
  let level = 30;
  let sel: number | null = null;

  const pts = () => { const p = new Array<number>(N).fill(0); for (const i of order) p[i]++; return p; };
  const budget = () => Math.floor(level / C.per);
  /** Capstone-to-capstone links are "any of"; every other link is required. */
  const reqOk = (i: number, rank: number, p: number[]) => {
    const rs = T[i].ranks[rank].req;
    const isOr = (r: [number, number]) => T[r[0]].max === 1 && T[i].max === 1;
    const any = rs.filter(isOr), all = rs.filter((r) => !isOr(r));
    return all.every((r) => p[r[0]] >= r[1]) && (any.length === 0 || any.some((r) => p[r[0]] >= r[1]));
  };
  const blockedBy = (i: number, p: number[]) => T[i].excl.filter((j) => p[j] > 0);
  const canAdd = (i: number, p = pts()) => {
    if (p[i] >= T[i].max) return "max";
    if (blockedBy(i, p).length) return "blocked";
    if (!reqOk(i, p[i], p)) return "locked";
    if (order.length >= budget()) return "nopts";
    return "";
  };
  const validAll = (p: number[]) => { for (let j = 0; j < N; j++) for (let k = 0; k < p[j]; k++) if (!reqOk(j, k, p)) return false; return true; };
  const canRemove = (i: number) => { const p = pts(); if (!p[i]) return false; p[i]--; return validAll(p); };
  const why = (w: string, i: number) => (w === "nopts" ? S.noPoints : w === "blocked" ? `${S.blocked}: ${blockedBy(i, pts()).map((j) => T[j].name).join(", ")}` : w === "locked" ? S.locked : "");
  const add = (i: number) => { const w = canAdd(i); if (w) { toast(why(w, i)); return; } order.push(i); render(); };
  const rem = (i: number) => { if (!canRemove(i)) { if (pts()[i]) toast(S.dependent); return; } order.splice(order.lastIndexOf(i), 1); render(); };

  // layout: ten sectors of 36°, the root at the centre ring, each depth on its own ring
  const pos: [number, number, number][] = new Array(N);
  C.roots.forEach((_, s) => {
    const a0 = ((s * 36 - 90) * Math.PI) / 180;
    const mem = T.map((_, i) => i).filter((i) => T[i].tree === s);
    const at = (i: number, r: number, da: number) => { const a = a0 + (da * Math.PI) / 180; pos[i] = [Math.cos(a) * r, Math.sin(a) * r, a]; };
    mem.filter((i) => T[i].depth <= 1).forEach((i) => at(i, R[T[i].depth], 0));
    const d2 = mem.filter((i) => T[i].depth === 2);
    d2.forEach((i, k) => at(i, R[2], (k - (d2.length - 1) / 2) * 11));
    const par = (i: number) => T[i].ranks[0].req.map((r) => r[0]).filter((j) => T[j].tree === s && T[j].depth === 2)[0];
    const d3 = mem.filter((i) => T[i].depth === 3).sort((a, b) => d2.indexOf(par(a)) - d2.indexOf(par(b)) || a - b);
    d3.forEach((i, k) => at(i, R[3], (k - (d3.length - 1) / 2) * 5.6));
    const d4 = mem.filter((i) => T[i].depth === 4);
    const used = new Set<number>();
    d4.forEach((i) => {
      const ps = T[i].ranks[0].req.map((r) => r[0]).filter((j) => pos[j] && T[j].depth === 3);
      let k = ps.length ? Math.round(ps.reduce((sum, j) => sum + ((pos[j][2] - a0) * 180) / Math.PI, 0) / ps.length) : 0;
      while (used.has(k)) k += 6;
      used.add(k);
      at(i, R[4], k);
    });
  });

  function short(s: string): string[] {
    if (s.length <= 14) return [s];
    const w = s.split(" ");
    if (w.length === 1) return [s.length > 15 ? `${s.slice(0, 14)}…` : s];
    let a = "", b = "";
    for (const x of w) { if ((`${a} ${x}`).trim().length <= 14 && !b) a = `${a} ${x}`.trim(); else b = `${b} ${x}`.trim(); }
    return [a, b.length > 15 ? `${b.slice(0, 14)}…` : b];
  }
  const num = (v: number) => (+v).toLocaleString(document.documentElement.lang || undefined);
  const desc = (i: number, v: number | null) => esc(T[i].text || S.noText).replace("{0}", `<b>${v == null ? "X" : num(v)}</b>`);

  function render() {
    const p = pts(), B = budget(), used = order.length;
    const pe = $<HTMLElement>("[data-points]");
    pe.textContent = fill(S.pointsOf, { used, total: B });
    pe.classList.toggle("over", used > B);
    let g = "";
    C.roots.forEach((_, s) => {
      const a = ((s * 36 - 90) * Math.PI) / 180;
      g += `<text x="${Math.cos(a) * 118}" y="${Math.sin(a) * 118}" text-anchor="middle" dominant-baseline="middle" font-size="13" font-weight="700" fill="${COL[s]}">${esc(C.branches[s])}</text>`;
    });
    for (let i = 0; i < N; i++) {
      for (const j of new Set(T[i].ranks[0].req.map((r) => r[0]))) {
        const on = p[i] > 0 && p[j] > 0;
        g += `<line x1="${pos[j][0]}" y1="${pos[j][1]}" x2="${pos[i][0]}" y2="${pos[i][1]}" stroke="${on ? COL[T[i].tree] : "currentColor"}" stroke-opacity="${on ? 0.95 : 0.18}" stroke-width="${on ? 4 : 2}"/>`;
      }
    }
    for (let i = 0; i < N; i++) {
      const [x, y] = pos[i], t = T[i], c = COL[t.tree], own = p[i], w = canAdd(i, p);
      const bl = w === "blocked" && !own, av = !w, r = t.max === 1 ? 20 : 24;
      const fillC = own ? c : "var(--surface)";
      const stroke = sel === i ? "var(--accent)" : bl ? "var(--danger)" : av ? "var(--accent)" : own ? c : "var(--border-strong)";
      const op = own || av || sel === i ? 1 : bl ? 0.35 : 0.6;
      g += `<g class="tn" data-i="${i}" opacity="${op}"><circle cx="${x}" cy="${y}" r="${r}" fill="${fillC}" stroke="${stroke}" stroke-width="${sel === i ? 5 : 3}"${t.max === 1 ? ' stroke-dasharray="5 3"' : ""}/>`;
      g += `<text x="${x}" y="${y + 1}" text-anchor="middle" dominant-baseline="middle" font-size="${t.max === 1 ? 11 : 13}" font-weight="700" fill="${own ? "#14121f" : "currentColor"}">${t.max === 1 ? (own ? "✓" : bl ? "✕" : "★") : `${own}/${t.max}`}</text>`;
      short(t.name).forEach((ln, k) => { g += `<text x="${x}" y="${y + r + 13 + k * 12}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".9">${esc(ln)}</text>`; });
      g += "</g>";
    }
    svg.innerHTML = `<g style="color:var(--text)">${g}</g>`;
    renderCard(p); renderSum(p); renderPlan(); save();
  }

  function renderCard(p: number[]) {
    const el = $<HTMLElement>("[data-card]");
    if (sel == null) { el.innerHTML = `<p class="tb-empty">${esc(S.pick)}</p>`; return; }
    const i = sel, t = T[i], own = p[i], cur = own ? t.ranks[own - 1].v : t.ranks[0].v;
    let h = `<h2 style="color:${COL[t.tree]}">${esc(t.name)}</h2><div class="tb-small">${esc(C.branches[t.tree])} · ${own}/${t.max}</div>`;
    h += `<p class="tb-desc">${desc(i, cur)}</p>`;
    if (t.max > 1 && t.ranks[0].v != null) h += `<div class="tb-vals">${t.ranks.map((r, k) => `<span class="${k === own - 1 ? "cur" : ""}">${num(r.v ?? 0)}</span>`).join("")}</div>`;
    const rs = t.ranks[Math.min(own, t.max - 1)].req;
    const isOr = t.max === 1 && rs.length > 1 && rs.every((r) => T[r[0]].max === 1);
    if (rs.length) {
      h += `<div class="tb-small">${esc(S.req)}${isOr ? ` (${esc(S.anyOf)})` : ""}</div><ul class="tb-req">${rs.map((r) => {
        const ok = p[r[0]] >= r[1];
        return `<li class="${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${esc(T[r[0]].name)}${T[r[0]].max > 1 ? ` ${r[1]}/${T[r[0]].max}` : ""}</li>`;
      }).join("")}</ul>`;
    }
    if (t.excl.length) {
      const b = blockedBy(i, p);
      h += `<div class="tb-warn">${b.length ? `${esc(S.blocked)}: ${b.map((j) => esc(T[j].name)).join(", ")}` : esc(S.chooseOne)}<br><span class="tb-small">${esc(S.excl)}: ${t.excl.map((j) => esc(T[j].name)).join(", ")}</span></div>`;
    }
    const w = canAdd(i, p);
    h += `<div class="tb-act"><button type="button" data-rem ${canRemove(i) ? "" : "disabled"} aria-label="${esc(S.remove)}">−</button><button type="button" class="plus" data-add ${w ? "disabled" : ""} aria-label="${esc(S.add)}">+</button></div>`;
    if (w && w !== "max") h += `<p class="tb-small no">${esc(w === "nopts" ? S.noPoints : w === "blocked" ? S.blocked : S.locked)}</p>`;
    el.innerHTML = h;
    el.querySelector<HTMLButtonElement>("[data-add]")!.onclick = () => add(i);
    el.querySelector<HTMLButtonElement>("[data-rem]")!.onclick = () => rem(i);
  }

  function renderSum(p: number[]) {
    const el = $<HTMLElement>("[data-sum]");
    const own = [...Array(N).keys()].filter((i) => p[i]);
    if (!own.length) { el.innerHTML = `<p class="tb-empty">${esc(S.none)}</p>`; return; }
    el.innerHTML = own.map((i) => `<button type="button" data-i="${i}" style="border-color:${COL[T[i].tree]}">${esc(T[i].name)}${T[i].max > 1 ? ` ${p[i]}/${T[i].max}` : ""}</button>`).join("")
      + `<p class="tb-small tb-full">${order.length} ${esc(S.points)} · ${esc(fill(S.minLevel, { n: order.length * C.per }))}</p>`;
    el.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.onclick = () => { sel = +b.dataset.i!; focusNode(sel); render(); }));
  }

  function renderPlan() {
    const c: Record<number, number> = {};
    $<HTMLElement>("[data-plan]").innerHTML = order.map((i, k) => {
      c[i] = (c[i] ?? 0) + 1;
      return `<li><b>${esc(fill(S.lvShort, { n: (k + 1) * C.per }))}</b><span>${esc(T[i].name)}${T[i].max > 1 ? ` ${c[i]}/${T[i].max}` : ""}</span></li>`;
    }).join("");
  }

  // pan & zoom (mouse wheel, drag, pinch)
  const FULL = [-950, -950, 1900, 1900];
  let vb = [...FULL];
  const setVB = () => svg.setAttribute("viewBox", vb.join(" "));
  const zoomAt = (f: number, cx: number, cy: number) => { const nw = Math.min(2600, Math.max(260, vb[2] * f)); const k = nw / vb[2]; vb = [cx - (cx - vb[0]) * k, cy - (cy - vb[1]) * k, nw, nw]; setVB(); };
  const toSvg = (ex: number, ey: number) => {
    const r = svg.getBoundingClientRect(); const s = Math.max(vb[2] / r.width, vb[3] / r.height);
    const ox = vb[0] + (vb[2] - r.width * s) / 2, oy = vb[1] + (vb[3] - r.height * s) / 2;
    return [ox + (ex - r.left) * s, oy + (ey - r.top) * s, s];
  };
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = toSvg(e.clientX, e.clientY); zoomAt(e.deltaY > 0 ? 1.15 : 0.87, x, y); }, { passive: false });
  const ptr = new Map<number, [number, number]>();
  let moved = 0, pinch0: number | null = null;
  svg.addEventListener("pointerdown", (e) => {
    svg.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; svg.classList.add("drag");
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  svg.addEventListener("pointermove", (e) => {
    if (!ptr.has(e.pointerId)) return;
    const [px, py] = ptr.get(e.pointerId)!; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2 && pinch0) {
      const [a, b] = [...ptr.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const [x, y] = toSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); zoomAt(pinch0 / d, x, y); pinch0 = d; moved = 99; return;
    }
    const s = toSvg(0, 0)[2]; const dx = e.clientX - px, dy = e.clientY - py;
    moved += Math.abs(dx) + Math.abs(dy); vb[0] -= dx * s; vb[1] -= dy * s; setVB();
  });
  const up = (e: PointerEvent) => {
    ptr.delete(e.pointerId); if (ptr.size < 2) pinch0 = null; if (!ptr.size) svg.classList.remove("drag");
    if (moved < 6 && e.type === "pointerup" && e.button === 0) {
      const g = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGGElement>(".tn");
      if (g) { const i = +g.dataset.i!; if (sel === i && !canAdd(i)) add(i); sel = i; render(); }
    }
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("contextmenu", (e) => { const g = (e.target as Element).closest<SVGGElement>(".tn"); if (g) { e.preventDefault(); sel = +g.dataset.i!; rem(sel); } });
  $<HTMLButtonElement>("[data-zoom-in]").onclick = () => zoomAt(0.75, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2);
  $<HTMLButtonElement>("[data-zoom-out]").onclick = () => zoomAt(1.33, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2);
  $<HTMLButtonElement>("[data-zoom-fit]").onclick = () => { vb = [...FULL]; setVB(); };
  const focusNode = (i: number) => { const [x, y] = pos[i]; const w = Math.min(vb[2], 900); vb = [x - w / 2, y - w / 2, w, w]; setVB(); };
  const focusBranch = (s: number) => { const a = ((s * 36 - 90) * Math.PI) / 180; const x = Math.cos(a) * 520, y = Math.sin(a) * 520; vb = [x - 520, y - 520, 1040, 1040]; setVB(); };
  root.querySelectorAll<HTMLButtonElement>("[data-branch]").forEach((b) => (b.onclick = () => focusBranch(+b.dataset.branch!)));

  // presets, level, clear
  const pre = $<HTMLSelectElement>("[data-preset]");
  pre.onchange = () => {
    const p = C.presets[+pre.value]; if (!p) return;
    order = []; setLevel(Math.max(level, p.level), false);
    for (const s of p.picks) { const [id, n] = s.split("*"); const i = byId.get(id); if (i == null) continue; for (let k = 0; k < (+n || 1); k++) if (!canAdd(i)) order.push(i); }
    pre.value = ""; sel = null; render();
  };
  function setLevel(v: number, draw = true) { level = Math.max(1, Math.min(MAX_LEVEL, Math.trunc(v) || 1)); lv.value = String(level); if (draw) render(); }
  lv.onchange = () => setLevel(+lv.value);
  $<HTMLButtonElement>("[data-level-down]").onclick = () => setLevel(level - 1);
  $<HTMLButtonElement>("[data-level-up]").onclick = () => setLevel(level + 1);
  $<HTMLButtonElement>("[data-reset]").onclick = () => { order = []; sel = null; render(); };

  // the build in the query string: ?lv=40&b=…
  const code = () => { const q = new URLSearchParams(location.search); q.set("lv", String(level)); if (order.length) q.set("b", order.map((i) => i.toString(36).padStart(2, "0")).join("")); else q.delete("b"); return q.toString(); };
  const link = () => `${location.origin}${location.pathname}?${code()}`;
  function save() { try { const q = code(); if (q !== location.search.slice(1)) history.replaceState(history.state, "", `${location.pathname}?${q}${location.hash}`); } catch { /* sandboxed */ } }
  function load() {
    const q = new URLSearchParams(location.search);
    const l = Number(q.get("lv")); if (l) setLevel(l, false);
    order = [];
    const b = (q.get("b") ?? "").toLowerCase().replace(/[^0-9a-z]/g, "");
    for (let k = 0; k + 1 < b.length; k += 2) {
      const i = parseInt(b.slice(k, k + 2), 36);
      if (i < N && !canAdd(i)) order.push(i); // a link that breaks a rule (or an old index) keeps what still holds
    }
  }
  $<HTMLButtonElement>("[data-share]").onclick = async () => {
    const u = link();
    try { await navigator.clipboard.writeText(u); toast(S.copied); } catch { toast(u); }
  };
  addEventListener("popstate", () => { load(); render(); });

  let tt: ReturnType<typeof setTimeout> | undefined;
  function toast(s: string) {
    if (!s) return;
    const t = $<HTMLElement>("[data-toast]"); t.textContent = s; t.classList.add("on");
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2000);
  }

  root.classList.add("ready");
  load();
  render();
}
