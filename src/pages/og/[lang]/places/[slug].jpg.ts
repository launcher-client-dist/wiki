/** Each place's social card in the other languages (src/lib/og/place-card.ts): /og/<lang>/places/<English slug>.jpg. */
import type { APIRoute, GetStaticPaths } from "astro";
import type { Lang } from "../../../../lib/i18n.ts";
import { PLACES, STUB_BY_REF } from "../../../../lib/site-registry.ts";
import { PREFIXED_LANGS } from "../../../../lib/og/common.ts";
import { placeCardResponse } from "../../../../lib/og/routes.ts";

export const getStaticPaths: GetStaticPaths = () =>
  PREFIXED_LANGS.flatMap((lang) => PLACES.map((p) => ({ params: { lang, slug: STUB_BY_REF.get(p.ref)!.slug.en }, props: { id: p.id } })));

export const GET: APIRoute = ({ props, params }) => placeCardResponse((props as { id: string }).id, params.lang as Lang);
