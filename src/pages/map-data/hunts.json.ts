/**
 * The hunts' spawn cells for the wiki map's "u" deep link (/map-data/hunts.json): {hunt id: {floor: [[x, z], ...]}},
 * from src/data/map/hunts.json (written by the private export with the Hunt pages).
 */
import type { APIRoute } from "astro";
import cells from "../../data/map/hunts.json" with { type: "json" };

export const GET: APIRoute = () =>
  new Response(JSON.stringify(cells), { headers: { "Content-Type": "application/json; charset=utf-8" } });
