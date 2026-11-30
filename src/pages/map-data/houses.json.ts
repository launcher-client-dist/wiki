/**
 * The houses' tiles for the wiki map's "h" deep link (/map-data/houses.json): {house id: {floor: [[x, z], ...]}}, from
 * src/data/map/houses.json (written by the private map tool from the House pages' plans).
 */
import type { APIRoute } from "astro";
import cells from "../../data/map/houses.json" with { type: "json" };

export const GET: APIRoute = () =>
  new Response(JSON.stringify(cells), { headers: { "Content-Type": "application/json; charset=utf-8" } });
