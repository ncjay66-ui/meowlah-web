import { isAnimal, parseIngredients, type Ingredient } from './ingredients';

export interface LabelNumbers { protein: number; fat: number; moisture: number; ash: number | null; fiber: number | null }
/** AAFCO 猫粮最低标准（干物质 %），与后端 config.json 的参考值一致；幼猫蛋白质为 30%。 */
export const AAFCO = { protein: 26, proteinGrowth: 30, fat: 9 };

/** 去掉水分后各占多少。rest = 碳水；标签没写灰分时，碳水和灰分分不开，只能给合计。 */
export function dryMatter(n: LabelNumbers) {
  const dm = 100 - n.moisture;
  if (dm <= 0) return null;
  const of = (v: number) => v / dm * 100;
  const protein = of(n.protein), fat = of(n.fat), fiber = n.fiber == null ? null : of(n.fiber), ash = n.ash == null ? null : of(n.ash);
  const rest = 100 - protein - fat - (fiber ?? 0) - (ash ?? 0);
  return { protein, fat, fiber, ash, rest: rest < 0 ? null : rest, restIncludes: [...(n.ash == null ? ['ash' as const] : []), ...(n.fiber == null ? ['fiber' as const] : [])] };
}

/** 前五种（不算水）里有几种来自动物。标签按重量由多到少排列。 */
export function firstFive(ingredients: Ingredient[]) {
  const top = ingredients.filter(i => i.kind !== 'water').slice(0, 5);
  return { total: top.length, animal: top.filter(isAnimal).length, first: top[0] ?? null, unnamed: ingredients.filter(i => i.kind === 'unnamed'), percent: ingredients.slice(0, 5).some(i => i.percent != null) };
}

export { parseIngredients };
