/**
 * The build builder's left half: the equipment figure (one slot each, a search list of that slot's items, a rarity), the
 * stat points and the stats panel with where every number comes from. The tree and the link live in ../traits/app.ts,
 * which calls this one: it holds the points and the worn items, the numbers are ./stats.ts, the link is ./link.ts.
 * Picked traits are listed as the game's text next to the numbers, never added to them.
 */
import { POINTED, SLOTS, type ClassKey, type Pointed, type Slot, type Worn } from "./link.ts";
import { BUILD, ROWS, computeStats, handBlockedBy, handLimit, handSize, handsFit, otherHandItem, itemVector, pointsAt, settleHands, statCap, wear, ITEM_ROWS, type RowSum, type SlimItem } from "./stats.ts";

export interface PanelConfig {
  items: SlimItem[];
  /** Slot names, rarity names, stat names and the page's words. */
  slots: Record<Slot, string>;
  quality: string[];
  stats: Record<string, string>;
  icons: Record<string, [number, number]>;
  s: Record<string, string>;
  lang: string;
}
export interface Host {
  cls(): ClassKey;
  level(): number;
  /** The Dual Wielding trait is held (a regular size-6 weapon counts 5 of the hands' 10). */
  dual(): boolean;
  toast(s: string): void;
  changed(): void;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fill = (tpl: string, v: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
const baseSlot = (s: Slot) => (s === "hand1" || s === "hand2" ? "hands" : s);
const STAT_ICON: Record<string, string> = { capacity: "stat-weight" };

export function startBuild(root: HTMLElement, host: Host, C: PanelConfig) {
  const S = C.s;
  const $ = <E extends Element>(sel: string) => root.querySelector<E>(sel)!;
  const byKey = new Map<string, SlimItem>();
  for (const it of C.items) { byKey.set(String(it.k), it); byKey.set(it.id, it); }
  const find = (k: string) => byKey.get(k);
  const num = (n: number) => n.toLocaleString(C.lang);
  const sgn = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : "0");
  const icon = (name: string, scale = 3) => { const [w, h] = C.icons[name] ?? [9, 9]; return `<img class="bb-gi" src="/ui/${name}.png" width="${w * scale}" height="${h * scale}" alt="">`; };
  const statName = (k: string) => (k === "capacity" ? S.capacity! : C.stats[k]!);

  let points: Partial<Record<Pointed, number>> = {};
  let worn: Partial<Record<Slot, Worn>> = {};
  let open: Row | null = null;
  const handItems = C.items.filter((i) => i.slots.includes("hands"));
  /** The smallest a hand item counts today (0 while any size-0 hand item is on offer), and the biggest size on offer. */
  const smallest = () => Math.min(...handItems.map((i) => handSize(i, host.dual())));
  const biggest = () => Math.max(...handItems.map((i) => handSize(i, host.dual())));
  type Row = string;

  const spent = () => POINTED.reduce((a, k) => a + (points[k] ?? 0), 0);
  const left = () => pointsAt(host.level()) - spent();
  const cap = () => statCap(host.level());

  function itemImg(it: SlimItem, scale: number) {
    return `<img class="bb-ii" src="${esc(it.icon)}" width="${it.z[0] * scale}" height="${it.z[1] * scale}" alt="" loading="lazy">`;
  }

  // ---- equipment figure
  function renderEquip() {
    const cls = host.cls();
    for (const slot of SLOTS) {
      const b = $<HTMLButtonElement>(`[data-slot="${slot}"]`);
      const w = worn[slot], it = w && find(w.item);
      const nm = C.slots[slot];
      const blk = handBlockedBy(worn, slot, find, host.dual(), smallest());
      b.disabled = !!blk;
      b.classList.toggle("blocked", !!blk);
      b.style.setProperty("--q", it ? `var(--quality-${w!.rarity})` : "var(--border)");
      b.classList.toggle("on", !!it);
      b.dataset.q = it ? String(w!.rarity) : "";
      if (blk) {
        const line = fill(S.bothHands!, { item: blk.n });
        b.style.setProperty("--q", "var(--border)"); b.classList.remove("on"); b.dataset.q = "";
        b.setAttribute("aria-label", `${nm}: ${line}`);
        b.innerHTML = `<span class="bb-cap" aria-hidden="true">${esc(nm)}</span>${icon(`slot-${baseSlot(slot)}`, 3)}<span class="bb-blk">${esc(line)}</span>`;
        b.title = line;
        continue;
      }
      const lim = it ? undefined : handLimit(worn, slot, find, host.dual());
      const limLine = lim !== undefined && lim < biggest() ? fill(S.upToSize!, { n: lim }) : "";
      b.setAttribute("aria-label", it ? `${nm}: ${it.n}, ${C.quality[w!.rarity]}` : `${nm}: ${S.emptySlot}${limLine ? `, ${limLine}` : ""}`);
      b.innerHTML = `<span class="bb-cap" aria-hidden="true">${esc(nm)}</span>` + (it
        ? `${itemImg(it, 2)}<span class="bb-q" aria-hidden="true">${icon(`quality-${w!.rarity}`, 2)}</span>`
        : icon(`slot-${baseSlot(slot)}`, 3) + (limLine ? `<span class="bb-blk">${esc(limLine)}</span>` : ""));
      b.title = it ? `${it.n} · ${C.quality[w!.rarity]}` : nm;
    }
    void cls;
  }

  // ---- stat points and the stats panel
  function rowHtml(r: RowSum) {
    const pointed = (POINTED as readonly string[]).includes(r.key);
    const n = pointed ? points[r.key as Pointed] ?? 0 : 0;
    const lines = r.parts.filter((p) => !(r.key === "skill" && p.kind === "base")).map((p) =>
      `<li><span>${p.kind === "base" ? esc(S.partBase) : p.kind === "points" ? esc(fill(S.partPoints!, { n: p.label })) : `${esc(p.label)} <i>${esc(C.slots[p.slot!])}</i>`}</span><b>${sgn(p.value)}</b></li>`).join("");
    const note = "";
    const ctl = pointed
      ? `<span class="bb-ctl"><button type="button" data-minus="${r.key}" aria-label="− ${esc(statName(r.key))}" ${n ? "" : "disabled"}>−</button><output class="${n > cap() ? "over" : ""}">${n}</output><button type="button" data-plus="${r.key}" aria-label="+ ${esc(statName(r.key))}" ${left() > 0 && n < cap() ? "" : "disabled"}${n >= cap() ? ` title="${esc(fill(S.statCap!, { n: cap() }))}"` : ""}>+</button></span>`
      : `<span class="bb-ctl none"></span>`;
    return `<li class="bb-row${open === r.key ? " open" : ""}" data-row="${r.key}"><div class="bb-main" tabindex="0" role="button" aria-expanded="${open === r.key}">${icon(STAT_ICON[r.key] ?? `stat-${r.key}`, 3)}<span class="bb-nm">${esc(statName(r.key))}${r.key === "skill" ? ` <i class="bb-flag" title="${esc(S.abilityNote)}">*</i>` : ""}</span><b class="bb-val">${num(r.total)}</b></div>${ctl}<div class="bb-parts"><ul>${lines || `<li><span>${esc(S.partBase)}</span><b>0</b></li>`}</ul><div class="bb-sum"><span>${esc(S.totalLabel)}</span><b>${num(r.total)}</b></div>${note}</div></li>`;
  }

  function renderStats() {
    const rows = computeStats(host.cls(), points, worn, find);
    const l = left();
    $<HTMLElement>("[data-sprule]").textContent = fill(S.statPointsRule!, { n: BUILD.pointsPerLevel });
    $<HTMLElement>("[data-spleft]").innerHTML = `<b class="${l < 0 ? "over" : ""}">${esc(fill(S.statPointsLeft!, { n: l }))}</b> <span class="tb-small">/ ${num(pointsAt(host.level()))}</span>`;
    $<HTMLElement>("[data-stats]").innerHTML = rows.map(rowHtml).join("");
    root.querySelectorAll<HTMLElement>("[data-stats] .bb-row").forEach((el) => {
      const key = el.dataset.row!;
      el.querySelector<HTMLElement>(".bb-main")!.onclick = () => { open = open === key ? null : key; renderStats(); };
      el.querySelector<HTMLElement>(".bb-main")!.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open = open === key ? null : key; renderStats(); } };
      el.querySelector<HTMLButtonElement>("[data-plus]")?.addEventListener("click", () => change(key as Pointed, 1));
      el.querySelector<HTMLButtonElement>("[data-minus]")?.addEventListener("click", () => change(key as Pointed, -1));
    });
  }
  function change(k: Pointed, d: number) {
    if (d > 0 && left() <= 0) { host.toast(S.noPoints!); return; }
    if (d > 0 && (points[k] ?? 0) >= cap()) { host.toast(fill(S.statCap!, { n: cap() })); return; }
    points = { ...points, [k]: Math.max(0, (points[k] ?? 0) + d) };
    if (!points[k]) delete points[k];
    renderStats(); host.changed();
  }

  // ---- the item dialog
  const dlg = $<HTMLDialogElement>("[data-dlg]");
  let slotOpen: Slot | null = null;
  let pending: SlimItem | null = null;

  function summary(it: SlimItem, rarity = 0) {
    const v = itemVector(it, rarity, host.cls());
    return ITEM_ROWS.map((k, i) => ({ k, v: v[i] ?? 0 })).filter((x) => x.v).slice(0, 4)
      .map((x) => `<span class="bb-chip">${icon(`stat-${x.k}`, 2)}${sgn(x.v)}</span>`).join("");
  }

  function rarityBar(it: SlimItem, current: number | null) {
    return `<div class="bb-rar" role="group" aria-label="${esc(S.rarityTitle)}">${it.r.map((r) =>
      `<button type="button" data-rar="${r}" class="${current === r ? "cur" : ""}" style="--q: var(--quality-${r})">${icon(`quality-${r}`, 3)}<span>${esc(C.quality[r])}</span><span class="bb-chips">${summary(it, r)}</span></button>`).join("")}</div>`;
  }

  /** A small line under an item that would not fit beside the other hand's item: what picking it takes off. */
  function takesOff(slot: Slot, it: SlimItem) {
    const o = otherHandItem(worn, slot, find);
    return o && !handsFit(it, o, host.dual()) ? `<small class="bb-off">${esc(fill(S.takesOff!, { item: o.n }))}</small>` : "";
  }

  function renderDlg(filter = "") {
    const slot = slotOpen!;
    const w = worn[slot];
    const cur = w && find(w.item);
    const sub = pending ?? cur ?? null;
    const q = filter.trim().toLowerCase();
    const list = C.items.filter((it) => it.slots.includes(baseSlot(slot)) && (!q || it.n.toLowerCase().includes(q) || (it.a ?? "").toLowerCase().includes(q) || it.id.includes(q)));
    $<HTMLElement>("[data-dlg-title]").textContent = fill(S.pickSlot!, { slot: C.slots[slot] });
    $<HTMLElement>("[data-dlg-pick]").innerHTML = sub
      ? `<div class="bb-sel">${itemImg(sub, 2)}<b>${esc(sub.n)}</b>${sub.a ? ` <i class="bb-aid">${esc(sub.a)}</i>` : ""}</div>${rarityBar(sub, !pending && w ? w.rarity : null)}${cur && !pending ? `<button type="button" class="tbbtn" data-clear>${esc(S.clearSlot)}</button>` : ""}`
      : "";
    $<HTMLElement>("[data-dlg-list]").innerHTML = list.length
      ? list.map((it) => `<li><button type="button" data-item="${it.k}" class="${sub === it ? "cur" : ""}"><span class="bb-ib">${itemImg(it, 2)}</span><span class="bb-in">${esc(it.n)}${it.a ? ` <i>${esc(it.a)}</i>` : ""}${takesOff(slot, it)}</span><span class="bb-chips">${summary(it)}</span></button></li>`).join("")
      : `<li class="tb-empty">${esc(S.noMatch)}</li>`;
    dlg.querySelectorAll<HTMLButtonElement>("[data-item]").forEach((b) => (b.onclick = () => {
      const it = find(b.dataset.item!)!;
      if (it.r.length === 1) { apply(slot, it, it.r[0]!); return; }
      pending = it; renderDlg(search.value); dlg.querySelector<HTMLElement>("[data-dlg-pick]")?.scrollIntoView({ block: "nearest" });
    }));
    dlg.querySelectorAll<HTMLButtonElement>("[data-rar]").forEach((b) => (b.onclick = () => apply(slot, sub!, +b.dataset.rar!)));
    dlg.querySelector<HTMLButtonElement>("[data-clear]")?.addEventListener("click", () => { delete worn[slot]; close(); });
  }
  const search = $<HTMLInputElement>("[data-dlg-search]");
  search.oninput = () => renderDlg(search.value);
  function apply(slot: Slot, it: SlimItem, rarity: number) { worn = wear(worn, slot, it, rarity, find, host.dual()); close(); }
  function close() { pending = null; slotOpen = null; if (dlg.open) dlg.close(); renderEquip(); renderStats(); host.changed(); }
  $<HTMLButtonElement>("[data-dlg-close]").onclick = () => { pending = null; slotOpen = null; dlg.close(); };
  dlg.addEventListener("click", (e) => { if (e.target === dlg) { pending = null; slotOpen = null; dlg.close(); } });
  function openSlot(s: Slot) {
    slotOpen = s; pending = null; search.value = ""; renderDlg();
    if (!dlg.open) dlg.showModal();
    if (matchMedia("(hover: hover)").matches) search.focus();
  }
  for (const s of SLOTS) $<HTMLButtonElement>(`[data-slot="${s}"]`).onclick = () => openSlot(s);

  /** The picked traits as the game's text beside the numbers (text only: nothing is added). */
  function renderTraitText(list: { name: string; href: string; text: string; icon: string; own: number; max: number }[]) {
    const el = $<HTMLElement>("[data-trait-text]");
    el.innerHTML = list.length
      ? list.map((t) => `<li><span class="tbico" style="${t.icon}" aria-hidden="true"></span><div><a href="${esc(t.href)}"><b>${esc(t.name)}</b></a> <span class="tb-small">${t.max > 1 ? `${esc(fill(S.rankShort!, { n: t.own }))} · ` : ""}</span><p>${esc(t.text)}</p></div></li>`).join("")
      : `<li class="tb-empty">${esc(S.noTraits)}</li>`;
  }

  function render() { worn = settleHands(worn, find, host.dual()); renderEquip(); renderStats(); }
  void ROWS;
  return {
    get points() { return points; },
    get items() { return worn; },
    set(p: Partial<Record<Pointed, number>>, i: Partial<Record<Slot, Worn>>) {
      points = { ...p };
      worn = {};
      for (const [s, w] of Object.entries(i) as [Slot, Worn][]) {
        const it = find(w.item);
        if (it && it.slots.includes(baseSlot(s))) worn[s] = { item: String(it.k), rarity: it.r.includes(w.rarity) ? w.rarity : it.r[0]! };
      }
      worn = settleHands(worn, find, host.dual());
    },
    reset() { points = {}; worn = {}; },
    render, renderTraitText,
  };
}
