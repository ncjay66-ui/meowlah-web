'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import BuyingOptions from './BuyingOptions';
import FlavourLinks from './FlavourLinks';
import FeedingCostCard from './FeedingCostCard';
import LabelReading from './LabelReading';
import MarketEvidence from './MarketEvidence';
import ShoppingImage from './ShoppingImage';
import { referencePrice, purpose, scoreGroupLabel, SCORED_DIMENSIONS, words } from '@/lib/shopping';
import { localePath } from '@/lib/locale';
import { labelEnergy, packGrams } from '@/lib/feeding-cost';
import { lifeStageOf } from '@/lib/scan-match';
import { priceSource } from '@/lib/prices';
import { ProductDetail, CATEGORY_COLORS } from '@/lib/api';
import { isCatSupply } from '@/lib/catalogue';
import { useLang, useTrans, getCategoryLabel, getDimLabel } from '@/lib/language';

const CAT_EMOJI: Record<string, string> = {
  wet: '🐟', dry: '🌾', freeze_dried: '❄️', treat: '🍬', supplement: '💊',
};

const GRADE_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  S: { bg: 'bg-violet-500',  text: 'text-white', label: '很高 Very high' },
  A: { bg: 'bg-emerald-500', text: 'text-white', label: '高 High' },
  B: { bg: 'bg-lime-500',    text: 'text-white', label: '中上 Upper middle' },
  C: { bg: 'bg-yellow-400',  text: 'text-white', label: '中等 Middle' },
  D: { bg: 'bg-orange-500',  text: 'text-white', label: '较低 Lower' },
  F: { bg: 'bg-red-500',     text: 'text-white', label: '低 Low' },
};

function PawIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"
      className="w-7 h-7 transition-all duration-200"
      fill={filled ? '#F97316' : '#E5E7EB'}>
      <ellipse cx="50" cy="64" rx="24" ry="20" />
      <ellipse cx="20" cy="40" rx="10" ry="13" />
      <ellipse cx="39" cy="28" rx="10" ry="13" />
      <ellipse cx="61" cy="28" rx="10" ry="13" />
      <ellipse cx="80" cy="40" rx="10" ry="13" />
    </svg>
  );
}

function scoreToPaws(score: number) {
  if (score >= 80) return 5;
  if (score >= 65) return 4;
  if (score >= 50) return 3;
  if (score >= 35) return 2;
  return 1;
}

// ── Components ───────────────────────────────────────────────────────────────

