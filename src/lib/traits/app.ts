/**
 * The trait calculator (/pt/talentos/ …): the game's trait wheel as an SVG star chart, a level field that sets the
 * points (1 every `pointsPerLevels` levels), and a build that lives in the query string so it can be shared:
 *   ?lv=40&n=Name&c=rogue&b=0a0a0b…   lv = the character's level; n = the build's name; c = the class (a label: the tree is the same for every class); b = the points in the order they were spent, 2 base-36 chars each
 *                      (the trait's index in src/data/trait-tree.json). The order is the leveling plan.
 * Positions and icons are the game's own Traits window. The rules are the game's: a rank needs the listed ranks of its parents (for the single-point capstones and the
 * nodes below them, any one of the listed capstones); a trait with exclusions can't be taken once one is owned.
 */

interface Rank { v: number | null; req: [number, number][] }
interface Trait { id: string; name: string; text: string; max: number; ranks: Rank[]; excl: number[]; tree: number; depth: number; x: number; y: number }
interface Preset { name: string; level: number; cls: string; picks: string[] }
interface Config {
  version: string;
  per: number;
  roots: number[];
  branches: string[];
  traits: Trait[];
  icons: string;
  sheet: { cols: number; w: number; h: number; width: number; height: number };
  presets: Preset[];
  classes: { key: string; name: string }[];
  s: Record<string, string>;
}

