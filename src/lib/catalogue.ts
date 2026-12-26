import library from '@/data/product-library.json';
import type { Product, ProductFilters } from './api';
import { withCheckedPrice } from './prices';
import { malaysiaProducts, type MalaysiaProduct, halalStatus, marketReview } from './malaysia';
import type { Lang } from './language';
import { hasPublishedScore, merchantLink } from './shopping';

export const isCatSupply = (p: Product) => ['toys','litter','litter_box','scratchers','carrier'].includes(p.category);
const hasAffiliateOffer = (p: Product) => !!(merchantLink(p, 'shopee')?.affiliate || merchantLink(p, 'lazada')?.affiliate);
const libraryById = new Map((library as Product[]).map(p => [p.id, p]));
/** 目录里 image_url 为 null = 人工看过、原图和产品对不上。详情页不能再退回数据库里的旧图。 */
export const hasRejectedImage = (id: string) => libraryById.has(id) && !libraryById.get(id)!.image_url;
/** 精选商品的标签资料来自数据库里的哪个产品：同一配方、不同包装的共用一份标签（same_label_as）。 */
export function labelSourceId(p: MalaysiaProduct): string | null {
  return p.same_label_as ?? (/^[0-9a-f-]{36}$/.test(p.id) ? p.id : null);
}
/** 精选商品是人工维护的静态数据，不含最新评分；评分字段一律以 sync-scores 同步来的为准。 */
function withSyncedScore(p: MalaysiaProduct): Product {
  const l = libraryById.get(labelSourceId(p) ?? p.id);
  return l ? { ...p, final_score: l.final_score, grade: l.grade, score_status: l.score_status, score_version: l.score_version } : p;
}
export const catalogueProducts: Product[] = [...malaysiaProducts.map(withSyncedScore), ...(library as Product[]).filter(p => !malaysiaProducts.some(m => m.id === p.id)).map(withCheckedPrice)]
  .filter((p,index,items)=>items.findIndex(other=>other.id===p.id)===index)
  .filter(p => !!p.image_url && hasAffiliateOffer(p) && marketReview(p.id)?.availability !== 'out_of_stock_observed');
/**
 * 有评分的排前面。湿粮、干粮、冻干、零食的等级不能互相比较，
 * 所以只在各组内按分数排，再按名次轮流取（各组第 1、各组第 2……），不跨组比分。
 * 没评分的保持原顺序。
 */
function scoredFirst(items: Product[]): Product[] {
  const group = (p: Product) => p.food_purpose === 'complementary' ? 'z_treat' : p.category;
  const groups = new Map<string, Product[]>();
  for (const p of items) if (hasPublishedScore(p)) groups.set(group(p), [...(groups.get(group(p)) ?? []), p]);
  const ranked = [...groups].sort(([a], [b]) => a < b ? -1 : 1)
    .flatMap(([, list]) => [...list].sort((a, b) => b.final_score! - a.final_score!).map((p, rank) => ({ p, rank })))
    .sort((a, b) => a.rank - b.rank).map(x => x.p);
  return [...ranked, ...items.filter(p => !hasPublishedScore(p))];
}
/**
 * 原图对不上而暂不进列表的产品。页面本身仍有价格、清真和购买资料，也有人从 Google 搜进来，
 * 所以 sitemap 要继续收录（列表页不显示）。
 */
export const imageHeldOutProducts: Product[] = (library as Product[]).filter(p => !p.image_url && hasAffiliateOffer(p)).map(withCheckedPrice);
type CatalogueResult = { items: Product[]; total: number; widened?: boolean };
export function selectCatalogue(filters: ProductFilters, query: string, halal: string, scope: string, lang: Lang): CatalogueResult {
  const q = query.trim().toLowerCase();
  let items = catalogueProducts.filter(p => (!q || `${p.name_en} ${p.name_zh || ''} ${p.name_bm || ''} ${p.brand}`.toLowerCase().includes(q)) &&
    (!filters.category || p.category === filters.category) && (!filters.is_local_brand || p.is_local_brand) &&
    (!halal || (!isCatSupply(p) && halalStatus(marketReview(p.id)) === halal)) &&
    (filters.max_price == null || (p.price_myr != null && p.price_myr <= filters.max_price)));
  if (scope === 'recommended') items = items.filter(p => {
    const r = marketReview(p.id); if (!r) return false;
    return lang !== 'bm' || isCatSupply(p) || ['verified','brand_claim','pork_free_claim'].includes(halalStatus(r));
  });
  // 精选里没有符合条件的，就改为显示全部商品，由页面说明，不让访客看到空页
  if (scope === 'recommended' && !items.length) {
    const all = selectCatalogue(filters, query, halal, 'all', lang);
    return all.total ? { ...all, widened: true } : all;
  }
  if (!filters.sort_by || filters.sort_by === 'score_desc') items = scoredFirst(items);
  const priority = (p: Product) => isCatSupply(p) ? 3 : ({verified:0,brand_claim:1,pork_free_claim:2,expired_evidence:4,unverified:5})[halalStatus(marketReview(p.id))];
  if (lang === 'bm' && filters.sort_by === 'score_desc') items = [...items].sort((a,b)=>priority(a)-priority(b));
  if (filters.sort_by?.startsWith('price')) items = [...items].sort((a,b)=>a.price_myr==null ? b.price_myr==null?0:1 : b.price_myr==null?-1:(a.price_myr-b.price_myr)*(filters.sort_by==='price_asc'?1:-1));
  const size=filters.page_size||12, page=filters.page||1;
  return {items:items.slice((page-1)*size,page*size),total:items.length};
}
