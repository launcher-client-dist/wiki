/** /api/v1/<lang>/<kind>/<slug>.json: one entity, what its page shows (src/lib/api/v1.ts). */
import type { APIRoute } from "astro";
import { entityFile, entityPaths, type ApiKind } from "../../../../../lib/api/v1.ts";
import type { Lang } from "../../../../../lib/i18n.ts";

export const getStaticPaths = entityPaths;

export const GET: APIRoute = async ({ params, props }) => {
  const { ref, group } = props as { ref: string; group: boolean };
  const body = await entityFile(params.kind as ApiKind, ref, params.lang as Lang, group);
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json; charset=utf-8" } });
};
