/** Each item's social card in the other languages (src/lib/og/item-card.ts): /og/<lang>/items/<English slug>.png. */
import type { APIRoute, GetStaticPaths } from "astro";
import type { Lang } from "../../../../lib/i18n.ts";
import { ITEMS } from "../../../../lib/site-registry.ts";
import { PREFIXED_LANGS } from "../../../../lib/og/common.ts";
import { itemCardResponse } from "../../../../lib/og/routes.ts";

export const getStaticPaths: GetStaticPaths = () =>
  PREFIXED_LANGS.flatMap((lang) => ITEMS.items.map((item) => ({ params: { lang, slug: item.slug.en }, props: { id: item.id } })));

export const GET: APIRoute = ({ props, params }) => itemCardResponse((props as { id: string }).id, params.lang as Lang);
