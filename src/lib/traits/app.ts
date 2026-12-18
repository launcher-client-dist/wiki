/**
 * The build builder's page code (/pt/builder/ …; the trait section /pt/talentos/ lists the traits and forwards old builder links here): the game's Traits window as an SVG, a level field that sets the points (the
 * server's rule: one every `per` levels plus one at each bonus level), and a build that lives in the query string so it
 * can be shared:
 *   ?lv=40&n=Name&c=rogue&b=two-handed-grip*3.one-hand-combat.two-handed-grip
 *     lv = the level; n = the build's name; c = the class (a label: the tree is the same for every class);
 *     b = the points in the order they were spent, by the trait's own id (the game's name for it, which never changes),
 *         "*N" for N points in a row, "." between. The order is the leveling plan. An id the tree doesn't have is skipped.
 *   ?sel=<id> opens with that trait picked; ?br=<branch id> with that branch in view.
 *     p = the stat points ("health*10.magic*4"), i = the worn items ("head_1042*2.hand1_353"): src/lib/build/link.ts.
 *   ?tab=traits opens the Traits tab (so do ?sel= and ?br=); a leftover ?ly= from the mock is ignored.
 * The rules are the server's: a rank needs every slot of its needs filled (any one trait of a slot is enough), and
 * can't be taken while a trait it excludes (or that excludes it) is held. Data: src/data/traits.json.
 */
import { buildQuery, decodeTraits, encodeTraits, parseQuery, type ClassKey } from "../build/link.ts";
import { startBuild, type PanelConfig } from "../build/panel.ts";

interface Rank { v: number | null; req: [number, number][][]; ex: [number, number][] }
interface Trait { id: string; name: string; text: string; href: string; max: number; ranks: Rank[]; branch: number; root: boolean; seasonal: boolean; x: number; y: number; icon: number }
interface Config {
  version: string;
  per: number;
  bonus: number[];
  branches: { id: string; name: string }[];
  traits: Trait[];
  icons: string;
  sheet: { cols: number; w: number; h: number; width: number; height: number };
  bounds: [number, number, number, number];
  classes: { key: string; name: string }[];
  s: Record<string, string>;
  b: PanelConfig;
}

