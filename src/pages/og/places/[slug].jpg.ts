/** Each place's social card in English (src/lib/og/place-card.ts): /og/places/<English slug>.jpg. */
import type { APIRoute, GetStaticPaths } from "astro";
import { PLACES, STUB_BY_REF } from "../../../lib/site-registry.ts";
import { placeCardResponse } from "../../../lib/og/routes.ts";

export const getStaticPaths: GetStaticPaths = () => PLACES.map((p) => ({ params: { slug: STUB_BY_REF.get(p.ref)!.slug.en }, props: { id: p.id } }));

export const GET: APIRoute = ({ props }) => placeCardResponse((props as { id: string }).id, "en");
