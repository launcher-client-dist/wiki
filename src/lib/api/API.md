# The wiki's JSON API (v1)

Static JSON files built with the site and served next to it (no server): `https://wiki.opengea.tech/api/v1/...`.
They hold only what the public pages show, from the same data and filters (`src/lib/api/v1.ts`): nothing a page puts
behind a spoiler, no drop rates or odds of any kind (a drop carries its tier only), no internal game ids.

**Stable URLs: v1 only grows.** Fields and kinds may be added; none is renamed, retyped or removed. A field that has
nothing to show is left out (no `null`s, no empty lists), so read every field as optional.

## Endpoints

| URL | What |
|---|---|
| `/api/v1/index.json` | the build, the languages, the kinds and how many of each |
| `/api/v1/{lang}/search.json` | one row per page, for search (`lang`: `pt`, `en`, `es`, `zh`) |
| `/api/v1/{lang}/{kind}/{slug}.json` | one entity: what its page shows |

`kind`: `monster`, `item`, `npc`, `place`, `house`, `quest`, `spell`, `hunt`, `guide`. `slug` is the page's own slug in
that language (the last part of its URL), so `https://wiki.opengea.tech/pt/monstros/lobo-alfa/` is
`/api/v1/pt/monster/lobo-alfa.json`.

## index.json

```json
{"schema": 1, "version": {"built": "2026-12-15T17:20:00Z", "commit": "<sha>"}, "site": "https://wiki.opengea.tech/",
 "languages": ["pt", "en", "es", "zh"], "kinds": ["monster", "item", "..."], "counts": {"monster": 103, "item": 522, "...": 0},
 "endpoints": {"index": "/api/v1/index.json", "search": "/api/v1/{lang}/search.json", "entity": "/api/v1/{lang}/{kind}/{slug}.json"}}
```

## search.json

`{"v": 1, "lang": "pt", "built": "...", "rows": [...]}`, one row per page, with short keys:

| key | meaning |
|---|---|
| `k` | kind (above), or `section` for a list page or tool (the monster list, the map, the houses, the recipes) |
| `id` | the wiki's language-neutral id, the one its URLs and list filters use (`?m=alpha-wolf`); none for spells and guides (their pages show none); a section: its name |
| `s` | the slug in this language: the entity file is `/api/v1/{lang}/{k}/{s}.json` (not for `section`) |
| `n` | the title the page shows |
| `a` | other names: the other languages' names, the page's reading aid, accents stripped, apostrophes and dashes dropped |
| `d` | one line about it |
| `u` | the page (absolute URL) |
| `i` | an icon or picture (absolute URL) |

