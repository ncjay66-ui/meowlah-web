import { cache } from 'react';
import { ApiNotFoundError, getProduct, type ProductDetail } from './api';
import { catalogueProducts, labelSourceId, reviewedImage } from './catalogue';
import { malaysiaProducts } from './malaysia';
import { withCheckedPrice } from './prices';

/**
 * 产品详情页的唯一读取入口，英文页和 /ms、/zh 页共用。
 * 以前两边各写一份，结果改了英文页、另外两种语言没跟上 —— 不要再分开写。
 * React cache()：同一次请求里 generateMetadata 和页面共用结果。
 */
export const loadProduct = cache(async (id: string): Promise<ProductDetail> => {
  const summary = catalogueProducts.find((p) => p.id === id);
  const curated = malaysiaProducts.find((p) => p.id === id);
  let product: ProductDetail;
  if (curated) {
    product = curated;
    // 精选商品是手工资料，本身没有营养和评分；从数据库里同一标签的产品读取
    const source = labelSourceId(curated);
    const scored = source ? await getProduct(source).catch(() => null) : null;
    if (scored) {
      product = {
        ...product, nutrition: scored.nutrition, score: scored.score, food_purpose: scored.food_purpose ?? product.food_purpose,
        final_score: scored.final_score, grade: scored.grade, score_status: scored.score_status, score_version: scored.score_version,
      };
    }
  } else {
    product = await getProduct(id).catch((err) => {
      if (!summary || err instanceof ApiNotFoundError) throw err;
      return { ...summary, nutrition: null, score: null, prices: [], halal_cert_no: null };
    });
  }
  // summary 可能带着空的 score / nutrition（精选资料如此），不能盖掉刚读到的
  if (summary) product = { ...product, ...summary, nutrition: product.nutrition, score: product.score, prices: product.prices, food_purpose: summary.food_purpose ?? product.food_purpose };
  const image = reviewedImage(id);
  if (!curated && image !== undefined) product = { ...product, image_url: image };
  return withCheckedPrice(product);
});
