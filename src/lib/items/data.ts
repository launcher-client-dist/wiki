/**
 * The item data (src/data/items.json, written by the private export: one entry per item name, the game's versions of
 * that name inside) and the stubs of what items point at (src/data/entities.json). Pure TypeScript: the registry's
 * entities and relations are made here, so tests can build them without Astro.
 */
import { LANGS, type Lang, type Localized } from "../i18n.ts";
import { ui, fill } from "../../i18n/index.ts";

/** Which languages of a text are the English, standing in where the game has no translation (the export marks them). */
export interface Fallback {
  _fb?: Lang[];
}

/** The language a text really is in, for its `lang` attribute: English where it stands in for `lang`, else `lang`. */
/** A text per language, from a function of the language. */
export function perLang(f: (lang: Lang) => string): Localized {
  return Object.fromEntries(LANGS.map((l) => [l, f(l)])) as Localized;
}

export function textLang(text: Fallback | null | undefined, lang: Lang): Lang {
  return text?._fb?.includes(lang) ? "en" : lang;
}
import type { Entity, EntityRef, Relation } from "../entities/types.ts";
import type { TierKey } from "../entities/tiers.ts";

export const STAT_KEYS = ["damage", "defense", "armor", "attackSpeed", "range", "magic", "skill", "health", "mana", "hpRegen", "mpRegen", "moveSpeed"] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export type Stats = Partial<Record<StatKey, number>>;
export const CLASS_KEYS = ["knight", "mage", "rogue", "squire"] as const;
export type ClassKey = (typeof CLASS_KEYS)[number];
export const CATEGORIES = ["weapon", "shield", "armour", "jewellery", "ammo", "container", "light", "food", "drink", "potion", "spellbook", "book", "rune", "gem", "material", "tool", "quest", "house", "arrowslot", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const SOURCE_KINDS = ["drop", "shop", "quest", "craft", "map", "conjure", "leftover", "fish"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export interface OneIn {
  oneIn: number;
  approx: boolean;
}

export interface Quality {
  rarity: number;
  stats: Stats;
  /** null: not shown (a fish: its weight is its catch size). */
  weight: number | null;
  lifetime?: number;
  classes?: Partial<Record<ClassKey, Stats>>;
}

export interface Version {
  type: number;
  text: Localized & Fallback;
  stats: Stats;
  /** null: not shown (a fish: its weight is its catch size). */
  weight: number | null;
  stack: number;
  icon?: string;
  iconSize?: [number, number];
  classes?: Partial<Record<ClassKey, Stats>>;
  qualities?: Quality[];
  lifetime?: number;
  food?: { seconds: number; buff: Stats };
  potion?: { min: number; max: number; stat: "health" | "mana"; seconds: number };
  drinkSeconds?: number;
  resist?: { type: number; amount: number };
  resistSeconds?: number;
  slots?: number;
  light?: boolean;
  spell?: EntityRef;
  becomesWhenEquipped?: number;
}

export interface Place {
  town: Localized & Fallback;
  near: (Localized & Fallback) | null;
  underground: boolean;
  /** The place page of `near` (the place whose page lists this spot). */
  ref?: string;
  /** The town's page. */
  townRef?: string;
}
export interface Where {
  place: Place;
  link: string;
}

export interface Recipe {
  method: "join" | "cook" | "cut";
  result: string;
  /** An ingredient is an item, or a map object (a well) with some of the spots that hold one: no item, no link. */
  ingredients: { item?: string; object?: "well"; where?: Where[]; n: number; tool: boolean }[];
}

export interface ItemData {
  id: string;
  types: number[];
  primary: number;
  name: Localized & Fallback;
  slug: Localized;
  category: Category;
  /** The game's item type: its key and its name per language (`_fb`: the languages showing the English). */
  subtype: { key: string } & Localized & Fallback;
  slots: string[];
  icon?: string;
  armourClass?: "heavy" | "light";
  twoHanded?: boolean;
  forgeable?: boolean;
  ingotFor?: number[];
  rune?: { fits: ({ key: string } & Localized & Fallback)[]; subtypes: number[]; fitsItems: string[] };
  value: { npcPays: number | null; npcSells: number | null };
  /** A fishing item (fish, rod, bait): the page shows no number of fishing (no value, price, buyer or weight). */
  fishing?: "fish" | "rod" | "bait";
  versions: Version[];
  sources: {
    drops: { monster: EntityRef; tier: TierKey; amount: [number, number]; quality: boolean }[];
    /** `spoiler`: the NPC appears (or trades) only after a quest; `afterQuests` names it where it is known. */
    /** `price` null: the seller is listed without its price (a fishing item). */
    shops: { npc: EntityRef; price: number | null; stock: { kind: "unlimited" | "limited" | "blackMarket"; n?: number }; spoiler: boolean; afterQuests: EntityRef[]; where: Where | null; multi?: boolean; hours?: [number, number] }[];
    buyers: { npc: EntityRef; price: number; spoiler: boolean; afterQuests: EntityRef[]; where: Where | null }[];
    quests: { quest: EntityRef; amount: number }[];
    map: { x: number; y: number; z: number; place: Place; link: string }[];
    recipes: Recipe[];
    conjured: { spell: EntityRef; seconds: number }[];
    /** Left in the bag after drinking these potions (item ids). */
    leftover: { item: string }[];
    /** A way to get it that stays off the wiki (a new drop the developers keep quiet): one generic line, no source. */
    world?: boolean;
    /** Caught by fishing: one line that links the fishing guide (no place, spot or tier). */
    fished?: boolean;
    /** A reward for raising a skill (the Fishing Bag): one line per language, no level, no count. */
    skillReward?: Record<Lang, string>;
  };
  /** `leavesEmpty`: what drinking it leaves in the bag (item ids). */
  /** spells: a rune's page links the spells of the school its game text names. */
  uses: { recipes: Recipe[]; questsRequire: { quest: EntityRef }[]; leavesEmpty: { item: string }[]; spells?: EntityRef[] };
  /** The group (a split name: a spellbook colour, the chess pieces) whose list page names this item. */
  group?: string;
  /** An item that changes when equipped: its two numbers (the page shows both states; the stats are the equipped one's). */
  states?: { stored: number; equipped: number };
}

/**
 * A name the game gives to several different items (the five spellbook colours, Chess Piece): one page per item, and
 * at the name's old address the list of them.
 */
export interface ItemGroup {
  id: string;
  kind: "spellbook" | "chess";
  name: Localized & Fallback;
  slug: Localized;
  icon: string;
  members: string[];
}

export interface ForgingStep {
  from: number;
  ingot: string;
  count: number;
  upgrade: OneIn | null;
  bothBreak: OneIn | null;
}

export interface ItemsFile {
  items: ItemData[];
  groups: ItemGroup[];
  forging: ForgingStep[];
  dropQuality: ({ rarity: number } & OneIn)[];
}

export interface StubEntity {
  ref: EntityRef;
  name: Localized & Fallback;
  slug: Localized;
  icon?: string;
  iconSize?: [number, number];
  /** A few numbers for its hover card, labelled by key from the site's dictionary (`facts`): no UI words in the data. */
  facts?: { key: "health" | "exp"; value: string }[];
  boss?: boolean;
  /** One or two sentences for its hover card (a lever's place). */
  summary?: Localized;
  /** How a monster that doesn't come from an ordinary spawn point appears (no field: an ordinary spawn). */
  appears?: MonsterAppears;
  /** No page of its own (a chest find an item page names). */
  noPage?: boolean;
  /** A part of another entity's page (a quest step): links go there, at the anchor. */
  at?: { ref: EntityRef; anchor: string };
}

/** A monster's way into the world, when it isn't an ordinary spawn point. */
export type MonsterAppears =
  | { how: "timed" }
  | { how: "placed"; where: Where }
  | { how: "lever"; place: EntityRef; where: Where }
  | { how: "travel"; via: EntityRef };

export function itemRef(id: string): EntityRef {
  return `item:${id}`;
}

/** The version a page leads with: the one with the most stats (the export picked it as `primary`). */
export function primaryVersion(item: ItemData): Version {
  return item.versions.find((v) => v.type === item.primary) ?? item.versions[0]!;
}

/** Where an item comes from, as filter values. */
export function sourceKinds(item: ItemData): SourceKind[] {
  const s = item.sources;
  const out: SourceKind[] = [];
  if (s.drops.length) out.push("drop");
  if (s.shops.length) out.push("shop");
  if (s.quests.length) out.push("quest");
  if (s.recipes.length) out.push("craft");
  if (s.map.length) out.push("map");
  if (s.conjured.length) out.push("conjure");
  if (s.leftover.length) out.push("leftover");
  if (s.fished) out.push("fish");
  return out;
}

/** Gold an NPC pays per ounce (for hunters who sell what they carry), or null. */
export function goldPerOz(item: ItemData): number | null {
  const w = primaryVersion(item).weight;
  return item.value.npcPays && w !== null && w > 0 ? Math.round((item.value.npcPays / w) * 10) / 10 : null;
}

const STAT_LABEL: Record<StatKey, Localized> = {
  damage: { pt: "Dano", en: "Damage", es: "Daño", zh: "伤害" }, defense: { pt: "Defesa", en: "Defense", es: "Defensa", zh: "防御" }, armor: { pt: "Armadura", en: "Armor", es: "Armadura", zh: "护甲" },
  attackSpeed: { pt: "Vel. de ataque", en: "Attack speed", es: "Vel. de ataque", zh: "攻击速度" }, range: { pt: "Alcance", en: "Range", es: "Alcance", zh: "射程" },
  magic: { pt: "Magia", en: "Magic", es: "Magia", zh: "法术强度" }, skill: { pt: "Habilidade", en: "Ability", es: "Habilidad", zh: "武技" },
  health: { pt: "Vida", en: "Health", es: "Vida", zh: "生命" }, mana: { pt: "Mana", en: "Mana", es: "Maná", zh: "法力" },
  hpRegen: { pt: "Regen. de vida", en: "Health regen", es: "Regen. de vida", zh: "生命恢复" }, mpRegen: { pt: "Regen. de mana", en: "Mana regen", es: "Regen. de maná", zh: "法力恢复" },
  moveSpeed: { pt: "Velocidade", en: "Speed", es: "Velocidad", zh: "移动速度" },
};
export function statLabel(k: StatKey): Localized {
  return STAT_LABEL[k];
}

/** A signed number as the game shows a stat ("+5", "-100"). */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`.replace("-", "−");
}

/**
 * The registry's entities from the item data and the stubs: one entity per item (icon, game text as summary, a few
 * stats as facts) and one per stub, with the relations the data holds written on the side that owns them (a monster
 * drops, an NPC sells and buys, a quest rewards or requires, a recipe's result is made from its ingredients, a spell
 * conjures, a spellbook teaches, a potion leaves its empty). The reverse index turns them around for the item pages.
 */
/** The stubs' facts (a monster's health and exp) and the game icon each one shows with. */
const STUB_FACT_ICON: Record<string, string> = { health: "stat-health", exp: "xp" };

export function entitiesFromData(file: ItemsFile, stubs: readonly StubEntity[]): Entity[] {
  const rel = new Map<EntityRef, Relation[]>();
  const add = (from: EntityRef, r: Relation) => (rel.get(from) ?? rel.set(from, []).get(from)!).push(r);
  for (const item of file.items) {
    const me = itemRef(item.id);
    for (const d of item.sources.drops) add(d.monster, { type: "drops", to: me, tier: d.tier, amount: d.amount });
    for (const s of item.sources.shops) add(s.npc, s.price === null ? { type: "sells", to: me } : { type: "sells", to: me, price: s.price });
    for (const b of item.sources.buyers) add(b.npc, { type: "buys", to: me, price: b.price });
    for (const q of item.sources.quests) add(q.quest, { type: "rewards", to: me, amount: [q.amount, q.amount] });
    for (const q of item.uses.questsRequire) add(q.quest, { type: "requires", to: me });
    for (const c of item.sources.conjured) add(c.spell, { type: "conjures", to: me });
    for (const r of item.sources.recipes) for (const ing of r.ingredients) if (ing.item) add(me, { type: "madeFrom", to: itemRef(ing.item) });
    for (const l of item.uses.leavesEmpty) add(me, { type: "leaves", to: itemRef(l.item) });
    for (const v of item.versions) if (v.spell) add(me, { type: "teaches", to: v.spell });
  }
  const dedupe = (rs: Relation[]) => [...new Map(rs.map((r) => [`${r.type}|${r.to}|${r.tier ?? ""}`, r])).values()];
  const out: Entity[] = file.items.map((item) => {
    const v = primaryVersion(item);
    const stats = Object.entries(v.stats).slice(0, 3) as [StatKey, number][];
    const icon = v.icon && v.iconSize ? { src: v.icon, width: v.iconSize[0], height: v.iconSize[1], pixel: true } : undefined;
    const me = itemRef(item.id);
    return {
      ref: me,
      name: item.name,
      slug: item.slug,
      ...(icon ? { icon } : {}),
      summary: perLang((l) => v.text[l] || item.subtype[l]),
      facts: [{ label: perLang((l) => ui(l).item.colType), value: perLang((l) => item.subtype[l]), icon: `cat-${item.category}` },
        ...stats.map(([k, n]) => ({ label: statLabel(k), value: signed(n), icon: `stat-${k}` }))],
      relations: dedupe(rel.get(me) ?? []),
    };
  });
  // a group's list page is an item entity too (its old address, its name in search and links); it holds no relations
  const iconOf = new Map(out.map((e) => [e.ref, e.icon]));
  for (const g of file.groups ?? []) {
    const first = iconOf.get(itemRef(g.members[0]!));
    out.push({
      ref: itemRef(g.id),
      name: g.name,
      slug: g.slug,
      ...(first ? { icon: first } : {}),
      summary: perLang((l) => fill(ui(l).item.groupSummary[g.kind], { n: g.members.length })),
      relations: [],
    });
  }
  for (const s of stubs) {
    out.push({
      ref: s.ref,
      name: s.name,
      slug: s.slug,
      ...(s.icon && s.iconSize ? { icon: { src: s.icon, width: s.iconSize[0], height: s.iconSize[1], ...(s.ref.startsWith("spell:") ? { pixel: true } : {}) } } : {}),
      ...(s.summary ? { summary: s.summary } : {}),
      ...(s.noPage ? { noPage: true } : {}),
      ...(s.at ? { at: s.at } : {}),
      ...(s.facts ? { facts: s.facts.map((f) => ({ label: perLang((l) => ui(l).facts[f.key]), value: f.value, icon: STUB_FACT_ICON[f.key] })) } : {}),
      relations: dedupe(rel.get(s.ref) ?? []),
    });
  }
  return out;
}
