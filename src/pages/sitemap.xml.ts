/**
 * sitemap.xml: every indexable page with its twin in the other language (xhtml:link alternates), so the pairs hold
 * even where the two languages' slugs differ. Built from the route table and the registry, like the pages.
 */
import type { APIRoute } from "astro";
import { DEFAULT_LANG, HREFLANG, LANGS, type Lang } from "../lib/i18n.ts";
import { absoluteUrl, alternatesBy, builderPath, homeAlternates, sectionAlternates, SHIPPED_KINDS, type Alternates } from "../lib/routes.ts";
import { mapPath } from "../lib/map/links.ts";
import { recipesPath } from "../lib/recipes/data.ts";
import { housesPath } from "../lib/houses/data.ts";
import { ITEMS, siteData } from "../lib/site-registry.ts";

export const GET: APIRoute = async () => {
  const { registry, guides, items, monsters, npcs, places, houses, hunts, quests, spells, traits } = await siteData();
  const pages: { alternates: Alternates; lastmod?: string }[] = [{ alternates: homeAlternates() }];
  for (const kind of SHIPPED_KINDS) pages.push({ alternates: sectionAlternates(kind) });
  pages.push({ alternates: alternatesBy(mapPath) });
  pages.push({ alternates: alternatesBy(recipesPath) });
  pages.push({ alternates: alternatesBy(housesPath) });
  pages.push({ alternates: alternatesBy(builderPath) });
  const seen = new Set<string>();
  for (const g of guides) {
    if (seen.has(g.ref)) continue;
    seen.add(g.ref);
    const alternates = Object.fromEntries(LANGS.map((l) => [l, registry.url(g.ref, l)!])) as Record<Lang, string>;
    const updated = LANGS.map((l) => g.twins[l].data.updated.getTime()).reduce((a, b) => Math.max(a, b));
    pages.push({ alternates, lastmod: new Date(updated).toISOString().slice(0, 10) });
  }
  for (const item of items) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(`item:${item.id}`, l)!])) as Record<Lang, string> });
  }
  for (const g of ITEMS.groups) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(`item:${g.id}`, l)!])) as Record<Lang, string> });
  }
  for (const m of monsters) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(`monster:${m.id}`, l)!])) as Record<Lang, string> });
  }
  for (const n of npcs) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(n.ref, l)!])) as Record<Lang, string> });
  }
  for (const p of [...places, ...houses]) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(p.ref, l)!])) as Record<Lang, string> });
  }
  for (const h of hunts) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(h.ref, l)!])) as Record<Lang, string> });
  }
  for (const q of quests) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(q.ref, l)!])) as Record<Lang, string> });
  }
  for (const sp of spells) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(sp.ref, l)!])) as Record<Lang, string> });
  }
  for (const tr of traits) {
    pages.push({ alternates: Object.fromEntries(LANGS.map((l) => [l, registry.url(`trait:${tr.id}`, l)!])) as Record<Lang, string> });
  }
  const urls = pages.flatMap((p) => LANGS.map((lang) => {
    const links = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${HREFLANG[l]}" href="${absoluteUrl(p.alternates[l])}"/>`).join("\n");
    const xdefault = `    <xhtml:link rel="alternate" hreflang="x-default" href="${absoluteUrl(p.alternates[DEFAULT_LANG])}"/>`;
    const lastmod = p.lastmod ? `\n    <lastmod>${p.lastmod}</lastmod>` : "";
    return `  <url>\n    <loc>${absoluteUrl(p.alternates[lang])}</loc>${lastmod}\n${links}\n${xdefault}\n  </url>`;
  }));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
