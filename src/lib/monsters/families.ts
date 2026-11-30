/**
 * A monster family's name on the page. The family is a word of the monsters' English names (the export's rule:
 * "Swamp Troll" -> Troll), so pt, en and es show it as it is; a language listed here names it in its own words
 * (zh: the Chinese tables' glossary). A family the table doesn't know shows the English word.
 */
import type { Lang } from "../i18n.ts";

const NAMES: Partial<Record<Lang, Record<string, string>>> = {
  zh: {
    Amphitere: "翼蛇", Bandit: "强盗", Bear: "熊", Conquest: "征服", Goblin: "哥布林", Lintwurm: "林特蠕虫", Minotaur: "牛头怪",
    Mireling: "泥沼妖人", Occultist: "秘教徒", Orc: "兽人", Pestilence: "瘟疫", Sheep: "羊", Skal: "斯卡尔", Spider: "蜘蛛",
    Sunskin: "日肤", Tomb: "墓穴", Troll: "巨魔", Wolf: "狼",
  },
};

export function familyName(family: string, lang: Lang): string {
  return NAMES[lang]?.[family] ?? family;
}
