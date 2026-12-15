/**
 * A place's social card and its Open Graph description: the place's picture, its region, the level band, NPCs,
 * services and the monsters that spawn there. Only what the place's page shows (src/components/place/PlacePage.astro):
 * NPCs behind a quest are not counted, bosses and their hours stay on the page.
 */
import { ui, fill } from "../../i18n/index.ts";
import { formatNumber, type Lang } from "../i18n.ts";
import { displayName } from "../names.ts";
import { MONSTER_BY_REF } from "./data.ts";
import { gathered, type PlaceData } from "../places/data.ts";
import type { Registry } from "../entities/registry.ts";
import { box, card, img, picture, text, type Node } from "./render.ts";
import { C, FOOT, PAD, checkGlyphs, chip, chipRows, fitted, footer, frame, kicker, ogPath, title } from "./common.ts";

export const PLACE_EXT = "jpg" as const;

export function placeOgPath(p: PlaceData, lang: Lang, registry: Registry): string {
  return ogPath("places", registry.require(p.ref).slug.en, lang, PLACE_EXT);
}

interface Mon {
  name: string;
  level: string | null;
  pic: string | null;
}

export interface PlaceCard {
  lang: Lang;
  path: string;
  name: string;
  kicker: string;
  render: string | null;
  level: [string, string] | null;
  chips: string[];
  monstersLabel: string;
  monsters: Mon[];
  more: string | null;
}

/** Monster tiles on the card; past this, the last tile says how many more. */
const TILES = 7;

export function placeCard(p: PlaceData, all: readonly PlaceData[], lang: Lang, registry: Registry): PlaceCard {
  const t = ui(lang);
  const tp = t.place;
  const dn = displayName(registry.require(p.ref).name, "place", lang);
  const town = p.kind === "town";
  const region = p.town ? registry.get(p.town) : null;
  const regionName = region ? displayName(region.name, "place", lang).name : null;
  const { npcs, services } = gathered(p, all);
  const openNpcs = npcs.filter((n) => !n.spoiler);
  const chips: string[] = [];
  if (openNpcs.length) chips.push(openNpcs.length === 1 ? tp.npc1 : fill(tp.npcsN, { n: formatNumber(openNpcs.length, lang) }));
  for (const s of services) chips.push(t.map.place[s.kind]);
  if (p.underground) chips.push(tp.underground);
  // the level chip: its words and its numbers apart (the numbers in the sun colour)
  const level: [string, string] | null = p.level ? [tp.levelTag.split("{min}")[0]!.trim(), `${p.level.min} – ${p.level.max}`] : null;
  const shown = [...p.monsters].filter((m) => registry.get(m.ref)).sort((a, b) => b.count - a.count);
  const fit = shown.length > TILES ? TILES - 1 : TILES;
  const monsters = shown.slice(0, fit).map((m) => {
    const data = MONSTER_BY_REF.get(m.ref);
    return { name: registry.link(m.ref, lang).name, level: data?.level ? fill(t.og.lv, data.level) : null, pic: data?.render?.src ?? registry.get(m.ref)?.icon?.src ?? null };
  });
  return {
    lang,
    path: registry.url(p.ref, lang)!,
    name: dn.name,
    kicker: town ? tp.kickerTown : regionName ? `${tp.kickerPlace} · ${fill(t.og.near, { town: regionName })}` : tp.kickerPlace,
    render: p.render?.src ?? null,
    level,
    chips,
    monstersLabel: t.og.monstersHere,
    monsters,
    more: shown.length > fit ? fill(t.og.more, { n: shown.length - fit }) : null,
  };
}

// --- drawing -----------------------------------------------------------------------------------------------------

export function placeCardPng(c: PlaceCard): Promise<Buffer> {
  const files = [...(c.render ? [c.render] : []), ...c.monsters.flatMap((m) => (m.pic ? [m.pic] : [])), "/favicon.svg"];
  checkGlyphs([c.name, c.kicker, ...c.chips, ...(c.level ?? []), c.monstersLabel, ...c.monsters.flatMap((m) => [m.name, m.level ?? ""]), c.more ?? ""]);
  return card(JSON.stringify(c), files, PLACE_EXT === "jpg" ? "jpeg" : "png", () => drawPlace(c));
}

const TEXT_W = 760;

