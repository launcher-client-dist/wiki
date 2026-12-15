/**
 * The card routes' shared part (src/pages/og/...): a card per item and per place, in every language. The first
 * request of a kind starts every card of that kind, so they draw a few at a time while the build asks for them one
 * by one.
 */
import { LANGS, type Lang } from "../i18n.ts";
import { siteData } from "../site-registry.ts";
import { itemCard, itemCardPng } from "./item-card.ts";
import { placeCard, placeCardPng } from "./place-card.ts";

const started = new Set<string>();

async function itemPng(id: string, lang: Lang): Promise<Buffer> {
  const { registry, items } = await siteData();
  const item = items.find((i) => i.id === id)!;
  return itemCardPng(itemCard(item, lang, registry));
}

async function placePng(id: string, lang: Lang): Promise<Buffer> {
  const { registry, places } = await siteData();
  const p = places.find((x) => x.id === id)!;
  return placeCardPng(placeCard(p, places, lang, registry));
}

async function warm(kind: "item" | "place"): Promise<void> {
  if (started.has(kind)) return;
  started.add(kind);
  const { items, places } = await siteData();
  const ids = kind === "item" ? items.map((i) => i.id) : places.map((p) => p.id);
  for (const id of ids) for (const lang of LANGS) (kind === "item" ? itemPng(id, lang) : placePng(id, lang)).catch(() => {});
}

export async function itemCardResponse(id: string, lang: Lang): Promise<Response> {
  await warm("item");
  return new Response(new Uint8Array(await itemPng(id, lang)), { headers: { "Content-Type": "image/png" } });
}

export async function placeCardResponse(id: string, lang: Lang): Promise<Response> {
  await warm("place");
  return new Response(new Uint8Array(await placePng(id, lang)), { headers: { "Content-Type": "image/jpeg" } });
}
