/**
 * The site's entity registry, built once per build from:
 *   - the game data (src/data/items.json and the stubs in src/data/entities.json: monsters, NPCs, quests, spells;
 *     src/data/traits.json: the traits);
 *   - every content collection (content.config.ts): each entry is an entity of its collection's kind (guides ->
 *     guide, builds -> build, classes -> class ...) and "mentions" every entity its MDX links to (<EntityLink to>)
 *     or lists in `related`. So a new collection that links to items shows on those items' pages by itself.
 * With WIKI_KIT=1 the made-up fixtures join too (the component gallery and the wiring tests).
 */
import { getCollection, type CollectionEntry, type CollectionKey } from "astro:content";
import { collections } from "../content.config.ts";
import itemsJson from "../data/items.json";
import entitiesJson from "../data/entities.json";
import monstersJson from "../data/monsters.json";
import npcsJson from "../data/npcs.json";
import placesJson from "../data/places.json";
import { HOUSES, type HouseData } from "./houses/data.ts";
import { HUNTS, type HuntData } from "./hunts/data.ts";
import questsJson from "../data/quests.json";
import spellsJson from "../data/spells.json";
import { FIXTURE_ENTITIES } from "../kit/entities.ts";
import { isLang, LANGS, type Lang } from "./i18n.ts";
import { createRegistry, EntityError, type Registry } from "./entities/registry.ts";
import { refsInMdx } from "./entities/appears.ts";
import type { Entity, EntityKind, EntityRef, Relation } from "./entities/types.ts";
import { entitiesFromData, type ItemData, type ItemsFile, type StubEntity } from "./items/data.ts";
import { SHIPPED_KINDS } from "./routes.ts";
import type { MonsterData, MonstersFile } from "./monsters/data.ts";
import type { NpcData, NpcsFile } from "./npcs/data.ts";
import type { PlaceData, PlacesFile } from "./places/data.ts";
import type { QuestLine } from "./quests/data.ts";
import type { SpellData } from "./spells/data.ts";
import { allRanksText, traitIcon, TRAITS, type TraitData } from "./traits/data.ts";

export const KIT_ENABLED = process.env.WIKI_KIT === "1";

/** A content collection's entity kind, by the collection's name. A collection not named here is not an entity. */
export const CONTENT_KINDS: Record<string, EntityKind> = { guides: "guide", builds: "build", classes: "class", places: "place", spells: "spell" };

export const ITEMS = itemsJson as unknown as ItemsFile;
export const MONSTERS = (monstersJson as unknown as MonstersFile).monsters;
export const NPCS = (npcsJson as unknown as NpcsFile).npcs;
export const PLACES = (placesJson as unknown as PlacesFile).places;
export const QUESTLINES = (questsJson as unknown as { quests: QuestLine[] }).quests;
export const SPELL_PAGES = (spellsJson as unknown as { spells: SpellData[] }).spells;
const STUBS = (entitiesJson as unknown as { entities: StubEntity[] }).entities;
/** A stub by its ref (a monster's `appears`, a lever place): for what the item pages show beside a link. */
export const STUB_BY_REF: ReadonlyMap<string, StubEntity> = new Map(STUBS.map((e) => [e.ref, e]));

type ContentEntry = { id: string; body?: string; data: { key: string; title: string; description: string; related?: string[] } };

export interface ContentPage<E = ContentEntry> {
  ref: EntityRef;
  lang: Lang;
  slug: string;
  entry: E;
  /** The same entry in each language. */
  twins: Record<Lang, E>;
}
export type GuidePage = ContentPage<CollectionEntry<"guides">>;

/** "pt/como-usar-a-wiki" -> ["pt", "como-usar-a-wiki"] */
function splitId(collection: string, id: string): [Lang, string] {
  const [lang, ...rest] = id.split("/");
  if (!isLang(lang) || rest.length !== 1) throw new EntityError(`${collection} file "${id}" must live in <collection folder>/<${LANGS.join("|")}>/<slug>.mdx`);
  return [lang, rest[0]!];
}