async function drawPlace(c: PlaceCard): Promise<Node> {
  const hero = c.render ? await picture(c.render, 1200, 630 - FOOT, "cover") : null;
  const layers: Node[] = [];
  if (hero) {
    layers.push(box({ position: "absolute", left: 0, top: 0, width: 1200, height: 630 - FOOT }, img(hero)));
    layers.push(box({ position: "absolute", left: 0, top: 0, width: 1200, height: 630 - FOOT,
      backgroundImage: "linear-gradient(90deg, rgba(14,16,19,0.95) 0%, rgba(14,16,19,0.85) 42%, rgba(14,16,19,0.2) 75%, rgba(14,16,19,0) 100%)" }));
    layers.push(box({ position: "absolute", left: 0, top: 0, width: 1200, height: 630 - FOOT,
      backgroundImage: "linear-gradient(0deg, rgba(14,16,19,1) 0%, rgba(14,16,19,0) 35%)" }));
  } else {
    layers.push(box({ position: "absolute", left: 0, top: 0, width: 1200, height: 630 - FOOT,
      backgroundImage: "radial-gradient(ellipse at 75% 40%, #1f2a1c 0%, #0e1013 65%)" }));
  }
  const chips: (string | [string, Record<string, string>])[][] = [];
  if (c.level) chips.push([c.level[0], [c.level[1], { color: C.sun }]]);
  chips.push(...c.chips.map((x) => [x]));
  const rows = chipRows(chips, TEXT_W, c.monsters.length ? 2 : 3, 12);
  layers.push(box({ position: "absolute", left: PAD, top: 50, width: TEXT_W, flexDirection: "column" },
    kicker(c.kicker, TEXT_W),
    title(c.name, TEXT_W, 80, 44, { marginTop: 14, marginBottom: 12, height: 86, alignItems: "center", textShadow: "0 4px 0 rgba(0,0,0,0.53)" }),
    rows.length ? box({ flexWrap: "wrap", gap: 12, marginTop: 10, width: TEXT_W }, rows.map((x) => chip(x, { background: "rgba(27,31,36,0.92)" }))) : null));
  if (c.monsters.length) {
    const n = c.monsters.length + (c.more ? 1 : 0);
    const tileW = Math.floor((1200 - 80 - 12 * (n - 1)) / Math.max(n, 5));
    const tiles = await Promise.all(c.monsters.map(async (m) => {
      const pic = m.pic ? await picture(m.pic, tileW - 24, 76, "smooth", true) : null;
      return box({ flexDirection: "column", alignItems: "center", width: tileW, padding: "8px 6px", background: "rgba(21,24,28,0.9)", border: `1px solid ${C.borderStrong}`, borderRadius: 10 },
        box({ height: 76, alignItems: "center", justifyContent: "center" }, pic ? img(pic) : null),
        fitted(m.name, "rubik-600", tileW - 14, 16, 12, { color: C.text, marginTop: 4 }),
        m.level ? fitted(m.level, "rubik-400", tileW - 14, 15, 12, { color: C.faint }) : null);
    }));
    if (c.more) {
      tiles.push(box({ flexDirection: "column", alignItems: "center", justifyContent: "center", width: tileW, background: "rgba(21,24,28,0.9)", border: `1px dashed ${C.borderStrong}`, borderRadius: 10 },
        fitted(c.more, "rubik-600", tileW - 14, 22, 13, { color: C.muted })));
    }
    layers.push(text({ position: "absolute", left: PAD, bottom: FOOT + 160, fontSize: 18, color: C.faint, letterSpacing: "0.1em" }, c.monstersLabel.toLocaleUpperCase()));
    layers.push(box({ position: "absolute", left: 40, right: 40, bottom: FOOT + 20, gap: 12 }, tiles));
  }
  return frame(layers, await footer(c.path));
}

// --- Open Graph text ---------------------------------------------------------------------------------------------

/** og:description: where it is, the level band, NPCs and services, the monsters. */
export function placeOgDescription(p: PlaceData, all: readonly PlaceData[], lang: Lang, registry: Registry): string {
  const t = ui(lang);
  const pu = t.punct;
  const c = placeCard(p, all, lang, registry);
  const sentences: string[] = [c.kicker.replace(" · ", lang === "zh" ? "，" : " ")];
  const facts = [...(p.level ? [fill(t.place.levelTag, p.level)] : []), ...c.chips];
  if (facts.length) sentences.push(facts.join(pu.comma));
  if (p.monsters.length) {
    const names = [...p.monsters].filter((m) => registry.get(m.ref)).sort((a, b) => b.count - a.count).map((m) => registry.link(m.ref, lang).name);
    const list = names.slice(0, 4).join(pu.comma) + (names.length > 4 ? `${lang === "zh" ? pu.comma : " "}${fill(t.og.descMore, { n: names.length - 4 })}` : "");
    sentences.push(fill(t.og.descMonsters, { list }));
  }
  const sep = lang === "zh" ? "" : " ";
  return sentences.map((x) => `${x}${pu.stop}`).join(sep);
}

export function placeOgAlt(p: PlaceData, lang: Lang, registry: Registry): string {
  return fill(ui(lang).og.altPlace, { name: displayName(registry.require(p.ref).name, "place", lang).name });
}
