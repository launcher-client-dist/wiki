/**
 * An item's social card and its Open Graph description. The card shows only what the item's page shows
 * (src/components/item/ItemPage.astro): no drop rate (a tier's word only), no shop or quest behind a spoiler, no
 * fishing number. Numbers come from the data as they are.
 */
import { ui, fill } from "../../i18n/index.ts";
import { formatNumber, type Lang } from "../i18n.ts";
import { STAT_KEYS, primaryVersion, signed, statLabel, type ItemData, type Place, type StatKey, type Version } from "../items/data.ts";
import { oz } from "../items/view.ts";
import { displayName, nameWithAid } from "../names.ts";
import { MONSTER_BY_REF, STUB_BY_REF } from "./data.ts";
import { TIER_PIPS, tierRank, type TierKey } from "../entities/tiers.ts";
import type { Registry } from "../entities/registry.ts";
import { box, card, img, picture, text, type Node } from "./render.ts";
import { C, FOOT, PAD, checkGlyphs, chip, chipRows, fitted, footer, frame, kicker, ogPath, rowsOf, title } from "./common.ts";
import { textWidth, fitText } from "./text.ts";

export const ITEM_EXT = "png" as const;

export function itemOgPath(item: ItemData, lang: Lang): string {
  return ogPath("items", item.slug.en, lang, ITEM_EXT);
}

interface Cell {
  label: string;
  value: string;
  /** The best quality's number, when it differs. */
  to?: string;
  /** A word after the number ("gold", "over 5 s"). */
  unit?: string;
}

interface Pic {
  path: string;
  mode: "pixel" | "smooth";
  glow?: boolean;
}

interface Source {
  label: string;
  name: string;
  more?: string;
  badge?: { text: string; tone: "tier" | "gold" | "count"; pips?: number };
  pics: Pic[];
}

export interface ItemCard {
  lang: Lang;
  path: string;
  name: string;
  kicker: string;
  sub: string | null;
  note: string | null;
  icon: Pic;
  chips: string[];
  cells: Cell[];
  fits: string[] | null;
  fitsLabel: string;
  source: Source | null;
}

/** Bonus stats show their sign ("+2"); a weapon's or armour's own numbers don't ("31"), as on the approved card. */
const PLAIN: readonly StatKey[] = ["damage", "attackSpeed", "defense", "armor", "range"];
const num = (k: StatKey, n: number) => (PLAIN.includes(k) && n > 0 ? String(n) : signed(n));

/** Which stats lead, per kind of item (the rest follow in the game's order). */
function statOrder(item: ItemData): StatKey[] {
  const lead: StatKey[] =
    item.category === "weapon" ? (/Distance/i.test(item.subtype.key) ? ["damage", "range", "attackSpeed"] : ["damage", "attackSpeed", "defense", "magic", "skill"])
      : item.category === "shield" ? ["defense", "armor"]
        : item.category === "armour" ? ["armor", "defense"]
          : [];
  return [...lead, ...STAT_KEYS.filter((k) => !lead.includes(k))];
}

/** The version the page leads with (an item that changes when equipped: its equipped state). */
function leadVersion(item: ItemData): Version {
  return (item.states && item.versions.find((x) => x.type === item.states!.equipped)) || primaryVersion(item);
}