/** Each tree's colour, from its icons in the game. */
const COL = ["#e8584f", "#9cc34f", "#a886e0", "#ef6f62", "#e0569a", "#e3c04a", "#4fc0c4", "#e7963c", "#5fbf68", "#6f9ee8"];
const ICON = 64;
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
  let cls = "";
  const nameIn = $<HTMLInputElement>("[data-build-name]");
  const titleEl = $<HTMLElement>("[data-build-title]");
  const bname = () => nameIn.value.trim().slice(0, 60);
  let tipFor = -1;
  const clsIn = $<HTMLSelectElement>("[data-class]");
  const clsName = (k: string) => C.classes.find((c) => c.key === k)?.name ?? "";

  const enc = () => order.map((i) => i.toString(36).padStart(2, "0")).join("");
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

  // layout: the game's own tree (each node where the Traits window puts it)
  const pos: [number, number][] = T.map((t) => [t.x, t.y]);
  const centre = C.roots.map((_, s) => { const m = T.filter((t) => t.tree === s); return [m.reduce((a, t) => a + t.x, 0) / m.length, m.reduce((a, t) => a + t.y, 0) / m.length]; });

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

  /** Every rank of a trait with the game's text at that rank; the owned one marked, the next one tagged. */
  function rankTable(i: number, own: number) {
    const t = T[i];
    if (t.max === 1) return `<p class="tb-desc">${desc(i, t.ranks[0].v)}</p>`;
    return `<table class="tb-ranks"><tbody>${t.ranks.map((r, k) => {
      const c = k === own - 1 ? "cur" : k === own ? "nx" : "";
      const tag = c === "cur" ? `<em>${esc(S.current)}</em>` : c === "nx" ? `<em>${esc(S.next)}</em>` : "";
      return `<tr class="${c}"><th>${esc(fill(S.rankN, { n: k + 1 }))}${tag}</th><td>${desc(i, r.v)}</td></tr>`;
    }).join("")}</tbody></table>`;
  }

  function render() {
    const p = pts(), B = budget(), used = order.length;
    const pe = $<HTMLElement>("[data-points]");
    pe.textContent = fill(S.pointsOf, { used, total: B });
    pe.classList.toggle("over", used > B);
    let g = "";
    for (let i = 0; i < N; i++) {
      for (const j of new Set(T[i].ranks.flatMap((r) => r.req.map((q) => q[0])))) {
        const on = p[i] > 0 && p[j] > 0;
        g += `<line x1="${pos[j][0]}" y1="${pos[j][1]}" x2="${pos[i][0]}" y2="${pos[i][1]}" stroke="${on ? COL[T[i].tree] : "currentColor"}" stroke-opacity="${on ? 0.95 : 0.22}" stroke-width="${on ? 5 : 2}"/>`;
      }
    }
    const h = ICON / 2;
    for (let i = 0; i < N; i++) {
      const [x, y] = pos[i], t = T[i], c = COL[t.tree], own = p[i], w = canAdd(i, p);
      const bl = w === "blocked" && !own, av = !w;
      const state = own ? "own" : av ? "av" : bl ? "bl" : "off";
      const stroke = sel === i ? "#ffffff" : own ? c : av ? "#f4c542" : bl ? "#e5484d" : "#3a3c52";
      g += `<g class="tn ${state}${sel === i ? " sel" : ""}" data-i="${i}"><title>${esc(t.name)}</title>`;
      g += `<rect x="${x - h - 5}" y="${y - h - 5}" width="${ICON + 10}" height="${ICON + 10}" rx="9" fill="#0d0e16" stroke="${stroke}" stroke-width="${sel === i ? 6 : own || av ? 4 : 2}"/>`;
      const sx = (i % C.sheet.cols) * C.sheet.w, sy = Math.floor(i / C.sheet.cols) * C.sheet.h;
      g += `<svg x="${x - h}" y="${y - h}" width="${ICON}" height="${ICON}" viewBox="${sx} ${sy} ${C.sheet.w} ${C.sheet.h}" preserveAspectRatio="xMidYMid meet"><image href="${C.icons}" width="${C.sheet.width}" height="${C.sheet.height}"/></svg>`;
      if (bl) g += `<path d="M${x - h + 8} ${y - h + 8}L${x + h - 8} ${y + h - 8}M${x + h - 8} ${y - h + 8}L${x - h + 8} ${y + h - 8}" stroke="#e5484d" stroke-width="6" stroke-linecap="round"/>`;
      if (t.max > 1 || own) {
        const label = t.max > 1 ? `${own}/${t.max}` : "✓";
        g += `<rect x="${x + h - 34}" y="${y + h - 14}" width="44" height="24" rx="12" fill="${own ? c : "#1c1d2b"}" stroke="${own ? c : "#3a3c52"}" stroke-width="2"/>`;
        g += `<text x="${x + h - 12}" y="${y + h - 1}" text-anchor="middle" dominant-baseline="middle" font-size="15" font-weight="700" fill="${own ? "#14121f" : "currentColor"}">${label}</text>`;
      }
      short(t.name).forEach((ln, k) => { g += `<text class="lbl" x="${x}" y="${y + h + 26 + k * 15}" text-anchor="middle" font-size="14" fill="currentColor">${esc(ln)}</text>`; });
      g += "</g>";
    }
    svg.innerHTML = `<g>${g}</g>`;
    tipFor = -1; titleEl.textContent = bname(); titleEl.hidden = !bname(); renderCard(p); renderSum(p); renderPlan(); save();
  }

  function renderCard(p: number[]) {
    const el = $<HTMLElement>("[data-card]");
    if (sel == null) { el.innerHTML = `<p class="tb-empty">${esc(S.pick)}</p>`; return; }
    const i = sel, t = T[i], own = p[i];
    let h = `<h2 style="color:${COL[t.tree]}">${esc(t.name)}</h2><div class="tb-small">${esc(C.branches[t.tree])} · ${own}/${t.max}</div>`;
    h += rankTable(i, own);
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
  const FULL = [-860, -940, 1720, 1880];
  let vb = [...FULL];
  const setVB = () => { svg.setAttribute("viewBox", vb.join(" ")); svg.classList.toggle("labels", vb[2] < 1100); };
  const zoomAt = (f: number, cx: number, cy: number) => { const nw = Math.min(2600, Math.max(300, vb[2] * f)); const k = nw / vb[2]; vb = [cx - (cx - vb[0]) * k, cy - (cy - vb[1]) * k, nw, vb[3] * k]; setVB(); };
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
  const tip = $<HTMLElement>("[data-tip]");
  const stage = svg.parentElement!;
  svg.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || ptr.size) { tip.hidden = true; tipFor = -1; return; }
    const g = (e.target as Element).closest<SVGGElement>(".tn");
    if (!g) { tip.hidden = true; tipFor = -1; return; }
    const i = +g.dataset.i!;
    if (i !== tipFor) {
      tipFor = i; const own = pts()[i], t = T[i];
      tip.innerHTML = `<b style="color:${COL[t.tree]}">${esc(t.name)}</b><span class="tb-small">${esc(C.branches[t.tree])} · ${own}/${t.max}</span>${rankTable(i, own)}`;
      tip.hidden = false;
    }
    const r = stage.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
    let x = e.clientX - r.left + 18, y = e.clientY - r.top + 18;
    if (x + w > r.width - 8) x = e.clientX - r.left - w - 18;
    if (y + hh > r.height - 8) y = Math.max(8, r.height - hh - 8);
    tip.style.transform = `translate(${Math.max(8, x)}px, ${y}px)`;
  });
  svg.addEventListener("pointerleave", () => { tip.hidden = true; tipFor = -1; });
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("contextmenu", (e) => { const g = (e.target as Element).closest<SVGGElement>(".tn"); if (g) { e.preventDefault(); sel = +g.dataset.i!; rem(sel); } });
  $<HTMLButtonElement>("[data-zoom-in]").onclick = () => zoomAt(0.75, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2);
  $<HTMLButtonElement>("[data-zoom-out]").onclick = () => zoomAt(1.33, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2);
  $<HTMLButtonElement>("[data-zoom-fit]").onclick = () => { vb = [...FULL]; setVB(); };
  const focusNode = (i: number) => { const [x, y] = pos[i]; const w = Math.min(vb[2], 800); vb = [x - w / 2, y - w / 2, w, w]; setVB(); };
  const focusBranch = (s: number) => { const [x, y] = centre[s]; vb = [x - 380, y - 380, 760, 760]; setVB(); };
  root.querySelectorAll<HTMLButtonElement>("[data-branch]").forEach((b) => (b.onclick = () => focusBranch(+b.dataset.branch!)));

  // presets, level, clear
  const pre = $<HTMLSelectElement>("[data-preset]");
  pre.onchange = () => {
    const p = C.presets[+pre.value]; if (!p) return;
    order = []; setLevel(Math.max(level, p.level), false); cls = p.cls; clsIn.value = cls;
    for (const s of p.picks) { const [id, n] = s.split("*"); const i = byId.get(id); if (i == null) continue; for (let k = 0; k < (+n || 1); k++) if (!canAdd(i)) order.push(i); }
    pre.value = ""; sel = null; render();
  };
  function setLevel(v: number, draw = true) { level = Math.max(1, Math.min(MAX_LEVEL, Math.trunc(v) || 1)); lv.value = String(level); if (draw) render(); }
  lv.onchange = () => setLevel(+lv.value);
  $<HTMLButtonElement>("[data-level-down]").onclick = () => setLevel(level - 1);
  $<HTMLButtonElement>("[data-level-up]").onclick = () => setLevel(level + 1);
  clsIn.onchange = () => { cls = clsIn.value; render(); };
  $<HTMLButtonElement>("[data-reset]").onclick = () => { order = []; sel = null; render(); };

  // the build in the query string: ?lv=40&b=…
  const code = () => { const q = new URLSearchParams({ lv: String(level) }); if (bname()) q.set("n", bname()); if (cls) q.set("c", cls); if (order.length) q.set("b", enc()); return q.toString(); };
  const link = () => `${location.origin}${location.pathname}?${code()}`;
  const savedQuery = (x: Saved) => { const q = new URLSearchParams({ lv: String(x.lv) }); q.set("n", x.name); if (x.c) q.set("c", x.c); q.set("b", x.b); return q.toString(); };
  function save() { try { const q = code(); if (q !== location.search.slice(1)) history.replaceState(history.state, "", `${location.pathname}?${q}${location.hash}`); } catch { /* sandboxed */ } }
  function load() {
    const q = new URLSearchParams(location.search);
    const l = Number(q.get("lv")); if (l) setLevel(l, false);
    const c = q.get("c") ?? ""; cls = C.classes.some((x) => x.key === c) ? c : ""; clsIn.value = cls;
    nameIn.value = (q.get("n") ?? "").slice(0, 60);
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
  $<HTMLButtonElement>("[data-discord]").onclick = async () => {
    const p = pts();
    const head = [`**${bname() || S.untitled}**`, cls ? clsName(cls) : "", fill(S.levelN, { n: level })].filter(Boolean).join(" · ");
    const list = [...Array(N).keys()].filter((i) => p[i]).map((i) => (T[i].max > 1 ? `${T[i].name} ${p[i]}/${T[i].max}` : T[i].name)).join(", ");
    const txt = `${head}\n${list || S.none}\n${link()}`;
    try { await navigator.clipboard.writeText(txt); toast(S.textCopied); } catch { toast(txt); }
  };
  addEventListener("popstate", () => { load(); render(); });


  // my builds: saved by name in this browser (localStorage); sharing one is its link
  const KEY = "opengea-trait-builds";
  interface Saved { name: string; lv: number; b: string; c?: string; at: number }
  const readSaved = (): Saved[] | null => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return null; } };
  const writeSaved = (v: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
  let armed = -1;
  function renderSaved() {
    const el = $<HTMLElement>("[data-saved]"); const list = readSaved();
    if (list == null) { el.innerHTML = `<p class="tb-empty">${esc(S.storageOff)}</p>`; return; }
    if (!list.length) { el.innerHTML = `<p class="tb-empty">${esc(S.noSaved)}</p>`; return; }
    el.innerHTML = list.map((x, k) => `<li><button type="button" class="nm" data-open="${k}"><b>${esc(x.name)}</b><span class="tb-small">${x.c ? `${esc(clsName(x.c))} · ` : ""}${esc(fill(S.lvShort, { n: x.lv }))} · ${x.b.length / 2} ${esc(S.points)}</span></button>`
      + `<button type="button" data-link="${k}">${esc(S.link)}</button><button type="button" class="del${armed === k ? " armed" : ""}" data-del="${k}">${esc(armed === k ? S.confirmDel : S.deleteBuild)}</button></li>`).join("");
    el.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((b) => (b.onclick = () => {
      const x = list[+b.dataset.open!]; history.replaceState(history.state, "", `${location.pathname}?${savedQuery(x)}`); load(); sel = null; armed = -1; render();
    }));
    el.querySelectorAll<HTMLButtonElement>("[data-link]").forEach((b) => (b.onclick = async () => {
      const x = list[+b.dataset.link!]; const u = `${location.origin}${location.pathname}?${savedQuery(x)}`;
      try { await navigator.clipboard.writeText(u); toast(S.copied); } catch { toast(u); }
    }));
    el.querySelectorAll<HTMLButtonElement>("[data-del]").forEach((b) => (b.onclick = () => {
      const k = +b.dataset.del!;
      if (armed !== k) { armed = k; renderSaved(); return; }
      list.splice(k, 1); writeSaved(list); armed = -1; renderSaved();
    }));
  }
  $<HTMLFormElement>("[data-save]").onsubmit = (e) => {
    e.preventDefault();
    const name = bname(); if (!name) { toast(S.needName); nameIn.focus(); return; }
    const list = readSaved(); if (list == null) { toast(S.storageOff); return; }
    const k = list.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
    const item: Saved = { name, lv: level, b: enc(), c: cls || undefined, at: Date.now() };
    if (k >= 0) list[k] = item; else list.unshift(item);
    if (!writeSaved(list)) { toast(S.storageOff); return; }
    armed = -1; toast(k >= 0 ? S.updated : S.saved); renderSaved();
  };
  nameIn.addEventListener("input", () => { titleEl.textContent = bname(); titleEl.hidden = !bname(); save(); });
  addEventListener("storage", (e) => { if (e.key === KEY) renderSaved(); });

  let tt: ReturnType<typeof setTimeout> | undefined;
  function toast(s: string) {
    if (!s) return;
    const t = $<HTMLElement>("[data-toast]"); t.textContent = s; t.classList.add("on");
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2000);
  }

  setVB();
  root.classList.add("ready");
  load();
  render();
  renderSaved();
}
