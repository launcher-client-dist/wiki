/** /api/v1/index.json: the build (time and commit), the languages, the kinds and their counts (src/lib/api/v1.ts). */
import type { APIRoute } from "astro";
import { indexFile } from "../../../lib/api/v1.ts";

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await indexFile()), { headers: { "Content-Type": "application/json; charset=utf-8" } });