export function itemCard(item: ItemData, lang: Lang, registry: Registry): ItemCard {
  const t = ui(lang);
  const ti = t.item;
  const v = leadVersion(item);
  const ref = `item:${item.id}`;
  const dn = displayName(item.name, "item", lang);
  const statKeys = statOrder(item).filter((k) => v.stats[k]);
  const qualities = v.qualities && (statKeys.length || v.lifetime) ? v.qualities : null;
  const best = qualities?.[qualities.length - 1];
  const cells: Cell[] = [];
  for (const k of statKeys) {
    const lo = v.stats[k]!;
    const hi = best?.stats[k];
    cells.push({ label: statLabel(k)[lang], value: num(k, lo), ...(hi !== undefined && hi !== lo ? { to: hi < 0 ? signed(hi) : String(hi) } : {}) });
  }
  if (!statKeys.length && v.potion) cells.push({ label: v.potion.stat === "health" ? ti.healLabel : ti.manaLabel, value: `${v.potion.min}–${v.potion.max}`, unit: fill(ti.overSeconds, { n: v.potion.seconds }) });
  if (!statKeys.length && v.food) {
    cells.push({ label: ti.feedsLabel, value: `${v.food.seconds} s` });
    for (const [k, n] of Object.entries(v.food.buff) as [StatKey, number][]) cells.push({ label: statLabel(k)[lang], value: signed(n) });
  }
  cells.splice(5);
  if (v.weight !== null) {
    const hi = best && best.weight !== null && best.weight !== v.weight ? best.weight : null;
    cells.push({ label: ti.weight, value: oz(v.weight, lang), ...(hi !== null ? { to: formatNumber(Math.round(hi * 100) / 100, lang) } : {}) });
  }
  if (v.slots && cells.length < 6) cells.push({ label: ti.slots, value: String(v.slots) });
  if (!item.fishing && item.value.npcPays && cells.length < 6) cells.push({ label: ti.sellValue, value: formatNumber(item.value.npcPays, lang), unit: t.gold });

  const chips: string[] = [];
  if (item.armourClass) chips.push(item.armourClass === "heavy" ? ti.heavy : ti.light);
  if (item.twoHanded && item.subtype.key !== "TwoHandMelee") chips.push(ti.twoHanded);
  if (item.forgeable) chips.push(t.og.forgeable);
  if (v.stack > 1) chips.push(fill(t.og.stackN, { n: v.stack }));
  for (const s of item.slots) chips.push(fill(ti.tagSlot, { v: ti.slot[s as keyof typeof ti.slot] }));
  if (v.light) chips.push(ti.lightSource);
  if (item.versions.length > 1 && !item.states) chips.push(fill(ti.versionsTag, { n: item.versions.length }));

  const qualityLine = qualities && qualities.length > 1
    ? fill(t.og.qualityRange, { from: ti.quality[`q${qualities[0]!.rarity}` as keyof typeof ti.quality], to: ti.quality[`q${best!.rarity}` as keyof typeof ti.quality] })
    : null;
  const sub = [dn.aid, qualityLine].filter(Boolean).join(" · ") || null;
  const gameText = v.text[lang]?.trim() || "";
  const note = cells.length <= 3 && gameText && !item.rune ? gameText : null;

  return {
    lang,
    path: registry.url(ref, lang)!,
    name: dn.name,
    kicker: `${t.kindSingular.item} · ${item.subtype[lang]}`,
    sub,
    note,
    icon: v.icon ? { path: v.icon, mode: "pixel" } : { path: `/ui/cat-${item.category}.png`, mode: "pixel" },
    chips,
    cells: item.rune ? cells.filter((c) => c.label === ti.weight || c.label === ti.sellValue) : cells,
    fits: item.rune ? item.rune.fits.map((f) => f[lang]) : null,
    fitsLabel: ti.runeFits,
    source: itemSource(item, lang, registry),
  };
}

/** The best way to get it, as the page shows it: a drop, a shop, a recipe, a quest (its name is a spoiler), the map. */
function itemSource(item: ItemData, lang: Lang, registry: Registry): Source | null {
  const t = ui(lang);
  const ti = t.item;
  const s = item.sources;
  const name = (ref: string) => registry.link(ref, lang).name;
  if (s.drops.length) {
    const d = [...s.drops].sort((a, b) => tierRank(a.tier) - tierRank(b.tier))[0]!;
    const stub = STUB_BY_REF.get(d.monster);
    const m = MONSTER_BY_REF.get(d.monster);
    const boss = !!(m?.boss ?? stub?.boss);
    const pic = m?.render?.src ? { path: m.render.src, mode: "smooth" as const, glow: true } : stub?.icon ? { path: stub.icon, mode: "smooth" as const, glow: true } : null;
    return {
      label: boss ? `${ti.dropsTitle} · ${t.monster.kind.boss}` : ti.dropsTitle,
      name: name(d.monster),
      ...(s.drops.length > 1 ? { more: fill(t.og.more, { n: s.drops.length - 1 }) } : {}),
      badge: { text: t.tier[d.tier as TierKey], tone: "tier", pips: TIER_PIPS[d.tier as TierKey] },
      pics: pic ? [pic] : [],
    };
  }
  const shops = s.shops.filter((x) => !x.spoiler);
  if (shops.length) {
    const priced = shops.filter((x) => x.price !== null).sort((a, b) => a.price! - b.price!);
    const shop = priced[0] ?? shops[0]!;
    const stub = STUB_BY_REF.get(shop.npc);
    return {
      label: ti.shopsTitle,
      name: name(shop.npc),
      ...(shops.length > 1 ? { more: fill(t.og.more, { n: shops.length - 1 }) } : {}),
      ...(shop.price !== null ? { badge: { text: `${formatNumber(shop.price, lang)} ${t.gold}`, tone: "gold" as const } } : {}),
      pics: stub?.icon ? [{ path: stub.icon, mode: "smooth" }] : [],
    };
  }
  if (s.recipes.length) {
    const r = s.recipes[0]!;
    const parts = r.ingredients.map((ing) => (ing.item ? name(`item:${ing.item}`) : ti.wellObject));
    const pics = r.ingredients.flatMap((ing) => {
      if (!ing.item) return [];
      const icon = registry.get(`item:${ing.item}`)?.icon;
      return icon ? [{ path: icon.src, mode: "pixel" as const }] : [];
    }).slice(0, 3);
    return { label: `${ti.recipesTitle} · ${ti.method[r.method]}`, name: parts.join(" + "), pics };
  }
  if (s.quests.length) return { label: ti.whereTitle, name: ti.spoilerQuests, pics: [{ path: "/ui/src-quest.png", mode: "pixel" }] };
  if (s.map.length) {
    const p = s.map[0]!.place;
    return {
      label: ti.mapTitle,
      name: placeText(p, lang),
      ...(s.map.length > 1 ? { badge: { text: `×${formatNumber(s.map.length, lang)}`, tone: "count" as const } } : {}),
      pics: [{ path: "/ui/src-map.png", mode: "pixel" }],
    };
  }
  return null;
}

