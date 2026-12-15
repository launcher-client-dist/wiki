/** Each item's social card in English (src/lib/og/item-card.ts), at the address the first item cards had. */
import type { APIRoute, GetStaticPaths } from "astro";
import { ITEMS } from "../../../lib/site-registry.ts";
import { itemCardResponse } from "../../../lib/og/routes.ts";

export const getStaticPaths: GetStaticPaths = () => ITEMS.items.map((item) => ({ params: { slug: item.slug.en }, props: { id: item.id } }));

export const GET: APIRoute = ({ props }) => itemCardResponse((props as { id: string }).id, "en");
