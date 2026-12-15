/** /api/v1/<lang>/search.json: one row per page, for search (src/lib/api/v1.ts; the keys in API.md). */
import type { APIRoute } from "astro";
import { searchFile } from "../../../../lib/api/v1.ts";
import { LANGS, type Lang } from "../../../../lib/i18n.ts";

export function getStaticPaths() {
  return LANGS.map((lang) => ({ params: { lang } }));
}

export const GET: APIRoute = async ({ params }) =>
  new Response(JSON.stringify(await searchFile(params.lang as Lang)), { headers: { "Content-Type": "application/json; charset=utf-8" } });