function placeText(p: Place, lang: Lang): string {
  const ti = ui(lang).item;
  return `${p.town[lang]}${p.near ? ` · ${ti.near} ${p.near[lang]}` : ""}${p.underground ? ` · ${ti.underground}` : ""}`;
}

// --- drawing -----------------------------------------------------------------------------------------------------

const SLOT = 360;
const RIGHT = 1200 - PAD * 2 - SLOT - 52;

export function itemCardPng(c: ItemCard): Promise<Buffer> {
  const files = [c.icon.path, ...(c.source?.pics.map((p) => p.path) ?? []), "/favicon.svg"];
  checkGlyphs([c.name, c.kicker, c.sub ?? "", c.note ?? "", ...c.chips, ...c.cells.flatMap((x) => [x.label, x.value, x.to ?? ""]), ...(c.fits ?? []), c.source?.name ?? "", c.source?.label ?? "", c.source?.badge?.text ?? ""]);
  return card(JSON.stringify(c), files, "png", () => drawItem(c));
}

async function drawItem(c: ItemCard): Promise<Node> {
  const icon = await picture(c.icon.path, 256, 256, "pixel");
  const chips = chipRows(c.chips.map((x) => [x]), SLOT, 2);
  const left = box({ flexDirection: "column", width: SLOT },
    box({ width: SLOT, height: SLOT, borderRadius: 14, border: `1px solid ${C.borderStrong}`, alignItems: "center", justifyContent: "center",
      backgroundImage: "radial-gradient(circle at 50% 45%, #2a3240, #15181c 70%)" },
    icon ? img(icon) : null),
    chips.length ? box({ marginTop: 22, flexWrap: "wrap", gap: 10, width: SLOT }, chips.map((x) => chip(x))) : null);

  // what fits above the footer: the game text goes first, then the second row of "fits", then the second row of stats
  const lh = (size: number) => Math.ceil(size * (c.lang === "zh" ? 1.4 : 1.2));
  const fitsAll = c.fits?.length ? c.fits.map((x) => [x] as [string]) : [];
  let note = c.note ? wrap(c.note, RIGHT, 24, 2) : [];
  let fitRows = fitsAll.length ? rowsOf(fitsAll, RIGHT, 2) : 0;
  let cellList = c.cells;
  let sub = c.sub;
  let tight = false;
  const height = () => 27 + (tight ? 82 : 104) + (sub ? lh(26) : 0) + (note.length ? 14 + note.length * lh(24) : 0)
    + (fitRows ? 22 + lh(18) + 10 + fitRows * 36 + (fitRows - 1) * 10 : 0)
    + (cellList.length ? 24 + Math.ceil(cellList.length / 3) * 106 - 12 : 0) + (c.source ? 24 + 92 : 0);
  const room = 630 - FOOT - 52 - 8;
  while (height() > room) {
    if (!tight) tight = true;
    else if (note.length) note = note.slice(0, note.length - 1);
    else if (fitRows > 1) fitRows = 1;
    else if (cellList.length > 3) cellList = cellList.slice(0, 3);
    else if (sub) sub = null;
    else break;
  }
  const cellW = Math.floor((RIGHT - 24) / 3);
  const cells = cellList.map((x) => {
    const label = fitText(x.label.toLocaleUpperCase(), "rubik-400", cellW - 36, 18, 13, 0.08);
    const small = x.to ? `– ${x.to}` : x.unit ?? "";
    const big = fitText(x.value, "rubik-600", cellW - 36 - (small ? textWidth(small, "rubik-400", 20) + 6 : 0), 38, 24);
    return box({ flexDirection: "column", width: cellW, height: 94, padding: "12px 18px", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10 },
      text({ fontSize: label.size, color: C.faint, letterSpacing: "0.08em" }, label.text),
      box({ alignItems: "flex-end", gap: 6, marginTop: 2 },
        text({ fontSize: big.size, fontWeight: 600, lineHeight: 1.1, color: C.text }, big.text),
        small ? text({ fontSize: 20, color: C.faint, paddingBottom: 3 }, small) : null));
  });
  const fits = fitRows
    ? box({ flexDirection: "column", gap: 10, marginTop: 22 },
      text({ fontSize: 18, color: C.faint, letterSpacing: "0.08em" }, c.fitsLabel.toLocaleUpperCase()),
      box({ flexWrap: "wrap", gap: 10, width: RIGHT }, fitChips(fitsAll, fitRows).map((x) => chip(x, { fontSize: 20, padding: "6px 14px" }))))
    : null;
  const right = box({ flexDirection: "column", width: RIGHT },
    kicker(c.kicker, RIGHT),
    title(c.name, RIGHT, tight ? 64 : 76, 40, tight ? { marginTop: 8, marginBottom: 6, height: 68, alignItems: "center" } : { marginTop: 14, marginBottom: 10, height: 80, alignItems: "center" }),
    sub ? fitted(sub, "rubik-400", RIGHT, 26, 18, { color: C.muted }) : null,
    note.length ? box({ flexDirection: "column", marginTop: 14 }, note.map((l, i) => text({ fontSize: 24, color: C.muted }, i === note.length - 1 && note.length < (c.note ? wrap(c.note, RIGHT, 24, 2).length : 0) ? fitText(`${l}…`, "rubik-400", RIGHT, 24, 24).text : l))) : null,
    fits,
    cells.length ? box({ flexWrap: "wrap", gap: 12, marginTop: 24, width: RIGHT }, cells) : null,
    c.source ? await drawSource(c.source) : null);
  const content = box({ position: "absolute", left: 0, top: 0, right: 0, bottom: FOOT, padding: `52px ${PAD}px 0`, gap: 52 }, left, right);
  return frame([content], await footer(c.path));
}