/** One content collection's pages and entities (any collection following the key + <lang>/<slug>.mdx convention). */
async function contentOf(name: string, kind: EntityKind) {
  const entries = (await getCollection(name as CollectionKey)) as unknown as ContentEntry[];
  const byKey = new Map<string, Partial<Record<Lang, ContentEntry>>>();
  for (const entry of entries) {
    const [lang] = splitId(name, entry.id);
    const twins = byKey.get(entry.data.key) ?? {};
    if (twins[lang]) throw new EntityError(`two ${lang} ${name} share the key "${entry.data.key}"`);
    twins[lang] = entry;
    byKey.set(entry.data.key, twins);
  }
  const entities: Entity[] = [];
  const pages: ContentPage[] = [];
  for (const [key, partial] of byKey) {
    const missing = LANGS.filter((l) => !partial[l]);
    if (missing.length) throw new EntityError(`${name} "${key}" has no ${missing.join(", ")} version: every page needs its twin`);
    const twins = partial as Record<Lang, ContentEntry>;
    const ref = `${kind}:${key}` as EntityRef;
    const per = <T,>(f: (e: ContentEntry) => T) => Object.fromEntries(LANGS.map((l) => [l, f(twins[l])])) as Record<Lang, T>;
    const slug = per((e) => splitId(name, e.id)[1]);
    // what the page points at, in either language: its links and its `related`
    const mentioned = new Set<string>();
    for (const lang of LANGS) {
      for (const r of refsInMdx(twins[lang].body ?? "")) mentioned.add(r);
      for (const r of twins[lang].data.related ?? []) mentioned.add(r);
    }
    mentioned.delete(ref);
    const relations: Relation[] = [...mentioned].sort().map((to) => ({ type: "mentions", to: to as EntityRef }));
    entities.push({ ref, name: per((e) => e.data.title), slug, summary: per((e) => e.data.description), relations });
    for (const lang of LANGS) pages.push({ ref, lang, slug: slug[lang], entry: twins[lang], twins });
  }
  return { entities, pages };
}

let cache: Promise<{ registry: Registry; guides: GuidePage[]; items: ItemData[]; monsters: MonsterData[]; npcs: NpcData[]; places: PlaceData[]; houses: HouseData[]; hunts: HuntData[]; quests: QuestLine[]; spells: SpellData[]; traits: TraitData[] }> | undefined;

async function build() {
  const entities: Entity[] = entitiesFromData(ITEMS, STUBS);
  // a monster stub with no monster page (none today: every monster an item names is one the game brings out) keeps
  // its icon and hover card, without a dead link
  const withPage = new Set(MONSTERS.map((m) => `monster:${m.id}`));
  for (const e of entities) if (e.ref.startsWith("monster:") && !withPage.has(e.ref)) e.noPage = true;
  // an NPC stub with no NPC page (none today: every NPC the data names is a character the game places) keeps its icon
  const npcPage = new Set(NPCS.map((n) => n.ref));
  for (const e of entities) if (e.ref.startsWith("npc:") && !npcPage.has(e.ref)) e.noPage = true;
  // a place stub with no place page (none today: every place stub is a page, a house's too) keeps its name
  const placePage = new Set([...PLACES.map((p) => p.ref), ...HOUSES.map((h) => h.ref)]);
  for (const e of entities) if (e.ref.startsWith("place:") && !placePage.has(e.ref)) e.noPage = true;
  // a quest stub is a questline's page (its first step), a step on one (`at`), or no page (a chest find an item names)
  const questPage = new Set(QUESTLINES.map((q) => q.ref));
  for (const e of entities) if (e.ref.startsWith("quest:") && !questPage.has(e.ref) && !e.at) e.noPage = true;
  // a spell stub with no spell page (a spell no book on the wiki teaches: Ground Stand, Conjure Rope) keeps its name and
  // icon, never a dead link
  const spellPage = new Set(SPELL_PAGES.map((x) => x.ref));
  for (const e of entities) if (e.ref.startsWith("spell:") && !spellPage.has(e.ref)) e.noPage = true;
  // a hunt stub is a hunt page (every one is)
  const huntPage = new Set(HUNTS.map((h) => h.ref));
  for (const e of entities) if (e.ref.startsWith("hunt:") && !huntPage.has(e.ref)) e.noPage = true;
  // the traits (src/data/traits.json): every one a page; its hover card the game's text with every rank's number
  for (const t of TRAITS) {
    entities.push({ ref: `trait:${t.id}`, name: t.name, slug: t.slug, icon: traitIcon(t.id),
      summary: Object.fromEntries(LANGS.map((l) => [l, allRanksText(t, l)])) as Record<Lang, string> });
  }
  let guides: GuidePage[] = [];
  for (const name of Object.keys(collections).sort()) {
    const kind = CONTENT_KINDS[name];
    if (!kind) continue;
    const { entities: es, pages } = await contentOf(name, kind);
    entities.push(...es);
    if (name === "guides") guides = pages as unknown as GuidePage[];
  }
  if (KIT_ENABLED) entities.push(...FIXTURE_ENTITIES.map((e) => ({ ...e, noPage: true })));
  const registry = createRegistry(entities, { shippedKinds: SHIPPED_KINDS });
  guides.sort((a, b) => a.entry.data.order - b.entry.data.order || a.slug.localeCompare(b.slug));
  return { registry, guides, items: ITEMS.items, monsters: MONSTERS, npcs: NPCS, places: PLACES, houses: HOUSES, hunts: HUNTS, quests: QUESTLINES, spells: SPELL_PAGES, traits: TRAITS };
}

/** The registry, the guide pages, the items and the monsters (cached: built once per build). */
export function siteData() {
  cache ??= build();
  return cache;
}

export async function getRegistry(): Promise<Registry> {
  return (await siteData()).registry;
}