const ICON = 64;
const MAX_LEVEL = 200; // the server has no cap; the same as the trait builder always had
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fill = (tpl: string, v: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

export function startTraits(root: HTMLElement): void {
  const C = JSON.parse(root.dataset.config!) as Config;
  const T = C.traits, N = T.length, S = C.s;
  const byId = new Map(T.map((t, i) => [t.id, i]));
  const $ = <E extends Element>(sel: string) => root.querySelector<E>(sel)!;
  const svg = $<SVGSVGElement>("[data-svg]");
  const lv = $<HTMLInputElement>("[data-level]");
  // who excludes whom, both ways (the data is symmetric; the server reads the rank's own list)
  const exOf: [number, number][][] = T.map((t) => t.ranks.flatMap((r) => r.ex));
  T.forEach((t, i) => t.ranks.forEach((r) => r.ex.forEach(([j]) => { if (!exOf[j]!.some(([k]) => k === i)) exOf[j]!.push([i, 1]); })));

  let order: number[] = [];
  let level = 30;
  let sel: number | null = null;
  let cls = "knight";
  const nameIn = $<HTMLInputElement>("[data-build-name]");
  const titleEl = $<HTMLElement>("[data-build-title]");
  const bname = () => nameIn.value.trim().slice(0, 60);
  let tipFor = -1;
  const clsBtns = root.querySelectorAll<HTMLButtonElement>("[data-class]");
  const clsName = (k: string) => C.classes.find((c) => c.key === k)?.name ?? "";
  const colour = (b: number) => `var(--branch-${b})`;
  let tab = "equip";
  C.b.items = JSON.parse($<HTMLElement>("[data-items]").textContent || "[]");
  const BLD = startBuild(root, { cls: () => cls as ClassKey, level: () => level, dual: () => { const d = byId.get("dual-wielding"); return d != null && pts()[d]! > 0; }, toast: (s) => toast(s), changed: () => render() }, C.b);

  const pointsAt = (l: number) => Math.floor(Math.max(0, l) / C.per) + C.bonus.filter((b) => l >= b).length;
  const levelFor = (n: number) => { let l = 1; while (pointsAt(l) < n && l < 10 * MAX_LEVEL) l++; return l; };
  /** The order as the link writes it: ids, a run of the same as id*N. */
  const enc = () => encodeTraits(order.map((i) => T[i]!.id));
  const dec = (b: string) => decodeTraits(b).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const pts = () => { const p = new Array<number>(N).fill(0); for (const i of order) p[i]++; return p; };
  const budget = () => pointsAt(level);
  /** Every slot of the rank's needs has a held trait at its rank. */
  const reqOk = (i: number, rank: number, p: number[]) => T[i]!.ranks[rank]!.req.every((slot) => slot.some(([j, n]) => p[j]! >= n));
  const blockedBy = (i: number, p: number[]) => [...new Set(exOf[i]!.filter(([j, n]) => p[j]! >= n).map(([j]) => j))];
  const canAdd = (i: number, p = pts()) => {
    if (p[i]! >= T[i]!.max) return "max";
    if (blockedBy(i, p).length) return "blocked";
    if (!reqOk(i, p[i]!, p)) return "locked";
    if (order.length >= budget()) return "nopts";
    return "";
  };
  const validAll = (p: number[]) => { for (let j = 0; j < N; j++) for (let k = 0; k < p[j]!; k++) if (!reqOk(j, k, p)) return false; return true; };
  const canRemove = (i: number) => { const p = pts(); if (!p[i]) return false; p[i]!--; return validAll(p); };
  const why = (w: string, i: number) => (w === "nopts" ? S.noPoints : w === "blocked" ? `${S.blocked}: ${blockedBy(i, pts()).map((j) => T[j]!.name).join(", ")}` : w === "locked" ? S.locked : "");
  const add = (i: number) => { const w = canAdd(i); if (w) { toast(why(w, i)); return; } order.push(i); render(); };
  const rem = (i: number) => { if (!canRemove(i)) { if (pts()[i]) toast(S.dependent); return; } order.splice(order.lastIndexOf(i), 1); render(); };

  const pos: [number, number][] = T.map((t) => [t.x, t.y]);
  const centre = C.branches.map((_, s) => { const m = T.filter((t) => t.branch === s); return [m.reduce((a, t) => a + t.x, 0) / m.length, m.reduce((a, t) => a + t.y, 0) / m.length] as const; });

  function short(s: string): string[] {
    if (s.length <= 14) return [s];
    const w = s.split(" ");
    if (w.length === 1) return [s.length > 15 ? `${s.slice(0, 14)}…` : s];
    let a = "", b = "";
    for (const x of w) { if ((`${a} ${x}`).trim().length <= 14 && !b) a = `${a} ${x}`.trim(); else b = `${b} ${x}`.trim(); }
    return [a, b.length > 15 ? `${b.slice(0, 14)}…` : b];
  }
  const num = (v: number | null) => (v == null ? "?" : (+v).toLocaleString(document.documentElement.lang || undefined));
  const desc = (i: number, v: number | null) => esc(T[i]!.text || S.noText).replaceAll("{0}", `<b>${num(v)}</b>`);
  const nameOf = (j: number, n: number) => `${esc(T[j]!.name)}${T[j]!.max > 1 ? ` ${n}/${T[j]!.max}` : ""}`;

  /** Every rank of a trait with the game's text at that rank; the owned one marked, the next one tagged. */
  function rankTable(i: number, own: number) {
    const t = T[i]!;
    if (t.max === 1) return `<p class="tb-desc">${desc(i, t.ranks[0]!.v)}</p>`;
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
    const drawn = new Set<string>();
    for (let i = 0; i < N; i++) {
      for (const j of new Set(T[i]!.ranks.flatMap((r) => r.req.flat().map((q) => q[0])))) {
        const k = i < j ? `${i}-${j}` : `${j}-${i}`; if (drawn.has(k)) continue; drawn.add(k);
        const on = p[i]! > 0 && p[j]! > 0;
        g += `<line class="ln${on ? " on" : ""}" style="--c:${colour(T[i]!.branch)}" x1="${pos[j]![0]}" y1="${pos[j]![1]}" x2="${pos[i]![0]}" y2="${pos[i]![1]}"/>`;
      }
    }
    const h = ICON / 2;
    for (let i = 0; i < N; i++) {
      const [x, y] = pos[i]!, t = T[i]!, own = p[i]!, w = canAdd(i, p);
      const bl = w === "blocked" && !own, av = !w;
      const state = own ? "own" : av ? "av" : bl ? "bl" : "off";
      g += `<g class="tn ${state}${sel === i ? " sel" : ""}" data-i="${i}" style="--c:${colour(t.branch)}"><title>${esc(t.name)}</title>`;
      g += `<rect class="fr" x="${x - h - 5}" y="${y - h - 5}" width="${ICON + 10}" height="${ICON + 10}" rx="9"/>`;
      const sx = (t.icon % C.sheet.cols) * C.sheet.w, sy = Math.floor(t.icon / C.sheet.cols) * C.sheet.h;
      g += `<svg x="${x - h}" y="${y - h}" width="${ICON}" height="${ICON}" viewBox="${sx} ${sy} ${C.sheet.w} ${C.sheet.h}" preserveAspectRatio="xMidYMid meet"><image href="${C.icons}" width="${C.sheet.width}" height="${C.sheet.height}"/></svg>`;
      if (bl) g += `<path class="x" d="M${x - h + 8} ${y - h + 8}L${x + h - 8} ${y + h - 8}M${x + h - 8} ${y - h + 8}L${x - h + 8} ${y + h - 8}"/>`;
      if (t.seasonal) g += `<path class="ssn" d="M${x - h - 5} ${y - h + 11}V${y - h - 1}a4 4 0 0 1 4 -4H${x - h + 11}Z"><title>${esc(S.seasonalTip)}</title></path>`;
      if (t.max > 1 || own) {
        const label = t.max > 1 ? `${own}/${t.max}` : "✓";
        g += `<rect class="pill${own ? " on" : ""}" x="${x + h - 34}" y="${y + h - 14}" width="44" height="24" rx="12"/>`;
        g += `<text class="pt${own ? " on" : ""}" x="${x + h - 12}" y="${y + h - 1}" text-anchor="middle" dominant-baseline="middle" font-size="15" font-weight="700">${label}</text>`;
      }
      short(t.name).forEach((ln, k) => { g += `<text class="lbl" x="${x}" y="${y + h + 26 + k * 15}" text-anchor="middle" font-size="14">${esc(ln)}</text>`; });
      g += "</g>";
    }
    svg.innerHTML = `<g>${g}</g>`;
    tipFor = -1; titleEl.textContent = bname(); titleEl.hidden = !bname(); renderCard(p); renderSum(p); renderPlan(); renderTraitText(p); BLD.render(); renderChrome(); save();
  }

  /** A rank's needs as the card lists them: each slot a line, "one of" when it has several. */
  function needsList(i: number, rank: number, p: number[]) {
    const req = T[i]!.ranks[rank]!.req;
    if (!req.length) return "";
    return `<div class="tb-small">${esc(S.req)}</div><ul class="tb-req">${req.map((slot) => {
      const ok = slot.some(([j, n]) => p[j]! >= n);
      const opts = slot.map(([j, n]) => `<a href="${esc(T[j]!.href)}" data-pick="${j}">${nameOf(j, n)}</a>`).join(", ");
      return `<li class="${ok ? "ok" : "no"}"><span aria-hidden="true">${ok ? "✓" : "✗"}</span> ${slot.length > 1 ? `<span class="tb-any">${esc(S.anyOf)}:</span> ` : ""}${opts}</li>`;
    }).join("")}</ul>`;
  }

  function renderCard(p: number[]) {
    const el = $<HTMLElement>("[data-card]");
    if (sel == null) { el.innerHTML = `<p class="tb-empty">${esc(S.pick)}</p>`; return; }
    const i = sel, t = T[i]!, own = p[i]!;
    let h = `<h2 style="--c:${colour(t.branch)}"><a href="${esc(t.href)}">${esc(t.name)}</a></h2>`;
    h += `<div class="tb-small">${esc(C.branches[t.branch]!.name)} · ${own}/${t.max}${t.seasonal ? ` · <span class="tb-ssn" title="${esc(S.seasonalTip)}">${esc(S.seasonal)}</span>` : ""}</div>`;
    h += rankTable(i, own);
    h += needsList(i, Math.min(own, t.max - 1), p);
    const ex = [...new Set(exOf[i]!.map(([j]) => j))];
    if (ex.length) {
      const b = blockedBy(i, p);
      h += `<div class="tb-warn">${b.length ? `${esc(S.blocked)}: ${b.map((j) => esc(T[j]!.name)).join(", ")}<br>` : ""}<span class="tb-small">${esc(S.excl)}: ${ex.map((j) => `<a href="${esc(T[j]!.href)}" data-pick="${j}">${esc(T[j]!.name)}</a>`).join(", ")}</span></div>`;
    }
    const w = canAdd(i, p);
    h += `<div class="tb-act"><button type="button" data-rem ${canRemove(i) ? "" : "disabled"} aria-label="${esc(S.remove)}">−</button><button type="button" class="plus" data-add ${w ? "disabled" : ""} aria-label="${esc(S.add)}">+</button></div>`;
    if (w && w !== "max") h += `<p class="tb-small no">${esc(w === "nopts" ? S.noPoints : w === "blocked" ? S.blocked : S.locked)}</p>`;
    h += `<p class="tb-page"><a href="${esc(t.href)}">${esc(S.openPage)} →</a></p>`;
    el.innerHTML = h;
    el.querySelector<HTMLButtonElement>("[data-add]")!.onclick = () => add(i);
    el.querySelector<HTMLButtonElement>("[data-rem]")!.onclick = () => rem(i);
    el.querySelectorAll<HTMLAnchorElement>("[data-pick]").forEach((a) => (a.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault(); sel = +a.dataset.pick!; focusNode(sel); render();
    }));
  }

  function renderSum(p: number[]) {
    const el = $<HTMLElement>("[data-sum]");
    const own = [...Array(N).keys()].filter((i) => p[i]);
    if (!own.length) { el.innerHTML = `<p class="tb-empty">${esc(S.none)}</p>`; return; }
    el.innerHTML = own.map((i) => `<button type="button" data-i="${i}" style="--c:${colour(T[i]!.branch)}">${nameOf(i, p[i]!)}</button>`).join("")
      + `<p class="tb-small tb-full">${order.length} ${esc(S.points)} · ${esc(fill(S.minLevel, { n: levelFor(order.length) }))}</p>`;
    el.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.onclick = () => { sel = +b.dataset.i!; focusNode(sel); render(); }));
  }

  function renderChrome() {
    clsBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.class === cls)));
    root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    root.dataset.tab = tab;
  }
  root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab!; renderChrome(); save(); if (tab === "traits") setVB(); }));

  /** The picked traits' game text beside the numbers (text only: the numbers never add them). */
  function renderTraitText(p: number[]) {
    const sx = (t: Trait) => `background-position:-${(t.icon % C.sheet.cols) * C.sheet.w * 2}px -${Math.floor(t.icon / C.sheet.cols) * C.sheet.h * 2}px;background-size:${C.sheet.width * 2}px ${C.sheet.height * 2}px`;
    BLD.renderTraitText([...Array(N).keys()].filter((i) => p[i]).map((i) => {
      const t = T[i]!, own = p[i]!;
      return { name: t.name, href: t.href, own, max: t.max, icon: sx(t), text: (t.text || S.noText).replaceAll("{0}", num(t.ranks[own - 1]!.v)) };
    }));
  }

  function renderPlan() {
    const c: Record<number, number> = {};
    $<HTMLElement>("[data-plan]").innerHTML = order.map((i, k) => {
      c[i] = (c[i] ?? 0) + 1;
      return `<li><b>${esc(fill(S.lvShort, { n: levelFor(k + 1) }))}</b><span>${esc(T[i]!.name)}${T[i]!.max > 1 ? ` ${c[i]}/${T[i]!.max}` : ""}</span></li>`;
    }).join("");
  }

  // pan & zoom (mouse wheel, drag, pinch)
  const FULL = [...C.bounds];
  let vb = [...FULL];
  const setVB = () => { svg.setAttribute("viewBox", vb.join(" ")); svg.classList.toggle("labels", vb[2]! < 1100); };
  const zoomAt = (f: number, cx: number, cy: number) => { const nw = Math.min(FULL[2]! * 1.4, Math.max(300, vb[2]! * f)); const k = nw / vb[2]!; vb = [cx - (cx - vb[0]!) * k, cy - (cy - vb[1]!) * k, nw, vb[3]! * k]; setVB(); };
  const toSvg = (ex: number, ey: number) => {
    const r = svg.getBoundingClientRect(); const s = Math.max(vb[2]! / r.width, vb[3]! / r.height);
    const ox = vb[0]! + (vb[2]! - r.width * s) / 2, oy = vb[1]! + (vb[3]! - r.height * s) / 2;
    return [ox + (ex - r.left) * s, oy + (ey - r.top) * s, s] as const;
  };
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = toSvg(e.clientX, e.clientY); zoomAt(e.deltaY > 0 ? 1.15 : 0.87, x, y); }, { passive: false });
  const ptr = new Map<number, [number, number]>();
  let moved = 0, pinch0: number | null = null;
  svg.addEventListener("pointerdown", (e) => {
    svg.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; svg.classList.add("drag");
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a![0] - b![0], a![1] - b![1]); }
  });
  svg.addEventListener("pointermove", (e) => {
    if (!ptr.has(e.pointerId)) return;
    const [px, py] = ptr.get(e.pointerId)!; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2 && pinch0) {
      const [a, b] = [...ptr.values()]; const d = Math.hypot(a![0] - b![0], a![1] - b![1]);
      const [x, y] = toSvg((a![0] + b![0]) / 2, (a![1] + b![1]) / 2); zoomAt(pinch0 / d, x, y); pinch0 = d; moved = 99; return;
    }
    const s = toSvg(0, 0)[2]; const dx = e.clientX - px, dy = e.clientY - py;
    moved += Math.abs(dx) + Math.abs(dy); vb[0]! -= dx * s; vb[1]! -= dy * s; setVB();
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
      tipFor = i; const own = pts()[i]!, t = T[i]!;
      tip.innerHTML = `<b style="--c:${colour(t.branch)}">${esc(t.name)}</b><span class="tb-small">${esc(C.branches[t.branch]!.name)} · ${own}/${t.max}${t.seasonal ? ` · ${esc(S.seasonal)}` : ""}</span>${rankTable(i, own)}`;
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
  $<HTMLButtonElement>("[data-zoom-in]").onclick = () => zoomAt(0.75, vb[0]! + vb[2]! / 2, vb[1]! + vb[3]! / 2);
  $<HTMLButtonElement>("[data-zoom-out]").onclick = () => zoomAt(1.33, vb[0]! + vb[2]! / 2, vb[1]! + vb[3]! / 2);
  $<HTMLButtonElement>("[data-zoom-fit]").onclick = () => { vb = [...FULL]; setVB(); };
  const focusNode = (i: number) => { const [x, y] = pos[i]!; const w = Math.min(vb[2]!, 800); vb = [x - w / 2, y - w / 2, w, w]; setVB(); };
  const focusBranch = (s: number) => { const [x, y] = centre[s]!; vb = [x - 420, y - 420, 840, 840]; setVB(); };
  root.querySelectorAll<HTMLButtonElement>("[data-branch]").forEach((b) => (b.onclick = () => focusBranch(+b.dataset.branch!)));

  // level, class, clear
  function setLevel(v: number, draw = true) { level = Math.max(1, Math.min(MAX_LEVEL, Math.trunc(v) || 1)); lv.value = String(level); if (draw) render(); }
  lv.onchange = () => setLevel(+lv.value);
  $<HTMLButtonElement>("[data-level-down]").onclick = () => setLevel(level - 1);
  $<HTMLButtonElement>("[data-level-up]").onclick = () => setLevel(level + 1);
  clsBtns.forEach((b) => (b.onclick = () => { cls = b.dataset.class!; render(); }));
  $<HTMLButtonElement>("[data-reset]").onclick = () => { order = []; sel = null; BLD.reset(); render(); };

  // the build in the query string
  const shown = () => ({ level, name: bname(), cls: cls as ClassKey, traits: order.map((i) => T[i]!.id), points: BLD.points, items: BLD.items });
  const extra = () => (tab === "traits" ? "&tab=traits" : "");
  const code = () => buildQuery(shown()) + extra();
  const link = () => `${location.origin}${location.pathname}?${buildQuery(shown())}`;
  const savedQuery = (x: Saved) => buildQuery({ level: x.lv, name: x.name, cls: (x.c ?? "") as ClassKey | "", traits: decodeTraits(x.b), points: x.p ?? {}, items: x.i ?? {} });
  function save() { try { const q = code(); if (q !== location.search.slice(1)) history.replaceState(history.state, "", `${location.pathname}?${q}${location.hash}`); } catch { /* sandboxed */ } }
  function load() {
    const q = new URLSearchParams(location.search);
    const L = parseQuery(q, MAX_LEVEL);
    if (q.get("lv")) setLevel(L.level, false);
    cls = L.cls || "knight";
    nameIn.value = L.name;
    tab = q.get("tab") === "traits" || q.get("sel") || q.get("br") ? "traits" : "equip";
    root.dataset.tab = tab;
    order = [];
    for (const i of L.traits.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))) if (!canAdd(i)) order.push(i); // a step that breaks a rule now is left out
    BLD.set(L.points, L.items); // after the traits: Dual Wielding changes which hands fit
    const s = byId.get(q.get("sel") ?? ""); if (s != null) { sel = s; focusNode(s); }
    const br = C.branches.findIndex((b) => b.id === q.get("br")); if (br >= 0) focusBranch(br);
  }
  $<HTMLButtonElement>("[data-share]").onclick = async () => {
    const u = link();
    try { await navigator.clipboard.writeText(u); toast(S.copied); } catch { toast(u); }
  };
  addEventListener("popstate", () => { load(); render(); });

  // my builds: saved by name in this browser (localStorage); sharing one is its link
  const KEY = "opengea-trait-builds-v2";
  interface Saved { name: string; lv: number; b: string; c?: string; p?: Record<string, number>; i?: Record<string, { item: string; rarity: number }>; at: number }
  const readSaved = (): Saved[] | null => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return null; } };
  const writeSaved = (v: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
  let armed = -1;
  function renderSaved() {
    const el = $<HTMLElement>("[data-saved]"); const list = readSaved();
    if (list == null) { el.innerHTML = `<li class="tb-empty">${esc(S.storageOff)}</li>`; return; }
    if (!list.length) { el.innerHTML = `<li class="tb-empty">${esc(S.noSaved)}</li>`; return; }
    el.innerHTML = list.map((x, k) => `<li><button type="button" class="nm" data-open="${k}"><b>${esc(x.name)}</b><span class="tb-small">${x.c ? `${esc(clsName(x.c))} · ` : ""}${esc(fill(S.lvShort, { n: x.lv }))} · ${dec(x.b).length} ${esc(S.points)}</span></button>`
      + `<button type="button" data-link="${k}">${esc(S.link)}</button><button type="button" class="del${armed === k ? " armed" : ""}" data-del="${k}">${esc(armed === k ? S.confirmDel : S.deleteBuild)}</button></li>`).join("");
    el.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((b) => (b.onclick = () => {
      const x = list[+b.dataset.open!]!; history.replaceState(history.state, "", `${location.pathname}?${savedQuery(x)}`); load(); sel = null; armed = -1; render();
    }));
    el.querySelectorAll<HTMLButtonElement>("[data-link]").forEach((b) => (b.onclick = async () => {
      const x = list[+b.dataset.link!]!; const u = `${location.origin}${location.pathname}?${savedQuery(x)}`;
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
    const item: Saved = { name, lv: level, b: enc(), c: cls || undefined, p: { ...BLD.points }, i: { ...BLD.items }, at: Date.now() };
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