async function drawSource(s: Source): Promise<Node> {
  const pics = (await Promise.all(s.pics.map((p) => picture(p.path, p.mode === "pixel" ? 64 : 88, 72, p.mode, p.glow)))).filter((p) => p !== null);
  const badgeW = s.badge ? textWidth(s.badge.text, "rubik-400", 22) + (s.badge.pips ? 58 : 0) + 34 : 0;
  const picW = pics.reduce((w, p) => w + p.width + 8, 0);
  const moreW = s.more ? textWidth(s.more, "rubik-400", 20) + 10 : 0;
  const nameW = RIGHT - 36 - picW - 18 - badgeW - 18 - moreW;
  const label = fitText(s.label.toLocaleUpperCase(), "rubik-400", nameW + moreW, 18, 13, 0.08);
  const badge = s.badge
    ? box({ alignItems: "center", gap: 10, marginLeft: "auto", padding: "6px 14px", borderRadius: 999, fontSize: 22,
      ...(s.badge.tone === "gold" ? { background: "rgba(255,211,78,0.12)", border: "1px solid rgba(255,211,78,0.4)", color: C.sun }
        : { background: C.surface3, border: `1px solid ${C.borderStrong}`, color: C.text }) },
    s.badge.pips ? box({ gap: 3 }, [0, 1, 2, 3, 4].map((i) => box({ width: 7, height: 14, borderRadius: 2, background: i < s.badge!.pips! ? C.text : C.borderStrong }))) : null,
    text({}, s.badge.text))
    : null;
  return box({ alignItems: "center", gap: 18, marginTop: 24, padding: "10px 18px", minHeight: 92, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, width: RIGHT },
    pics.length ? box({ alignItems: "center", gap: 8 }, pics.map((p) => img(p))) : null,
    box({ flexDirection: "column" },
      text({ fontSize: label.size, color: C.faint, letterSpacing: "0.08em" }, label.text),
      box({ alignItems: "flex-end", gap: 10 },
        fitted(s.name, "rubik-600", nameW, 26, 18, { color: C.text }),
        s.more ? text({ fontSize: 20, color: C.faint, paddingBottom: 2 }, s.more) : null)),
    badge);
}

