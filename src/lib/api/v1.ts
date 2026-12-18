/**
 * The static JSON API (/api/v1/...): built with the site from the same data, registry and filters the pages use, so it
 * holds only what the public pages show. Whatever a page puts behind a spoiler (shops and buyers after a quest, the
 * quests a monster or an item takes part in, a quest-only NPC's body, an NPC's quest lines and later shifts, quest
 * items on a place) stays out, as does every odds number ("1 in N", forging and quality chances, a boss's spot picks):
 * drops carry their tier only. Documented in API.md beside this file; v1 only grows (fields are added, never renamed or removed).
 *
 *   /api/v1/index.json                    the build, the languages, the kinds and their counts
 *   /api/v1/<lang>/search.json            one row per page (and per list page), for search
 *   /api/v1/<lang>/<kind>/<slug>.json     one entity: what its page shows
 */
import { execSync } from "node:child_process";
import { ui, fill } from "../../i18n/index.ts";
import { LANGS, type Lang, type Localized } from "../i18n.ts";
import { absoluteUrl, builderPath, NAV_KINDS, sectionPath } from "../routes.ts";
import { ITEMS, siteData, STUB_BY_REF } from "../site-registry.ts";
import { appearsIn } from "../entities/appears.ts";
import type { InverseType } from "../entities/reverse.ts";
import type { EntityKind } from "../entities/types.ts";
import { allNames, displayName, nameWithAid } from "../names.ts";
import { CLASS_KEYS, primaryVersion, type ItemData, type Place, type Recipe, type Stats, type Version } from "../items/data.ts";
import { metaDescription } from "../items/view.ts";
import { MONSTER_STAT_KEYS, expPerHealth, monsterRef, type MonsterData, type MonsterSpell, type MonsterVersion } from "../monsters/data.ts";
import { monsterMeta } from "../monsters/view.ts";
import { familyName } from "../monsters/families.ts";
import { spellWords } from "../monsters/spells.ts";
import { huntsInPlace, huntsWithMonster, BANDS, WINDOW, type HuntData } from "../hunts/data.ts";
import { gathered, type PlaceData, type PlaceEntrance } from "../places/data.ts";
import { openShifts, type NpcData, type NpcLine, type NpcShift } from "../npcs/data.ts";
import type { QuestLine } from "../quests/data.ts";
import { gameText, type GameText, type SpellData } from "../spells/data.ts";
import { allRanksText, BRANCHES, excludes, leadsTo, rankText, TRAIT, traitRef, traitsNaming } from "../traits/data.ts";
import type { HouseData } from "../houses/data.ts";
import { MAP_SLUG } from "../map/links.ts";
import { HOUSES_SLUG } from "../houses/data.ts";
import { RECIPES_SLUG } from "../recipes/data.ts";

/** The schema's version: bumped only by a breaking change, which v1 never makes (it only grows). */
export const SCHEMA_VERSION = 1;

/** The kinds of the per-entity files, in the order index.json lists them. A house is a place on the site (its page is
 *  under the places) but its own kind here, with its own fields. */
export const API_KINDS = ["monster", "item", "npc", "place", "house", "quest", "spell", "hunt", "guide", "trait"] as const;
export type ApiKind = (typeof API_KINDS)[number];

/** A link to another entity. `slug` and `url` are null when it has no page (its name only, as the pages show it). */
export interface ApiLink {
  kind: ApiKind | EntityKind;
  slug: string | null;
  name: string;
  url: string | null;
}

type Data = Awaited<ReturnType<typeof siteData>>;
type Json = Record<string, unknown>;

let ctx: Promise<{ d: Data; houseRefs: Set<string> }> | undefined;
async function context() {
  ctx ??= siteData().then((d) => ({ d, houseRefs: new Set(d.houses.map((h) => h.ref)) }));
  return ctx;
}

/** The build's identity for index.json: the commit (GitHub Actions' GITHUB_SHA, else git) and the time. */
function commitSha(): string | null {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || null;
  } catch {
    return null;
  }
}
const BUILT = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const abs = (path: string | null | undefined) => (path ? absoluteUrl(path) : null);
/** Drop undefined, null, false, empty arrays and empty objects: a field is there only when the page shows it. */
function compact<T extends Json>(o: T): T {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v === undefined || v === null || v === false || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).length === 0)) delete o[k];
  }
  return o;
}
const nonZero = (s: Stats | Record<string, number>) => Object.fromEntries(Object.entries(s).filter(([, n]) => n));
const one = (s: string) => s.replace(/\s+/g, " ").trim();
const short = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 1).replace(/[ ,.;:]+\S*$/, "")}…` : s);

/** Spelling variants for search: accents stripped, apostrophes and dashes dropped. */
function variants(name: string): string[] {
  const plain = name.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC");
  const loose = (s: string) => s.replace(/['’`]/g, "").replace(/[-‐–]/g, " ").replace(/\s+/g, " ").trim();
  return [name, plain, loose(name), loose(plain)];
}

