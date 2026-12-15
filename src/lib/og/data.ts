/** The game data the cards read, straight from the data files (no Astro: a card can be drawn outside a build). */
import monstersJson from "../../data/monsters.json" with { type: "json" };
import entitiesJson from "../../data/entities.json" with { type: "json" };
import type { MonsterData, MonstersFile } from "../monsters/data.ts";
import type { StubEntity } from "../items/data.ts";

export const MONSTER_BY_REF: ReadonlyMap<string, MonsterData> = new Map((monstersJson as unknown as MonstersFile).monsters.map((m) => [`monster:${m.id}`, m]));
export const STUB_BY_REF: ReadonlyMap<string, StubEntity> = new Map((entitiesJson as unknown as { entities: StubEntity[] }).entities.map((e) => [e.ref, e]));
