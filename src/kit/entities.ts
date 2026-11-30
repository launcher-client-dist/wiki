/**
 * Made-up entities for tests and the component gallery. None of this is game data: names, numbers and relations
 * are invented to exercise every link state, hover card and reverse reference.
 */
import type { Entity } from "../lib/entities/types.ts";
import { pixelIcon } from "./pixel-icon.ts";

const blade = pixelIcon(
  [
    "..........ww",
    ".........wsw",
    "........wsw.",
    ".......wsw..",
    "......wsw...",
    ".k...wsw....",
    "..k.wsw.....",
    "...kbw......",
    "...bk.......",
    "..b..k......",
    ".b..........",
    "b...........",
  ],
  { w: "#e8eefc", s: "#9fb0d8", k: "#c7a23a", b: "#6b4a2b" },
);
const potion = pixelIcon(
  [
    "....cc....",
    "....ww....",
    "....ww....",
    "...wrrw...",
    "..wrrrrw..",
    ".wrrhrrrw.",
    ".wrrrrrrw.",
    ".wrrrrrrw.",
    "..wrrrrw..",
    "...wwww...",
  ],
  { c: "#8a5a2b", w: "#cfe3ff", r: "#e0484f", h: "#ffb3b8" },
);
const ore = pixelIcon(
  [
    "...gggg...",
    "..gssggg..",
    ".gsyysggg.",
    ".gsyyggsg.",
    "ggggggsyg.",
    "gsyggggyg.",
    "gssggsggg.",
    ".ggggggg..",
  ],
  { g: "#5b6477", s: "#8e98ad", y: "#7fd2ff" },
);
const slime = pixelIcon(
  [
    "....gggg....",
    "..gglllggg..",
    ".gllggggggg.",
    "gglgwwggwwgg",
    "ggggwkggwkgg",
    "gggggggggggg",
    "ggggg..ggggg",
    ".gggggggggg.",
  ],
  { g: "#4fbf2f", l: "#9be86d", w: "#ffffff", k: "#0b0f1c" },
);

export const FIXTURE_ENTITIES: Entity[] = [
  {
    ref: "item:example-blade",
    name: { pt: "Lâmina de Exemplo", en: "Example Blade", es: "Example Blade", zh: "Example Blade" },
    slug: { pt: "lamina-de-exemplo", en: "example-blade", es: "example-blade", zh: "example-blade" },
    icon: blade,
    summary: { pt: "Uma arma inventada para mostrar como os itens aparecem na wiki.", en: "A made-up weapon that shows how items look on the wiki.", es: "A made-up weapon that shows how items look on the wiki.", zh: "A made-up weapon that shows how items look on the wiki." },
    facts: [
      { label: { pt: "Dano", en: "Damage", es: "Damage", zh: "Damage" }, value: "12" },
      { label: { pt: "Peso", en: "Weight", es: "Weight", zh: "Weight" }, value: "4,5 oz" },
    ],
    relations: [{ type: "madeFrom", to: "item:sample-ore", amount: [3, 3] }],
  },
  {
    ref: "item:sample-potion",
    name: { pt: "Poção de Amostra", en: "Sample Potion", es: "Sample Potion", zh: "Sample Potion" },
    slug: { pt: "pocao-de-amostra", en: "sample-potion", es: "sample-potion", zh: "sample-potion" },
    icon: potion,
    summary: { pt: "Um consumível de exemplo.", en: "A sample consumable.", es: "A sample consumable.", zh: "A sample consumable." },
    facts: [{ label: { pt: "Cura", en: "Heals", es: "Heals", zh: "Heals" }, value: "40" }],
  },
  {
    ref: "item:sample-ore",
    name: { pt: "Minério de Amostra", en: "Sample Ore", es: "Sample Ore", zh: "Sample Ore" },
    slug: { pt: "minerio-de-amostra", en: "sample-ore", es: "sample-ore", zh: "sample-ore" },
    icon: ore,
    summary: { pt: "Um material de exemplo, usado em receitas de exemplo.", en: "A sample material, used in sample recipes.", es: "A sample material, used in sample recipes.", zh: "A sample material, used in sample recipes." },
  },
  {
    ref: "monster:test-slime",
    name: { pt: "Gosma de Teste", en: "Test Slime", es: "Test Slime", zh: "Test Slime" },
    slug: { pt: "gosma-de-teste", en: "test-slime", es: "test-slime", zh: "test-slime" },
    icon: slime,
    summary: { pt: "Um monstro inventado para testes.", en: "A monster made up for tests.", es: "A monster made up for tests.", zh: "A monster made up for tests." },
    facts: [
      { label: { pt: "Vida", en: "Health", es: "Health", zh: "Health" }, value: "300" },
      { label: { pt: "Exp", en: "Exp", es: "Exp", zh: "Exp" }, value: "120" },
    ],
    relations: [
      { type: "drops", to: "item:sample-ore", tier: "comum", amount: [1, 3] },
      { type: "drops", to: "item:example-blade", tier: "muito-raro", amount: [1, 1] },
      { type: "drops", to: "item:sample-potion", tier: "incomum", amount: [1, 1] },
    ],
  },
  {
    ref: "monster:practice-golem",
    name: { pt: "Golem de Treino", en: "Practice Golem", es: "Practice Golem", zh: "Practice Golem" },
    slug: { pt: "golem-de-treino", en: "practice-golem", es: "practice-golem", zh: "practice-golem" },
    summary: { pt: "Outro monstro inventado, sem ícone, para mostrar o espaço reservado.", en: "Another made-up monster, without an icon, to show the placeholder.", es: "Another made-up monster, without an icon, to show the placeholder.", zh: "Another made-up monster, without an icon, to show the placeholder." },
    facts: [{ label: { pt: "Vida", en: "Health", es: "Health", zh: "Health" }, value: "1.200" }],
    relations: [{ type: "drops", to: "item:sample-ore", tier: "sempre", amount: [2, 5] }],
  },
  {
    ref: "npc:sample-merchant",
    name: { pt: "Mercador de Exemplo", en: "Sample Merchant", es: "Sample Merchant", zh: "Sample Merchant" },
    slug: { pt: "mercador-de-exemplo", en: "sample-merchant", es: "sample-merchant", zh: "sample-merchant" },
    summary: { pt: "Um vendedor inventado.", en: "A made-up vendor.", es: "A made-up vendor.", zh: "A made-up vendor." },
    relations: [
      { type: "sells", to: "item:sample-potion", price: 25 },
      { type: "buys", to: "item:sample-ore", price: 8 },
    ],
  },
  {
    ref: "place:sample-valley",
    name: { pt: "Vale de Exemplo", en: "Sample Valley", es: "Sample Valley", zh: "Sample Valley" },
    slug: { pt: "vale-de-exemplo", en: "sample-valley", es: "sample-valley", zh: "sample-valley" },
    summary: { pt: "Um lugar inventado.", en: "A made-up place.", es: "A made-up place.", zh: "A made-up place." },
  },
];
