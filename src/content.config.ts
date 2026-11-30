import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * Guides: one MDX file per language, in src/content/guides/<lang>/<slug>.mdx. The two languages of a guide share
 * `key` (the entity id: guide:<key>); the file name is the URL slug in that language.
 */
const guides = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/guides" }),
  schema: z.object({
    key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    /** At least 2 characters: a short rule's name ("Fé", "PvP"; 信仰 in Chinese). */
    title: z.string().min(2).max(70),
    /** The meta description and search excerpt: never spoiler text. */
    description: z.string().min(50).max(160),
    updated: z.coerce.date(),
    /** Lower comes first in lists. */
    order: z.number().int().default(100),
    /** Other entities to suggest at the end ("guide:glossary"). */
    related: z.array(z.string()).default([]),
    /** A topic page of a hub guide (shape B): the hub's key ("first-steps"). It sits under the hub in the crumbs and
     *  is listed on the hub's cards, not on the guides list. */
    hub: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    /** The guide's game icon on the guides list and its hub card: an entity ref ("item:small-skull") or a UI icon name
     *  ("xp"). Without it, the guide emblem. */
    icon: z.string().optional(),
    /** The game client version the page was checked on ("0.2.10"), shown under the title. */
    checked: z.string().regex(/^\d+\.\d+\.\d+$/).optional(),
  }),
});

/**
 * Any later content collection (builds, classes, places...) follows the same shape and convention (`key`, `title`,
 * `description`, `related`, <lang>/<slug>.mdx) and is named in site-registry.ts CONTENT_KINDS: its entries become
 * entities, and every entity their MDX links to shows them in its "where it appears" area, with no change there.
 */
const contentSchema = z.object({
  key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(3).max(70),
  description: z.string().min(50).max(160),
  updated: z.coerce.date(),
  related: z.array(z.string()).default([]),
});

/** With WIKI_KIT=1 (the gallery and the wiring checks): a made-up "builds" collection that links to real items. */
const kit = process.env.WIKI_KIT === "1"
  ? { builds: defineCollection({ loader: glob({ pattern: "**/*.mdx", base: "./src/kit/content/builds" }), schema: contentSchema }) }
  : {};

export const collections = { guides, ...kit };
