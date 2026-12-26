import energy from '@/data/label-energy.json';

/** 品牌公布的热量（kcal/kg）。没有公布就没有，不用营养值估算：标签写的是最低值，高脂湿粮会低估三成以上。 */
const DATA = energy as Record<string, { kcal_per_kg: number; source: string }>;
export const labelEnergy = (id: string) => DATA[id] ?? null;

/** 名称里只写了一个重量、又不是组合装时才采用；「80g x 24」「400g/2kg/4kg」这类不猜。 */
export function packGrams(p: { weight_g: number | null; name_en: string }): number | null {
  if (p.weight_g) return p.weight_g;
  const all = [...p.name_en.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g)\b/gi)];
  if (all.length !== 1 || /\d\s*(kg|g)?\s*[x×*]\s*\d|\b(x|pack|packs|pcs|twin|box|carton|free|repack)\b|\d\s*\/\s*\d/i.test(p.name_en)) return null;
  const grams = Number(all[0][1]) * (all[0][2].toLowerCase() === 'kg' ? 1000 : 1);
  return grams >= 40 && grams <= 25000 ? grams : null;
}

/** FEDIAF 2025 成猫每日热量：室内或已绝育 75、活动量正常 100 kcal/kg^0.67。 */
export const dailyKcal = (catKg: number) => ({ low: 75 * catKg ** 0.67, high: 100 * catKg ** 0.67 });

export interface FeedingCost { grams: [number, number]; day: [number, number]; month: [number, number]; packDays: [number, number] }
export function feedingCost(catKg: number, kcalPerKg: number, price: number, packGrams: number): FeedingCost | null {
  if (!(catKg > 0 && kcalPerKg >= 200 && kcalPerKg <= 7000 && price > 0 && packGrams > 0)) return null;
  const need = dailyKcal(catKg);
  const grams: [number, number] = [need.low / kcalPerKg * 1000, need.high / kcalPerKg * 1000];
  const day = grams.map(g => g / packGrams * price) as [number, number];
  return { grams, day, month: [day[0] * 30, day[1] * 30], packDays: [packGrams / grams[1], packGrams / grams[0]] };
}