/** The rune's "fits" chips that fit in `rows` rows, and "+N" for the rest. */
function fitChips(all: [string][], rows: number): [string][] {
  const every = chipRows(all, RIGHT, rows);
  if (every.length === all.length) return every as [string][];
  const some = chipRows(all, RIGHT - 80, rows) as [string][];
  return [...some, [`+${all.length - some.length}`]];
}

/** A text in at most `lines` lines of `width` (Chinese breaks anywhere, else at spaces); the last line cut with "…". */
export function wrap(value: string, width: number, size: number, lines: number): string[] {
  const cjk = /[⺀-鿿]/.test(value);
  const words = cjk ? [...value] : value.split(/\s+/);
  const sep = cjk ? "" : " ";
  const out: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line}${sep}${words[i]}` : words[i]!;
    if (textWidth(next, "rubik-400", size) <= width) {
      line = next;
      continue;
    }
    if (out.length + 1 === lines) {
      out.push(fitText(`${next}${sep}${words.slice(i + 1).join(sep)}`, "rubik-400", width, size, size).text);
      return out;
    }
    if (line) out.push(line);
    line = words[i]!;
  }
  if (line) out.push(line);
  return out;
}

// --- Open Graph text ---------------------------------------------------------------------------------------------

const cap = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase());

/** og:description: what it is, its main numbers, where it comes from (one line, from the card's own data). */
export function itemOgDescription(item: ItemData, lang: Lang, registry: Registry): string {
  const t = ui(lang);
  const p = t.punct;
  const c = itemCard(item, lang, registry);
  const sentences: string[] = [];
  // "Large weapon" beside the type that already says it (TwoHandMelee: "Large Weapons") is left out
  const large = item.twoHanded && item.subtype.key !== "TwoHandMelee";
  sentences.push([item.subtype[lang], ...(large ? [t.item.twoHanded.toLocaleLowerCase(lang)] : [])].join(p.comma));
  const range = (x: Cell) => (x.to && x.label !== t.item.weight ? (x.to.startsWith("−") || x.value.startsWith("−") ? ` – ${x.to}` : `–${x.to}`) : "");
  const stats = c.cells.filter((x) => x.label !== t.item.sellValue).slice(0, 3).map((x) => `${x.label} ${x.value}${range(x)}${x.unit ? ` ${x.unit}` : ""}`);
  if (stats.length) sentences.push(stats.join(p.comma));
  const s = item.sources;
  const shops = s.shops.filter((x) => !x.spoiler);
  if (s.drops.length) {
    const d = [...s.drops].sort((a, b) => tierRank(a.tier) - tierRank(b.tier))[0]!;
    const tier = lang === "zh" ? t.tier[d.tier as TierKey] : t.tier[d.tier as TierKey].toLocaleLowerCase(lang);
    sentences.push(fill(s.drops.length > 1 ? t.og.descDropN : t.og.descDrop, { name: registry.link(d.monster, lang).name, tier, n: s.drops.length - 1 }));
  } else if (shops.length) {
    const priced = shops.filter((x) => x.price !== null).sort((a, b) => a.price! - b.price!);
    const shop = priced[0] ?? shops[0]!;
    const n = registry.link(shop.npc, lang).name;
    sentences.push(shop.price !== null ? fill(t.og.descShop, { name: n, price: formatNumber(shop.price, lang) }) : fill(t.og.descShopNoPrice, { name: n }));
  } else if (s.recipes.length) sentences.push(t.item.meta.recipe);
  else if (s.quests.length) sentences.push(t.item.meta.quest);
  else if (s.map.length) sentences.push(t.item.meta.map);
  const sep = lang === "zh" ? "" : " ";
  return sentences.map((x) => `${cap(x)}${p.stop}`).join(sep);
}

export function itemOgAlt(item: ItemData, lang: Lang): string {
  const dn = displayName(item.name, "item", lang);
  return fill(ui(lang).og.altItem, { name: nameWithAid(dn), type: item.subtype[lang] });
}