/** Every other name a reader might type: each language's name and the page's reading aid, with their variants; the
 *  title itself left out, each once (ignoring case). */
function aliases(names: string[], title: string): string[] {
  const seen = new Set([title.toLowerCase()]);
  const out: string[] = [];
  for (const n of names.flatMap(variants)) {
    const k = n.toLowerCase();
    if (!n || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}

export async function apiKindOf(ref: string): Promise<ApiKind | EntityKind> {
  const { houseRefs } = await context();
  if (houseRefs.has(ref)) return "house";
  return ref.slice(0, ref.indexOf(":")) as EntityKind;
}

/** The link to an entity in `lang` (null for a ref the registry doesn't know: the pages drop those too). A part of
 *  another page (a quest step) links to that page, at its anchor. */
async function link(ref: string | undefined, lang: Lang): Promise<ApiLink | null> {
  if (!ref) return null;
  const { d } = await context();
  const e = d.registry.get(ref);
  if (!e) return null;
  const info = d.registry.link(ref, lang);
  const pageRef = e.at ? e.at.ref : ref;
  const has = info.href !== null;
  return { kind: await apiKindOf(pageRef), slug: has ? d.registry.require(pageRef).slug[lang] : null, name: info.name, url: abs(info.href) };
}
async function links(refs: readonly (string | undefined)[], lang: Lang): Promise<ApiLink[]> {
  return (await Promise.all(refs.map((r) => link(r, lang)))).filter((x): x is ApiLink => !!x);
}

/** A spot as the pages' place line shows it: the town, the map place near it, underground, and the map link. `place`
 *  only when it is another page than the town's (the files stay small). */
async function where(p: Place, lang: Lang, map?: string | null) {
  return compact({ town: p.town[lang], townPage: await link(p.townRef, lang), near: p.near?.[lang] ?? null, place: p.ref !== p.townRef ? await link(p.ref, lang) : null, underground: p.underground, map: map ?? null });
}

const text = (t: GameText | undefined, lang: Lang) => (t ? gameText(t, lang).text : null);

/** The guides that link here (the pages' "Guias" area). */
async function guidesFor(ref: string, lang: Lang): Promise<ApiLink[]> {
  const { d } = await context();
  const refs = appearsIn(d.registry, ref).find((s) => s.kind === "guide")?.refs ?? [];
  return (await links(refs, lang)).filter((l) => l.url);
}

/** Every page of every kind: the same lists the pages' getStaticPaths walk. */
async function pageRefs(): Promise<{ kind: ApiKind; ref: string; group?: boolean }[]> {
  const { d } = await context();
  return [
    ...d.monsters.map((m) => ({ kind: "monster" as const, ref: monsterRef(m.id) })),
    ...d.items.map((i) => ({ kind: "item" as const, ref: `item:${i.id}` })),
    ...ITEMS.groups.map((g) => ({ kind: "item" as const, ref: `item:${g.id}`, group: true })),
    ...d.npcs.map((n) => ({ kind: "npc" as const, ref: n.ref })),
    ...d.places.map((p) => ({ kind: "place" as const, ref: p.ref })),
    ...d.houses.map((h) => ({ kind: "house" as const, ref: h.ref })),
    ...d.quests.map((q) => ({ kind: "quest" as const, ref: q.ref })),
    ...d.spells.map((s) => ({ kind: "spell" as const, ref: s.ref })),
    ...d.hunts.map((h) => ({ kind: "hunt" as const, ref: h.ref })),
    ...d.guides.filter((g) => g.lang === "en").map((g) => ({ kind: "guide" as const, ref: g.ref })),
    ...d.traits.map((t) => ({ kind: "trait" as const, ref: traitRef(t.id) })),
  ];
}

/** The display kind for names (src/lib/in-game.json): a house is a place. */
const nameKind = (k: ApiKind): EntityKind => (k === "house" ? "place" : k);

/** One page's title, aliases, one-line summary and icon: what a search row and the entity file share. */
async function head(kind: ApiKind, ref: string, lang: Lang) {
  const { d } = await context();
  const e = d.registry.require(ref);
  const dn = displayName(e.name, nameKind(kind), lang);
  const t = ui(lang);
  const id = ref.slice(ref.indexOf(":") + 1);
  let summary = e.summary?.[lang] ?? "";
  let icon: string | null = e.icon?.src ?? null;
  let image: string | null = null;
  if (kind === "monster") {
    const m = d.monsters.find((x) => x.id === id)!;
    summary = monsterMeta(m, nameWithAid(dn), lang);
    image = m.render?.src ?? null;
  } else if (kind === "item") {
    // the game's own text when it is in this language, else the page's meta description (a group: its list line)
    const item = d.items.find((x) => x.id === id);
    const gt = item ? primaryVersion(item).text : null;
    if (item) summary = gt?.[lang] && !gt._fb?.includes(lang) ? gt[lang] : metaDescription(item, lang);
  } else if (kind === "npc") {
    const n = d.npcs.find((x) => x.ref === ref)!;
    const title = n.title[lang] ?? n.title.en;
    summary = n.spoiler || n.title._fb?.includes(lang) ? fill(t.npc.metaShop, { name: nameWithAid(dn) }) : title;
    image = n.spoiler ? null : n.render?.src ?? null;
  } else if (kind === "place") {
    const p = d.places.find((x) => x.ref === ref)!;
    const region = p.town && p.town !== p.ref ? d.registry.get(p.town) : null;
    summary = [p.kind === "town" ? t.place.kickerTown : t.place.kickerPlace, region ? displayName(region.name, "place", lang).name : null,
      p.level ? fill(t.place.levelTag, p.level) : null].filter(Boolean).join(" · ");
    image = p.render?.src ?? null;
    icon ??= image;
  } else if (kind === "house") {
    const h = d.houses.find((x) => x.ref === ref)!;
    const town = displayName(d.registry.require(h.town).name, "place", lang).name;
    summary = fill(t.house.metaHouse, { name: dn.name, town, size: fill(t.house.tilesN, { n: h.size }), floors: h.plan.length === 1 ? t.house.storeys1 : fill(t.house.storeysN, { n: h.plan.length }) });
    image = h.render?.src ?? null;
    icon ??= image;
  } else if (kind === "quest") {
    const q = d.quests.find((x) => x.ref === ref)!;
    const starter = q.start.npcs?.[0];
    const region = q.region ? d.registry.get(q.region) : null;
    summary = [starter && d.registry.get(starter) ? `${t.quest.startsWith} ${displayName(d.registry.require(starter).name, "npc", lang).name}` : null,
      region ? displayName(region.name, "place", lang).name : null, q.level ? fill(t.quest.levelTag, q.level) : null].filter(Boolean).join(" · ") || fill(t.quest.meta, { name: dn.name });
    icon ??= starter ? d.registry.get(starter)?.icon?.src ?? null : null;
  } else if (kind === "spell") {
    const s = d.spells.find((x) => x.ref === ref)!;
    summary = text(s.text, lang) ?? summary;
  } else if (kind === "hunt") {
    const h = d.hunts.find((x) => x.ref === ref)!;
    const place = displayName(d.registry.require(h.place).name, "place", lang).name;
    const region = displayName(d.registry.require(h.region).name, "place", lang).name;
    summary = [place, region !== place ? region : null, h.level ? fill(t.place.levelTag, h.level) : null].filter(Boolean).join(" · ");
    image = d.places.find((p) => p.ref === h.place)?.render?.src ?? null;
    icon ??= image;
  } else if (kind === "trait") {
    summary = allRanksText(TRAIT.get(id)!, lang);
  } else if (kind === "guide") {
    const g = d.guides.find((x) => x.ref === ref && x.lang === lang)!;
    summary = g.entry.data.description;
    const gi = g.entry.data.icon;
    icon = gi ? (gi.includes(":") ? d.registry.get(gi)?.icon?.src ?? null : `/ui/${gi}.png`) : null;
  }
  const url = d.registry.url(ref, lang)!;
  return {
    // the wiki's id, where the pages show it (in their URLs, anchors and list filters); a spell's ("s27": the game's
    // spell number) and a guide's key are shown nowhere, so they stay out
    id: kind === "spell" || kind === "guide" ? null : id,
    slug: e.slug[lang],
    url: absoluteUrl(url),
    name: dn.name,
    aid: dn.aid,
    aliases: aliases([...allNames(e.name), ...(dn.aid ? [dn.aid] : []), ...(kind === "trait" ? TRAIT.get(id)?.aliases ?? [] : [])], dn.name),
    summary: short(one(summary)),
    icon: abs(icon),
    image: abs(image),
    names: Object.fromEntries(LANGS.map((l) => [l, e.name[l]])) as Localized,
  };
}

// ---------------------------------------------------------------- search.json

/** The search file's row: short keys (API.md lists them). */
export interface SearchRow {
  /** kind */
  k: ApiKind | "section";
  /** the wiki's language-neutral id (the one its URLs and list filters use; none for spells and guides); a list page: its name */
  id?: string;
  /** the URL slug in this language: the entity file is /api/v1/<lang>/<k>/<s>.json */
  s: string;
  /** the title the page shows */
  n: string;
  /** other names: the other languages' names, the page's reading aid, accents stripped, apostrophes and dashes dropped */
  a?: string[];
  /** one line: what the page is about */
  d?: string;
  /** the page */
  u: string;
  /** an icon or a picture */
  i?: string;
}

export async function searchFile(lang: Lang) {
  const t = ui(lang);
  const rows: SearchRow[] = [];
  for (const p of await pageRefs()) {
    const h = await head(p.kind, p.ref, lang);
    rows.push(compact({ k: p.kind, id: h.id, s: h.slug, n: h.name, a: h.aliases, d: h.summary || undefined, u: h.url, i: h.icon ?? undefined }) as SearchRow);
  }
  // the list pages and the tools: a "/wiki mapa" finds the map
  const desc: Partial<Record<EntityKind, string>> = { monster: t.monster.listDescription, item: t.item.listDescription, npc: t.npc.listDescription,
    place: t.place.listDescription, quest: t.quest.listDescription, spell: t.spell.listDescription, hunt: t.hunt.listDescription, trait: t.traits.description };
  for (const k of NAV_KINDS) rows.push(compact({ k: "section" as const, id: k, s: sectionPath(k, lang).split("/").at(-2)!, n: t.kindPlural[k], d: desc[k], u: absoluteUrl(sectionPath(k, lang)) }));
  rows.push({ k: "section", id: "map", s: MAP_SLUG[lang], n: t.map.title, d: t.map.description, u: absoluteUrl(`/${lang}/${MAP_SLUG[lang]}/`) });
  rows.push({ k: "section", id: "houses", s: HOUSES_SLUG[lang], n: t.house.listTitle, d: t.house.listDescription, u: absoluteUrl(`/${lang}/${HOUSES_SLUG[lang]}/`) });
  rows.push({ k: "section", id: "recipes", s: RECIPES_SLUG[lang], n: t.recipe.title, d: t.recipe.description, u: absoluteUrl(`/${lang}/${RECIPES_SLUG[lang]}/`) });
  return { v: SCHEMA_VERSION, lang, built: BUILT, rows };
}

// ---------------------------------------------------------------- index.json

export async function indexFile() {
  const refs = await pageRefs();
  const counts = Object.fromEntries(API_KINDS.map((k) => [k, refs.filter((r) => r.kind === k).length]));
  return {
    schema: SCHEMA_VERSION,
    version: { built: BUILT, commit: commitSha() },
    site: absoluteUrl("/"),
    languages: [...LANGS],
    kinds: [...API_KINDS],
    counts,
    endpoints: { index: "/api/v1/index.json", search: "/api/v1/{lang}/search.json", entity: "/api/v1/{lang}/{kind}/{slug}.json" },
  };
}

// ---------------------------------------------------------------- the entity files

/** Every entity file's path params, for getStaticPaths. */
export async function entityPaths() {
  const { d } = await context();
  const out: { params: { lang: Lang; kind: ApiKind; slug: string }; props: { ref: string; group: boolean } }[] = [];
  for (const p of await pageRefs()) {
    const e = d.registry.require(p.ref);
    for (const lang of LANGS) out.push({ params: { lang, kind: p.kind, slug: e.slug[lang] }, props: { ref: p.ref, group: !!p.group } });
  }
  return out;
}

export async function entityFile(kind: ApiKind, ref: string, lang: Lang, group = false): Promise<Json> {
  const h = await head(kind, ref, lang);
  const base: Json = { v: SCHEMA_VERSION, kind, id: h.id, slug: h.slug, lang, url: h.url, name: h.name, aid: h.aid, names: h.names, summary: h.summary, icon: h.icon, image: h.image };
  const body = group ? await itemGroup(ref, lang)
    : kind === "monster" ? await monster(ref, lang)
    : kind === "item" ? await item(ref, lang)
    : kind === "npc" ? await npc(ref, lang)
    : kind === "place" ? await place(ref, lang)
    : kind === "house" ? await house(ref, lang)
    : kind === "quest" ? await quest(ref, lang)
    : kind === "spell" ? await spell(ref, lang)
    : kind === "hunt" ? await hunt(ref, lang)
    : kind === "trait" ? await trait(ref, lang)
    : await guide(ref, lang);
  // an item's or a spell's summary is often its game text word for word: said once
  if (body.text === base.summary) delete base.summary;
  return compact({ ...base, ...body });
}

// --- monsters

const spellOut = async (sp: MonsterSpell, b: MonsterVersion["behaviour"], lang: Lang) => compact({
  name: sp.spell ? (await link(sp.spell, lang))?.name ?? spellWords(sp, lang) : spellWords(sp, lang),
  spell: await link(sp.spell, lang),
  kind: sp.kind,
  damage: sp.damage,
  heal: sp.heal,
  debuff: sp.debuff,
  buff: sp.buff,
  push: sp.push,
  summons: sp.kind === "summon" ? await links((b.summons ?? []).filter((x) => x.kind === "boss").map((x) => monsterRef(x.monster)), lang) : undefined,
  /** seconds between tries (the odds of each try stay out) */
  everySeconds: sp.cooldown,
});

async function monster(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const t = ui(lang);
  const m = d.monsters.find((x) => monsterRef(x.id) === ref)! as MonsterData;
  const b = m.behaviour;
  const ap = STUB_BY_REF.get(ref)?.appears;
  const stats = Object.fromEntries(MONSTER_STAT_KEYS.filter((k) => m.stats[k]).map((k) => [k, m.stats[k]]));
  const appears = appearsIn(d.registry, ref).filter((s) => s.kind !== "quest"); // its quests sit behind a spoiler
  return {
    boss: m.boss,
    family: m.family ? { key: m.family, name: familyName(m.family, lang) } : null,
    how: m.how,
    summonedBy: m.how === "summon" ? await links((m.summonedBy ?? []).map(monsterRef), lang) : [],
    level: m.level,
    stats,
    respawnSeconds: m.places.length ? m.respawn : [],
    expPerHealth: expPerHealth(m),
    lootValue: m.loot,
    windows: await Promise.all(m.windows.map(async (w) => compact({
      gameHours: w.hours,
      invasion: w.invasion,
      places: await Promise.all((w.spots ?? [{ place: w.place, link: w.link }]).map((s) => where(s.place, lang, s.link))),
      oneOf: !!w.spots,
    }))),
    spells: await Promise.all(m.spells.map((sp) => spellOut(sp, b, lang))),
    behaviour: compact({
      jumpsFloors: b.jumpsFloors,
      flees: b.flees,
      seesInvisible: b.seesInvisible,
      spellsOnly: b.spellsOnly,
      leapsEverySeconds: b.leaps?.every,
      summons: await Promise.all((b.summons ?? []).map(async (s) => compact({ kind: s.kind, monster: await link(monsterRef(s.monster), lang), perCast: s.perCast, cap: s.cap, everySeconds: s.every }))),
      onDeath: await link(b.onDeath ? monsterRef(b.onDeath) : undefined, lang),
    }),
    drops: await Promise.all(m.drops.map(async (dr) => compact({ item: await link(`item:${dr.item}`, lang), tier: dr.tier, tierName: t.tier[dr.tier], amount: dr.amount, quality: dr.quality, unique: dr.unique }))),
    places: await Promise.all(m.places.map(async (p) => ({ ...(await where(p.place, lang, p.link)), spawnPoints: p.count }))),
    appears: ap && ap.how !== "timed" ? compact({
      how: ap.how,
      where: "where" in ap ? await where(ap.where.place, lang, ap.where.link) : null,
      place: ap.how === "lever" ? await link(ap.place, lang) : null,
      via: ap.how === "travel" ? await link(ap.via, lang) : null,
    }) : null,
    hunts: await Promise.all(huntsWithMonster(ref).map(async ({ hunt: hh, count }) => compact({ hunt: await link(hh.ref, lang), level: hh.level, spawnPoints: count }))),
    versions: (m.versions ?? []).length > 1 ? (m.versions ?? []).map((v) => ({ stats: nonZero(v.stats) })) : [],
    variants: await links(m.variants.map(monsterRef), lang),
    mentionedIn: await links(appears.flatMap((s) => s.refs), lang),
  };
}

// --- items

const recipeOut = async (r: Recipe, lang: Lang) => ({
  method: r.method,
  result: await link(`item:${r.result}`, lang),
  ingredients: await Promise.all(r.ingredients.map(async (i) => compact({ item: await link(i.item ? `item:${i.item}` : undefined, lang), object: i.object, n: i.n, tool: i.tool }))),
});

const versionStats = (v: Version) => compact({ stats: nonZero(v.stats), classStats: v.classes ? Object.fromEntries(CLASS_KEYS.filter((c) => v.classes?.[c]).map((c) => [c, nonZero(v.classes![c]!)])) : null });

async function item(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const t = ui(lang);
  const it = d.items.find((x) => `item:${x.id}` === ref)! as ItemData;
  const states = it.states ? { stored: it.versions.find((x) => x.type === it.states!.stored)!, equipped: it.versions.find((x) => x.type === it.states!.equipped)! } : null;
  const v = states?.equipped ?? primaryVersion(it);
  const src = it.sources;
  const statKeys = Object.keys(nonZero(v.stats));
  const qualities = v.qualities && (statKeys.length || v.lifetime) ? v.qualities : null;
  const runesForThis = d.items.filter((o) => o.rune?.fitsItems.includes(it.id));
  const spells = [...new Set(it.versions.map((x) => x.spell).filter(Boolean))] as string[];
  const ingot = ITEMS.forging.filter((f) => f.ingot === it.id);
  const appears = appearsIn(d.registry, ref, ["droppedBy", "soldBy", "boughtBy", "rewardOf", "requiredBy", "usedIn", "conjuredBy", "taughtBy", "leftBy"] as InverseType[]);
  return {
    text: text(v.text, lang),
    category: { key: it.category, name: t.item.category[it.category] },
    type: it.subtype[lang],
    slots: it.slots,
    armourClass: it.armourClass,
    twoHanded: it.twoHanded,
    ...versionStats(v),
    states: states ? { stored: versionStats(states.stored), equipped: versionStats(states.equipped) } : null,
    versions: it.versions.length > 1 && !states ? it.versions.map(versionStats) : [],
    qualities: qualities ? qualities.map((q) => compact({ rarity: q.rarity, rarityName: t.item.quality[`q${q.rarity}` as keyof typeof t.item.quality], stats: nonZero(q.stats), weight: q.weight, lifetimeSeconds: v.lifetime ? q.lifetime : undefined })) : [],
    effect: compact({
      potion: v.potion,
      food: v.food ? compact({ seconds: v.food.seconds, buff: nonZero(v.food.buff) }) : null,
      drinkSeconds: v.drinkSeconds,
      resistSeconds: v.resistSeconds,
      lifetimeSeconds: !states ? v.lifetime : undefined,
    }),
    weight: v.weight,
    stack: v.stack > 1 ? v.stack : null,
    bagSlots: v.slots,
    sellValue: it.fishing ? null : it.value.npcPays,
    sources: compact({
      drops: await Promise.all(src.drops.map(async (dr) => compact({ monster: await link(dr.monster, lang), tier: dr.tier, tierName: t.tier[dr.tier], amount: dr.amount, quality: dr.quality }))),
      shops: await Promise.all(src.shops.filter((s) => !s.spoiler).map(async (s) => compact({ npc: await link(s.npc, lang), price: s.price, stock: s.stock, map: s.where?.link }))),
      recipes: await Promise.all(src.recipes.map((r) => recipeOut(r, lang))),
      map: await Promise.all(src.map.map((m) => where(m.place, lang, m.link))),
      conjured: await Promise.all(src.conjured.map(async (c) => ({ spell: await link(c.spell, lang), seconds: c.seconds }))),
      leftover: await links(src.leftover.map((l) => `item:${l.item}`), lang),
      world: src.world,
      fished: src.fished ? await link("guide:fishing", lang) : null,
      skillReward: src.skillReward ? src.skillReward[lang] : null,
    }),
    uses: compact({
      buyers: await Promise.all(src.buyers.filter((b) => !b.spoiler).map(async (b) => compact({ npc: await link(b.npc, lang), price: b.price, map: b.where?.link }))),
      recipes: await Promise.all(it.uses.recipes.map((r) => recipeOut(r, lang))),
      leavesEmpty: await links(it.uses.leavesEmpty.map((l) => `item:${l.item}`), lang),
      runeFits: it.rune ? compact({ types: it.rune.fits.map((f) => f[lang]), items: await links(it.rune.fitsItems.map((id) => `item:${id}`), lang) }) : null,
      runeSpells: await links(it.uses.spells ?? [], lang),
      runes: await links(runesForThis.map((o) => `item:${o.id}`), lang),
      teaches: await links(spells, lang),
      forgeable: it.forgeable,
      ingotFor: ingot.map((f) => ({ quality: t.item.quality[`q${f.from}` as keyof typeof t.item.quality], count: f.count })),
    }),
    mentionedIn: await links(appears.flatMap((s) => s.refs), lang),
  };
}

async function itemGroup(ref: string, lang: Lang): Promise<Json> {
  const g = ITEMS.groups.find((x) => `item:${x.id}` === ref)!;
  return { group: true, members: await links(g.members.map((id) => `item:${id}`), lang) };
}

// --- NPCs

const linesOut = (ls: readonly NpcLine[] | undefined, lang: Lang) =>
  (ls ?? []).filter((l) => !l.spoiler).map((l) => ({ kind: l.kind, keys: l.keys.map((k) => text(k, lang)!), text: text(l.text, lang) }));

async function shiftOut(sh: NpcShift, lang: Lang): Promise<Json> {
  const s = sh.services ?? {};
  return compact({
    title: text(sh.title, lang),
    where: await where(sh.place, lang, sh.link),
    gameHours: sh.hours,
    restockGameHour: sh.restock,
    sells: await Promise.all((sh.sells ?? []).map(async (r) => compact({ item: await link(`item:${r.item}`, lang), price: r.price, stock: r.stock }))),
    buys: await Promise.all((sh.buys ?? []).map(async (r) => ({ item: await link(`item:${r.item}`, lang), price: r.price }))),
    services: compact({
      travel: s.travel ? compact({ npc: await link(s.travel.npc, lang), to: await where(s.travel.place, lang, s.travel.link), fare: s.travel.fare }) : null,
      trainer: s.trainer,
      heal: s.heal,
    }),
    conversation: linesOut(sh.conversation, lang),
  });
}

async function npc(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const n = d.npcs.find((x) => x.ref === ref)! as NpcData;
  // a quest-only NPC: everything under its name is a spoiler on the page
  if (n.spoiler) return { questOnly: true, guides: await guidesFor(ref, lang) };
  // a shift behind a quest is a spoiler block on the page: only the open ones
  const open = openShifts(n).filter((s) => !s.spoiler);
  return {
    title: text(n.title, lang),
    job: text(n.job, lang),
    shifts: await Promise.all(open.map((sh) => shiftOut(sh, lang))),
    afterQuestShifts: n.shifts.some((s) => s.spoiler),
    conversation: linesOut(n.conversation, lang),
    near: await links(n.near.filter((r) => d.registry.get(r)).slice(0, 6), lang),
    guides: await guidesFor(ref, lang),
  };
}

// --- places and houses

const entranceOut = async (e: PlaceEntrance, lang: Lang) => compact({ kind: e.kind, dir: e.dir, other: await link(e.other, lang), n: e.n, map: e.link, gated: e.gated, oneWay: e.oneWay });

async function place(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const p = d.places.find((x) => x.ref === ref)! as PlaceData;
  const town = p.kind === "town";
  const { npcs, services } = gathered(p, d.places);
  const byRef = new Map(d.places.map((x) => [x.ref, x]));
  const fishing = !!p.fishing || (town && (p.core ?? []).some((r) => byRef.get(r)?.fishing));
  const levelOf = new Map(d.monsters.map((m) => [monsterRef(m.id), m.level]));
  return {
    placeKind: p.kind,
    mapNames: (p.mapNames ?? []).map((m) => text(m, lang)),
    region: p.town && p.town !== p.ref ? await link(p.town, lang) : null,
    map: p.link,
    floors: p.floors,
    underground: p.underground,
    level: p.level,
    npcs: await links(npcs.filter((x) => !x.spoiler).map((x) => x.ref), lang),
    services: services.map((s) => ({ kind: s.kind, name: ui(lang).map.place[s.kind], n: s.n })),
    items: await Promise.all(p.items.filter((i) => !i.spoiler).map(async (i) => ({ item: await link(i.ref, lang), n: i.n }))),
    fishing: fishing ? await link("guide:fishing", lang) : null,
    monsters: await Promise.all(p.monsters.map(async (m) => compact({ monster: await link(m.ref, lang), level: levelOf.get(m.ref), spawnPoints: m.count, map: m.link }))),
    bosses: await Promise.all(p.bosses.map(async (b) => compact({ monster: await link(b.ref, lang), gameHours: b.hours, oneOf: b.oneOf, invasion: b.invasion, map: b.link }))),
    hunts: await Promise.all(huntsInPlace(ref).map(async (hh) => compact({ hunt: await link(hh.ref, lang), level: hh.level }))),
    entrances: await Promise.all(p.entrances.map((e) => entranceOut(e, lang))),
    inner: p.inner,
    places: await links((p.places ?? []).filter((r) => d.registry.get(r)), lang),
    near: town ? [] : await links(p.near.filter((r) => d.registry.get(r)), lang),
    guides: await guidesFor(ref, lang),
  };
}

async function house(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const h = d.houses.find((x) => x.ref === ref)! as HouseData;
  return {
    description: text(h.description, lang),
    town: await link(h.town, lang),
    at: await link(h.at, lang),
    sizeTiles: h.size,
    storeys: h.plan.length,
    rent: h.price,
    guildHall: h.guildHall,
    parent: await link(h.parent, lang),
    rooms: await links((h.rooms ?? []).filter((r) => d.registry.get(r)), lang),
    map: h.door.link,
    nearby: await Promise.all((h.nearby ?? []).map(async (n) => compact({ kind: n.kind, name: ui(lang).map.place[n.kind], steps: n.steps, place: await link(n.ref, lang), up: n.up }))),
    guides: await guidesFor(ref, lang),
  };
}

// --- quests, spells, hunts, guides

async function quest(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const q = d.quests.find((x) => x.ref === ref)! as QuestLine;
  return {
    starts: await links(q.start.npcs ?? [], lang),
    startWhere: q.start.where ? await where(q.start.where.place, lang, q.start.where.link) : null,
    region: await link(q.region, lang),
    level: q.level,
    steps: await Promise.all(q.steps.map(async (s) => compact({
      n: s.n,
      name: (await link(s.ref, lang))?.name,
      anchor: s.id,
      // a step whose text would give a secret away: its NPC and place only, as on the page
      text: s.text ? text(s.text, lang) : null,
      hidden: s.hidden,
      npcs: await links(s.npcs ?? [], lang),
      where: s.where && s.npcs?.length ? await where(s.where.place, lang, s.where.link) : null,
      goTo: s.marker ? await where(s.marker.place, lang, s.marker.link) : null,
      handIn: await Promise.all((s.handIn ?? []).map(async (hi) => compact({ item: hi.item ? await link(`item:${hi.item}`, lang) : null, name: hi.item ? undefined : hi.name, n: hi.n }))),
      key: text(s.key, lang),
    }))),
    rewards: await links((q.rewards ?? []).map((id) => `item:${id}`), lang),
    guides: await guidesFor(ref, lang),
  };
}

async function spell(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const s = d.spells.find((x) => x.ref === ref)! as SpellData;
  return {
    text: text(s.text, lang),
    school: text(s.school.name, lang),
    tab: s.tab ? text(s.tab.name, lang) : null,
    mana: s.mana,
    cooldownSeconds: s.cooldown,
    formula: s.formula ? { heal: s.formula.heal, label: text(s.formula.label, lang), parts: s.formula.parts.map((p) => ({ kind: p.kind, n: p.n, text: text(p.text, lang) })) } : null,
    buff: s.buff ? { value: s.buff.value, seconds: s.buff.seconds, text: text(s.buff.text, lang) } : null,
    needs: s.needs ? { magic: s.needs.magic, ability: s.needs.ability, text: text(s.needs.text, lang) } : null,
    reach: s.reach,
    area: s.area,
    self: s.self,
    books: await links(s.books.map((id) => `item:${id}`), lang),
    casters: await links(s.casters, lang),
    runes: await links(s.runes.map((id) => `item:${id}`), lang),
    items: await links(s.items.map((id) => `item:${id}`), lang),
    traits: await Promise.all(traitsNaming(ref).map(async (tr) => ({ name: text(tr.name, lang), text: allRanksText(tr, lang), trait: await link(traitRef(tr.id), lang) }))),
    guides: await guidesFor(ref, lang),
  };
}

async function trait(ref: string, lang: Lang): Promise<Json> {
  const tr = TRAIT.get(ref.slice(ref.indexOf(":") + 1))!;
  const t = ui(lang);
  const slots = async (req: [string, number][][]) => Promise.all(req.map(async (slot) => ({
    oneOf: slot.length > 1,
    traits: await Promise.all(slot.map(async ([id, n]) => ({ trait: await link(traitRef(id), lang), rank: n }))),
  })));
  return {
    text: allRanksText(tr, lang),
    branch: text(BRANCHES[tr.branch]!.name, lang),
    seasonal: tr.seasonal,
    maxRank: tr.max,
    /** the game's text at each rank (a number the game has none for yet shows "?") */
    ranks: await Promise.all(tr.ranks.map(async (r, k) => ({ rank: k + 1, value: r.v, text: rankText(tr, k, lang), needs: await slots(r.req) }))),
    info: tr.info ? text(tr.info, lang) : null,
    excludes: await links(excludes(tr).map((o) => traitRef(o.id)), lang),
    opens: await links(leadsTo(tr.id).map((o) => traitRef(o.id)), lang),
    spells: await links(tr.spells, lang),
    builder: absoluteUrl(`${builderPath(lang)}?sel=${tr.id}`),
    builderTitle: t.traits.builderTitle,
    guides: await guidesFor(ref, lang),
  };
}

async function hunt(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const h = d.hunts.find((x) => x.ref === ref)! as HuntData;
  const ranks = Object.fromEntries(BANDS.filter((b) => h.ranks[b]?.all).map((b) => { const [xp, gold, danger] = h.ranks[b]!.all!; return [b, { xp, gold, danger }]; }));
  return {
    place: await link(h.place, lang),
    region: await link(h.region, lang),
    floors: h.floors,
    underground: h.underground,
    level: h.level,
    spawnPoints: h.spawns,
    map: h.link,
    monsters: await Promise.all(h.monsters.map(async (m) => ({ monster: await link(m.ref, lang), spawnPoints: m.count }))),
    measured: h.measured,
    /** 1..5 against the band's other measured hunts (never a number behind them) */
    ranks: h.measured ? ranks : {},
    mix: h.measured ? h.mix : null,
    classes: h.measured ? h.classes : [],
    measuredDays: WINDOW,
    entrances: await Promise.all(h.entrances.map((e) => entranceOut(e, lang))),
  };
}

async function guide(ref: string, lang: Lang): Promise<Json> {
  const { d } = await context();
  const g = d.guides.find((x) => x.ref === ref && x.lang === lang)!;
  const data = g.entry.data;
  const topics = d.guides.filter((o) => o.lang === lang && o.entry.data.hub === data.key);
  return {
    title: data.title,
    updated: data.updated.toISOString().slice(0, 10),
    checkedOnClient: data.checked,
    hub: data.hub ? await link(`guide:${data.hub}`, lang) : null,
    topics: await links(topics.map((o) => o.ref), lang),
    related: await links(data.related, lang),
  };
}

/** The entity path of a link (for the docs and the checks): /api/v1/<lang>/<kind>/<slug>.json */
export function apiPath(lang: Lang, kind: string, slug: string): string {
  return `/api/v1/${lang}/${kind}/${slug}.json`;
}
