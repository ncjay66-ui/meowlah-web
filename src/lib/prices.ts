import checked from '@/data/checked-prices.json';
import type { Product, ProductDetail } from './api';

export interface CheckedPrice { price: number | null; source?: string; url?: string; checked_at: string; weight_g?: number }
const CHECKED = checked as Record<string, CheckedPrice>;

/**
 * 人工核对过的现价优先于数据库里的旧记录。
 * price 为 null 表示核对过但找不到同规格的可靠现价：宁可不显示，也不留旧价。
 * 更新价格时改 src/data/checked-prices.json，每条都要有来源链接和日期。
 */
export function withCheckedPrice<T extends Product | ProductDetail>(p: T): T {
  const c = CHECKED[p.id];
  if (!c) return p;
  const next = { ...p, price_myr: c.price, weight_g: p.weight_g ?? c.weight_g ?? null };
  if ('prices' in next) {
    next.prices = c.price != null && c.source === 'Lazada'
      ? [{ platform: 'lazada', price_myr: c.price, price_per_100g: null, price_per_protein_g: null, in_stock: true, discount_pct: null, promo_label: null, scraped_at: c.checked_at }]
      : [];
  }
  return next;
}

/** 页面上要标明的价格来源；没核对过的产品返回 null。 */
export function priceSource(id: string) {
  const c = CHECKED[id];
  return c?.price != null && c.source && c.url ? { source: c.source, url: c.url, checked_at: c.checked_at } : null;
}