Item and monster titles are the game's own English names on every language's page (the game doesn't translate them):
match `a` too, which holds the translations.

```json
{"k": "monster", "id": "alpha-wolf", "s": "lobo-alfa", "n": "Alpha Wolf", "a": ["Lobo Alfa", "头狼"],
 "d": "Alpha Wolf (Lobo Alfa) em Opengea: nível sugerido 48–68, 5.500 de vida, 5.500 de experiência, 10 drops. ...",
 "u": "https://wiki.opengea.tech/pt/monstros/lobo-alfa/", "i": "https://wiki.opengea.tech/icons/monsters/alpha-wolf.png"}
```

## Entity files

Every file starts with the same fields:

| field | meaning |
|---|---|
| `v` | schema version (1) |
| `kind`, `id`, `slug`, `lang` | as in search.json |
| `url` | the page |
| `name` | the title the page shows; `aid` the reading aid under it (a translation) |
| `names` | the name in every language (`{pt, en, es, zh}`) |
| `summary` | one line (left out when it is the same as `text`); `icon` and `image` (absolute URLs) when it has them |

A link to another entity is `{kind, slug, name, url}` (`slug` and `url` are null for something with no page, shown by
name only). A spot is `{town, townPage?, near?, place?, underground?, map}`: `place` is the page of `near` when it is
not the town's own, `map` opens the wiki's map there.

Then, by kind (each field only when the page shows it):

- **monster**: `boss`, `family {key, name}`, `how` (spawn, timed, placed, lever, travel, summon), `summonedBy`, `level
  {min, max}` (suggested), `stats` (health, exp, damage, armor, defense, magic, attackSpeed, moveSpeed, range),
  `respawnSeconds`, `expPerHealth`, `lootValue` (gold, rounded), `windows` (a timed boss: `gameHours [from, to)`,
  `places`, `oneOf`: one of these spots each time, `invasion`), `spells` (`name`, `spell` link when players learn it
  too, `kind`, `damage`, `heal`, `debuff`, `buff`, `push`, `everySeconds`), `behaviour`, `drops` (`item`, `tier`,
  `tierName`, `amount [min, max]`, `quality`, `unique`), `places` (spots with `spawnPoints`), `appears` (placed, by a
  lever, by travel), `hunts`, `versions`, `variants`, `mentionedIn`.
- **item**: `text` (the game's), `category {key, name}`, `type`, `slots`, `armourClass`, `twoHanded`, `stats`,
  `classStats`, `states` (an item that changes when equipped), `versions`, `qualities` (by rarity), `effect` (potion,
  food, drink and resist seconds, lifetime), `weight`, `stack`, `bagSlots`, `sellValue`; `sources` (`drops` with tiers,
  `shops`, `recipes`, `map` spots, `conjured`, `leftover`, `world`: true when it has a way to get it the wiki doesn't
  name, `fished`: the fishing guide); `uses` (`buyers`, `recipes`, `leavesEmpty`, `runeFits`, `runeSpells`, `runes`,
  `teaches`, `forgeable`, `ingotFor`); `mentionedIn`. A group page (the spellbook colours, the chess pieces):
  `group: true` and `members`.
- **npc**: `title` (the game's description), `job`, `shifts` (`where`, `gameHours` or none for always,
  `restockGameHour`, `sells`, `buys`, `services`, `conversation`), `afterQuestShifts` (true: more after a quest),
  `conversation` (`kind`, `keys` the words to type, `text`), `near`, `guides`. A quest-only NPC: `questOnly: true`
  and nothing else (its page keeps the rest behind a spoiler).
- **place**: `placeKind` (town or place), `mapNames`, `region`, `map`, `floors` (`s` the surface), `underground`,
  `level`, `npcs`, `services`, `items` (on the ground), `fishing`, `monsters`, `bosses`, `hunts`, `entrances` (`kind`,
  `dir` out or in, `other` place, `n`, `map`, `gated`, `oneWay`), `inner`, `places` (a town's region), `near`, `guides`.
- **house**: `description`, `town`, `at`, `sizeTiles`, `storeys`, `rent` (the gold on its sign this update),
  `guildHall`, `parent`, `rooms`, `map`, `nearby` (services by steps walked), `guides`.
- **quest**: `starts` (NPCs), `startWhere`, `region`, `level`, `steps` (`n`, `name`, `anchor` on the page, `text` the
  game's quest log, or `hidden: true` when it would give a secret away; `npcs`, `where`, `goTo`, `handIn`, `key`),
  `rewards`, `guides`.
- **spell**: `text`, `school`, `tab`, `mana {n, step?, min?, minAt?}`, `cooldownSeconds`, `formula`, `buff`, `needs`,
  `reach`, `area`, `self`, `books`, `casters`, `runes`, `items`, `traits` (`name`, `text` with every rank's number,
  `trait` the link to its page), `guides`.
- **hunt**: `place`, `region`, `floors`, `underground`, `level`, `spawnPoints`, `map`, `monsters`, `measured`, `ranks`
  (per level band: `xp`, `gold`, `danger`, each 1 to 5 against the band's other hunts), `mix` (1 almost always solo ..
  5 almost always in a group), `classes`, `measuredDays`, `entrances`.
- **guide**: `title`, `updated`, `checkedOnClient`, `hub`, `topics`, `related`.
- **trait** (the live tree: the Season's): `id` is the game's own name for it (the builder's links use it), `text` (the
  game's, with every rank's number), `branch`, `seasonal` (only the Season's tree has it), `maxRank`, `ranks` (`rank`,
  `value` what {0} shows, null when the game has none yet, `text` the game's text at that rank, `needs`: slots, each
  `{oneOf, traits: [{trait, rank}]}`, every slot needed, any one trait of a `oneOf` slot enough), `info` (the trait's "?"
  button), `excludes` (traits it can't be held with), `opens` (traits that need it), `spells` (named by its text),
  `builder` (the build builder, /builder/, with it picked), `guides`.

## Example

`/api/v1/en/item/broadsword.json` (shortened):

```json
{"v": 1, "kind": "item", "id": "broadsword", "slug": "broadsword", "lang": "en", "url": "https://wiki.opengea.tech/en/items/broadsword/",
 "name": "Broadsword", "names": {"pt": "Espadão", "en": "Broadsword", "es": "Espada Ancha", "zh": "阔剑"},
 "summary": "Broadsword in Opengea: large weapons, Damage +27, Range +17, Defense +5. Dropped by 3 monsters, sold by 2 NPCs.",
 "icon": "https://wiki.opengea.tech/icons/items/3.png", "category": {"key": "weapon", "name": "Weapons"}, "type": "Large Weapons",
 "slots": ["hands"], "stats": {"attackSpeed": -3, "damage": 27, "defense": 5, "range": 17}, "weight": 75, "sellValue": 50,
 "sources": {"drops": [{"monster": {"kind": "monster", "slug": "alpha-wolf", "name": "Alpha Wolf", "url": "https://wiki.opengea.tech/en/monsters/alpha-wolf/"},
   "tier": "comum", "tierName": "Common", "amount": [1, 1], "quality": true}]}}
```

`tier` is one of `sempre`, `comum`, `incomum`, `raro`, `muito-raro` (always .. very rare); `tierName` is its word in the
file's language.
