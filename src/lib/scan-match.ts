import type { Product } from './api';
import { catalogueProducts, imageHeldOutProducts, isCatSupply } from './catalogue';
import { hasPublishedScore, merchantLink } from './shopping';

/** 客人核对后的标签资料（字段与后端 scan_api.LabelData 一致）。 */
export interface ScanLabel {
  brand: string; product_name: string;
  category: 'wet' | 'dry' | 'freeze_dried' | 'treat';
  food_purpose: 'complete' | 'complementary';
  is_prescription: boolean; weight_g: number | null; ingredients: string;
  protein: number; fat: number; moisture: number;
  ash: number | null; fiber: number | null; calcium: number | null; phosphorus: number | null;
  kcal_per_kg: number | null;
}

const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
// 几乎每款都有的词，不能当作「同一款」的依据
const GENERIC = new Set('cat cats food makanan kucing dry wet adult complete recipe formula with and in the for of flavour flavor kg g pack can pouch premium super x basah kering'.split(' '));
const compact = (s: string) => words(s).join('');

/**
 * 找出可能是同一款的产品，由客人自己确认 —— 口味和包装太像，程序不替客人下结论。
 * 品牌必须对得上，再按口味词的重合程度排，重量相同的优先。
 */
export function findCandidates(brand: string, name: string, weight: number | null, extra: Product[] = []): Product[] {
  const b = compact(brand);
  if (b.length < 3) return [];
  const brandWords = new Set(words(brand));
  const want = new Set(words(name).filter(t => !GENERIC.has(t) && !brandWords.has(t) && !/^\d/.test(t)));
  const seen = new Set<string>();
  return [...catalogueProducts, ...imageHeldOutProducts, ...extra]
    .filter(p => !isCatSupply(p) && !seen.has(p.id) && !!seen.add(p.id))
    .filter(p => compact(p.brand) === b || compact(p.name_en).includes(b))
    .map(p => {
      const have = new Set(words(p.name_en));
      const hits = [...want].filter(t => have.has(t)).length;
      return { p, hits, sameWeight: !!weight && p.weight_g === weight, scored: hasPublishedScore(p) };
    })
    .filter(x => x.hits > 0 || want.size === 0)
    .sort((x, y) => y.hits - x.hits || Number(y.sameWeight) - Number(x.sameWeight) || Number(y.scored) - Number(x.scored))
    .slice(0, 4).map(x => x.p);
}

export function lifeStageOf(text: string): 'kitten' | 'senior' | 'adult' {
  if (/\b(kittens?|mother|babycat|anak kucing)\b/i.test(text)) return 'kitten';
  if (/\b(senior|mature|7\+|11\+)/i.test(text)) return 'senior';
  return 'adult';
}

/**
 * 同类推荐：同品类、同用途、同年龄段、有正式评分（B 以上）、买得到。
 * 只按评分排，同分时每 100g 便宜的在前；不看佣金。每个品牌最多一款。
 */
export function recommend(label: Pick<ScanLabel, 'category' | 'food_purpose' | 'product_name'>, score: number | null, exclude: string[] = []): Product[] {
  const stage = lifeStageOf(label.product_name);
  const unit = (p: Product) => p.price_myr && p.weight_g ? p.price_myr / p.weight_g : Infinity;
  const brands = new Set<string>();
  return catalogueProducts
    .filter(p => !exclude.includes(p.id) && p.category === label.category && p.food_purpose === label.food_purpose && !p.is_prescription &&
      hasPublishedScore(p) && ['S', 'A', 'B'].includes(p.grade!) && (score == null || p.final_score! > score) &&
      lifeStageOf(p.name_en) === stage && !!(merchantLink(p, 'shopee')?.affiliate || merchantLink(p, 'lazada')?.affiliate))
    .sort((a, b) => b.final_score! - a.final_score! || (unit(a) === unit(b) ? 0 : unit(a) - unit(b)))
    .filter(p => { const b = compact(p.brand); return !brands.has(b) && !!brands.add(b); })
    .slice(0, 3);
}

/** Gemini 免费版不得提供给欧洲经济区、瑞士和英国的用户；按设备时区判断。 */
export function scanAllowedIn(timeZone: string | undefined): boolean {
  return !/^(Europe\/(?!Moscow|Istanbul|Minsk|Kaliningrad|Samara|Volgograd|Saratov|Astrakhan|Ulyanovsk|Kirov)|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe|Faeroe)|Arctic\/|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|GB$|Eire$|Iceland$|Portugal$|Poland$|WET$|CET$|MET$|EET$)/.test(timeZone ?? '');
}