function NutritionBar({ label, value, color, max = 100 }:
  { label: string; value: number; color: string; max?: number }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="mb-3">
      <div className="flex justify-between items-center mb-1 gap-1.5">
        <span className="text-[12px] font-medium text-gray-600 shrink-0">
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-bold text-gray-800 shrink-0">{value.toFixed(1)}%</span>
        </div>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  const pct = Math.min(value, 100);
  const color = pct >= 70 ? 'bg-emerald-500' : pct >= 50 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="mb-3">
      <div className="flex justify-between items-center mb-1">
        <span className="text-[12px] font-medium text-gray-600">{label}</span>
        <span className="text-[12px] font-bold text-gray-700">{Math.round(value)}</span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ── Recommendation Card (MeowLah 总结) ────────────────────────────────────

// ── Main component ────────────────────────────────────────────────────────────

interface Props { product: ProductDetail; }

export default function ProductDetailView({ product }: Props) {
  const { lang } = useLang();
  const tr = useTrans();
  const [showStickyBuy, setShowStickyBuy] = useState(false);
  const buyRef = useRef<HTMLDivElement>(null);
  const displayName = product.name_en;

  // Show sticky buy bar when original buttons scroll out of view
  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBuy(!entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 未核验的营养值是录入时的占位数字（例如一律 30/10/10），不能当作标签数据展示
  const nutrition = product.nutrition?.verified ? product.nutrition : null;
  const score = product.score_status === 'current' && product.score_version &&
    product.score?.engine_version === product.score_version ? product.score : null;
  const gradeStyle = score?.grade ? (GRADE_STYLES[score.grade] ?? GRADE_STYLES['C']) : null;
  const paws = score ? scoreToPaws(score.final_score) : 0;

  const displayPrice = referencePrice(product);
  const checkedPrice = priceSource(product.id);
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  // 详情接口的 score 里不一定带 food_purpose，以产品本身的分类为准
  const isComplementary = (score?.food_purpose ?? product?.food_purpose) === 'complementary';

  const energy = labelEnergy(product.id);
  const youngCat = lifeStageOf(product.name_en) === 'kitten' || /\b(junior|second age)\b/i.test(product.name_en);
  const isWet = (nutrition?.moisture_pct ?? 0) > 25;
  // 旧资料是名称，审核入库的可能是整条记录；一律只取名称
  const flagged = (nutrition?.flagged_ingredients ?? []).map(f => typeof f === 'string' ? f : f.name_en).filter(Boolean);

  return (
    <div className="space-y-3">

      {/* ── Main Card ── */}
      <div className="bg-white rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.08)' }}>
        <div className="grid md:grid-cols-2">

          {/* Image */}
          <div className="shop-detail-image relative bg-gray-50 flex items-center justify-center min-h-64 overflow-hidden">
            <ShoppingImage key={product.image_url} url={product.image_url} name={displayName} />
            {/* Grade badge overlay */}
            {gradeStyle && (
              <div className={`absolute top-3 left-3 w-9 h-9 rounded-xl flex items-center justify-center font-black text-[17px] ${gradeStyle.bg} ${gradeStyle.text} shadow-md`}>
                {score!.grade}
              </div>
            )}

            {/* Legacy brand-wide halal flag is deliberately not displayed. */}
          </div>

          {/* Info */}
          <div className="p-5 flex flex-col gap-3.5">

            {/* Tags */}
            <div className="flex flex-wrap gap-1.5">
              <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${CATEGORY_COLORS[product.category] ?? 'bg-gray-100 text-gray-600'}`}>
                {CAT_EMOJI[product.category]} {getCategoryLabel(product.category, lang)}
              </span>
              {product.is_local_brand && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-orange-50 text-orange-500">{tr('filter.localBrand')}</span>
              )}
              {product.food_purpose === 'complementary' && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-purple-50 text-purple-600">
                  🍬 {lang === 'zh' ? '零食/辅食' : lang === 'bm' ? 'Makanan Ringan' : 'Treat / Snack'}
                </span>
              )}
              {product.is_prescription && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-600">
                  🩺 {lang === 'zh' ? '处方粮' : lang === 'bm' ? 'Makanan Preskripsi' : 'Prescription'}
                </span>
              )}
            </div>

            {/* Name */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1">{product.brand}</p>
              <h1 className="text-[19px] font-bold text-gray-900 leading-tight">{product.name_en}</h1>
              {((lang === 'zh' && product.name_zh) || (lang === 'bm' && product.name_bm)) && (
                <p className="text-[13px] text-gray-400 mt-0.5">
                  {lang === 'bm' ? product.name_bm : product.name_zh}
                </p>
              )}
            </div>

            {/* Price */}
            {displayPrice && (
              <div>
                <span className="text-[26px] font-black text-orange-500 leading-none">
                  RM {Number(displayPrice).toFixed(2)}
                </span>
                {product.weight_g && (
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {product.weight_g}g · RM {(Number(displayPrice) / product.weight_g * 100).toFixed(2)}/100g
                  </p>
                )}
                {checkedPrice && (
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {w('Price from', '价格来源', 'Harga daripada')}{' '}
                    {checkedPrice.source === 'Lazada' ? 'Lazada' : <a href={checkedPrice.url} target="_blank" rel="noopener nofollow" className="underline">{checkedPrice.source}</a>}
                    {' · '}{w('checked', '核对于', 'disemak')} {checkedPrice.checked_at}
                  </p>
                )}
              </div>
            )}

            {/* Price disclaimer */}
            <p className="text-[11px] text-gray-400 -mt-1">
              {tr('detail.priceDisclaimer')}
            </p>

            <div className="shop-detail-intro">{purpose(product, lang)}<br />{w('Check the packaging for life stage and feeding instructions before choosing.', '购买前核对包装上的适用年龄和喂食说明。', 'Semak umur dan arahan pemakanan pada pembungkusan.')}</div>
            <a href="#buying-options" className="shop-primary">{w('View buying options', '查看购买选项', 'Lihat pilihan membeli')} ↗</a>

            {/* Stats row */}
            <div className="grid grid-cols-2 gap-2">
              {product.weight_g && (
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-[10px] text-gray-400 mb-0.5">{tr('detail.weight')}</p>
                  <p className="text-[14px] font-bold text-gray-800">{product.weight_g}g</p>
                </div>
              )}
              {product.country_origin && (
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-[10px] text-gray-400 mb-0.5">{tr('detail.origin')}</p>
                  <p className="text-[14px] font-bold text-gray-800">{product.country_origin}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <FlavourLinks id={product.id} />
      <MarketEvidence id={product.id} />
      <div ref={buyRef}><BuyingOptions product={product} /></div>
      <details className="bg-white rounded-2xl p-5 text-sm text-gray-600">
        <summary className="cursor-pointer font-semibold">{w('About this data & score', '数据与评分依据', 'Tentang data & skor')}</summary>
        <p className="mt-3">{w('Source recorded in catalogue:', '商品资料记录的来源：', 'Sumber dalam katalog:')} {nutrition?.source_url
          ? <a href={nutrition.source_url} target="_blank" rel="noopener nofollow" className="underline text-emerald-700">{(() => { try { return new URL(nutrition.source_url).hostname.replace(/^www\./, ''); } catch { return w('Label source', '标签来源', 'Sumber label'); } })()}</a>
          : nutrition?.source === 'user_submitted' ? w('Pack photos from a cat owner, checked by MeowLah', '猫主人提供的包装照片，经 MeowLah 核对', 'Gambar pek daripada pemilik kucing, disemak oleh MeowLah') : nutrition?.source || w('Not provided', '暂未提供', 'Tidak diberikan')}
          {nutrition?.source_url && /lazada|shopee/.test(nutrition.source_url) && ` · ${w('label text supplied by the seller, not checked against the pack', '由卖家提供的标签文字，未与实物包装核对', 'teks label daripada penjual, belum disemak dengan pek sebenar')}`}</p>
        <p className="mt-2">{w('Score calculated:', '评分计算时间：', 'Skor dikira:')} {score?.computed_at && Number.isFinite(Date.parse(score.computed_at)) ? new Date(score.computed_at).toISOString().slice(0,10) : '—'}</p>
        <p className="mt-2">{w('The score summarises available nutrition data. It does not establish suitability for every cat or verify the current merchant listing.', '评分概括现有营养资料，不代表适合每只猫，也不等于已核验商家的当前商品。', 'Skor merumuskan data nutrisi yang ada, bukan jaminan kesesuaian untuk setiap kucing atau pengesahan penyenaraian penjual.')}</p>
      </details>
      {/* ── Score Card ── */}
      {score ? (
        <div className="bg-white rounded-2xl p-5" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.08)' }}>
          <div className="flex items-center gap-2 mb-4">
            <span className="text-[18px]">{isComplementary ? '🍬' : '🐾'}</span>
            <h2 className="text-[15px] font-bold text-gray-800">
              {isComplementary
                ? (lang === 'zh' ? '零食评价' : lang === 'bm' ? 'Penilaian Makanan Ringan' : 'Snack Evaluation')
                : tr('detail.score')}
            </h2>
            {isComplementary && (
              <span className="ml-auto text-[10px] text-purple-400 font-medium">
                {lang === 'zh' ? '专属权重' : lang === 'bm' ? 'Pemberat Khas' : 'Snack weights'}
              </span>
            )}
          </div>

          {/* Grade + score + paws */}
          <div className="flex items-center gap-4 mb-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-[28px] ${gradeStyle?.bg} ${gradeStyle?.text} shadow-sm shrink-0`}>
              {score.grade}
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[32px] font-black text-gray-900 leading-none">{Math.round(score.final_score)}</span>
                <span className="text-[14px] text-gray-400 font-medium">/ 100</span>
              </div>
              <p className="text-[12px] text-gray-500 mt-0.5">{scoreGroupLabel(product, lang)} · {gradeStyle?.label}</p>
            </div>
            <div className="ml-auto flex gap-0.5">
              {[1, 2, 3, 4, 5].map(i => <PawIcon key={i} filled={i <= paws} />)}
            </div>
          </div>

          {/* Complementary label + hydration badge */}
          {isComplementary && (score.complementary_label || (score.hydration_score != null && score.hydration_score >= 70)) && (
            <div className="flex flex-wrap gap-2 mb-4">
              {score.complementary_label && (
                <span className="text-[12px] font-semibold px-3 py-1 rounded-full bg-purple-50 text-purple-700">
                  {score.complementary_label}
                </span>
              )}
              {score.hydration_score != null && score.hydration_score >= 70 && (
                <span className="text-[12px] font-semibold px-3 py-1 rounded-full bg-sky-50 text-sky-700">
                  💧 {lang === 'zh'
                    ? `含水参考 ${Math.round(score.hydration_score)}`
                    : lang === 'bm'
                    ? `Skor Hidrasi ${Math.round(score.hydration_score)}`
                    : `Hydration ${Math.round(score.hydration_score)}`}
                </span>
              )}
            </div>
          )}

          {/* Grade cap warning */}
          {score.grade_cap && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 flex gap-2 items-start">
              <span className="text-amber-500 text-[14px] shrink-0">⚠️</span>
              <p className="text-[12px] text-amber-700">
                <span className="font-semibold">{tr('detail.gradeCap')} {score.grade_cap}</span>
                {score.grade_cap_reason && ` — ${score.grade_cap_reason}`}
              </p>
            </div>
          )}

          {/* Dimension scores */}
          {score.dimension_scores && Object.keys(score.dimension_scores).length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">{tr('detail.scoreBreakdown')}</p>
              {SCORED_DIMENSIONS[isComplementary ? 'complementary' : 'complete']
                .filter(key => score.dimension_scores[key] != null)
                .map(key => (
                  <ScoreBar
                    key={key}
                    label={getDimLabel(key, lang)}
                    value={score.dimension_scores[key]}
                  />
                ))}
              <p className="text-[10px] text-gray-400 mt-2">{tr('detail.scoreNote')}</p>
              {!isComplementary && (
                <p className="text-[10px] text-gray-400 mt-1">{w(
                  '* Wet and dry foods are graded separately; do not compare grades across the two. Label transparency (20%) checks whether ash, calcium and phosphorus are declared, whether main ingredients are named with percentages, and whether “and/or” is used. It does not say which food is more nutritious.',
                  '* 湿粮与干粮分开评级，两者的等级不宜直接比较。标签透明度占 20%：看有没有申报灰分、钙、磷，主料是否写明名称与比例，有没有用 and/or 的写法；不代表哪款更营养。',
                  '* Makanan basah dan kering digred berasingan; jangan banding gred antara keduanya. Ketelusan label (20%) menyemak sama ada abu, kalsium dan fosforus dinyatakan, bahan utama dinamakan dengan peratusan, dan sama ada “and/or” digunakan. Ia tidak menunjukkan makanan mana lebih berkhasiat.')}</p>
              )}
              <p className="text-[12px] mt-2"><Link href={localePath('/how-we-score', lang)} className="underline text-emerald-700">{w('How we score, and how to report a correction', '评分方法与更正申请', 'Cara kami menilai dan cara memohon pembetulan')}</Link></p>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-5" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.08)' }}>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[18px]">🐾</span>
            <h2 className="text-[15px] font-bold text-gray-800">{tr('detail.score')}</h2>
          </div>
          <div className="flex gap-0.5 mb-2">
            {[1, 2, 3, 4, 5].map(i => <PawIcon key={i} filled={false} />)}
          </div>
          <p className="text-[13px] text-gray-500">{isCatSupply(product)
            ? tr('detail.scoreNotApplicable')
            : product.score_status === 'stale' || (!product.score_status && product.final_score != null)
              ? tr('detail.scoreStale')
              : product.score_status === 'unverified'
                ? tr('detail.scoreNeedsVerification')
              : product.food_purpose === 'complementary'
                ? tr('detail.scoreSnackPending')
                : tr('detail.scorePending')}</p>
        </div>
      )}

      {/* ── Nutrition Card ── */}
      {nutrition && (
        <div className="bg-white rounded-2xl p-5" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.08)' }}>
          <div className="flex items-center gap-2 mb-4">
            <span className="text-[18px]">🧪</span>
            <h2 className="text-[15px] font-bold text-gray-800">{tr('detail.nutrition')}</h2>
            {nutrition.verified && (
              <span className="ml-auto text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">{tr('detail.verified')}</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-6">
            <div>
              <NutritionBar label={tr('nutr.protein')} value={nutrition.protein_pct} color="bg-emerald-500" max={isWet ? 20 : 60} />
              <NutritionBar label={tr('nutr.fat')} value={nutrition.fat_pct} color="bg-amber-400" max={isWet ? 15 : 40} />
              <NutritionBar label={tr('nutr.moisture')} value={nutrition.moisture_pct} color="bg-sky-400" max={100} />
            </div>
            <div>
              {nutrition.fiber_pct != null && <NutritionBar label={tr('nutr.fiber')} value={nutrition.fiber_pct} color="bg-lime-500" max={10} />}
              {nutrition.ash_pct != null && <NutritionBar label={tr('nutr.ash')} value={nutrition.ash_pct} color="bg-gray-400" max={15} />}
              {nutrition.ash_pct == null && <p className="text-[11px] text-gray-400">{w('Ash: not declared on label', '灰分：标签未申报', 'Abu: tidak dinyatakan pada label')}</p>}
            </div>
          </div>

          {/* Extra nutrients */}
          {(nutrition.calcium_pct || nutrition.phosphorus_pct || nutrition.taurine_mg) && (
            <div className="mt-3 pt-3 border-t border-gray-50 flex flex-wrap gap-2">
              {nutrition.calcium_pct && (
                <span className="text-[11px] bg-gray-50 text-gray-600 px-2.5 py-1 rounded-full">
                  Ca {nutrition.calcium_pct.toFixed(2)}%
                </span>
              )}
              {nutrition.phosphorus_pct && (
                <span className="text-[11px] bg-gray-50 text-gray-600 px-2.5 py-1 rounded-full">
                  P {nutrition.phosphorus_pct.toFixed(2)}%
                </span>
              )}
              {nutrition.taurine_mg && (
                <span className="text-[11px] bg-gray-50 text-gray-600 px-2.5 py-1 rounded-full">
                  Taurine {nutrition.taurine_mg.toFixed(0)}mg
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* 只有品牌公布热量的成猫主食才显示；幼猫的需求不同 */}
      {energy && product.food_purpose === 'complete' && !product.is_prescription && !youngCat && (
        <div className="read-embed"><FeedingCostCard key={product.id} lang={lang} kcal={energy.kcal_per_kg} kcalSource={energy.source} price={displayPrice ? Number(displayPrice) : null} grams={packGrams(product)} /></div>
      )}

      {/* ── 标签讲解：与拍照结果页共用同一个组件 ── */}
      {nutrition?.ingredients_raw && (
        <div className="read-embed">
          <LabelReading lang={lang} ingredients={nutrition.ingredients_raw} complete={product.food_purpose === 'complete' && !product.is_prescription} kitten={lifeStageOf(product.name_en) === 'kitten'}
            numbers={{ protein: nutrition.protein_pct, fat: nutrition.fat_pct, moisture: nutrition.moisture_pct, ash: nutrition.ash_pct, fiber: nutrition.fiber_pct }} />
        </div>
      )}

      {/* ── Ingredients Card ── */}
      {nutrition?.ingredients_raw && (
        <div className="bg-white rounded-2xl p-5" style={{ boxShadow: '0 1px 6px rgba(0,0,0,0.08)' }}>
          <h2 className="text-[15px] font-bold text-gray-800 mb-2">{w('Full ingredient list', '完整配料表', 'Senarai penuh bahan')}</h2>
          <p className="text-[13px] text-gray-600 leading-relaxed">{nutrition.ingredients_raw}</p>
          {flagged.length > 0 && <p className="text-[12px] text-gray-500 mt-3">{tr('detail.flaggedTitle')} {flagged.join(', ')}</p>}
        </div>
      )}

      {showStickyBuy && <div className="shop-detail-sticky"><span className="text-xs text-gray-500">{w('Check pack & seller', '核对规格与商家', 'Semak pek & penjual')}</span><a href="#buying-options">{w('Buying options', '查看购买选项', 'Pilihan membeli')} ↗</a></div>}

    </div>
  );
}
