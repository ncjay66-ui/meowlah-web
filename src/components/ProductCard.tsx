'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Product } from '@/lib/api';
import { useLang, useTrans } from '@/lib/language';
import { hasPublishedScore, scoreGroupLabel, scorePendingLabel } from '@/lib/shopping';
import { parseApprovedImageUrl } from '@/lib/image-url';

const CAT_EMOJI: Record<string, string> = {
  wet: '🐟', dry: '🌾', freeze_dried: '❄️', treat: '🍬', supplement: '💊',
};

// Grade badge colours — consistent with page.tsx GRADE_CHIP
const GRADE_BG: Record<string, string> = {
  S: '#7c3aed',  // violet-600
  A: '#10b981',  // emerald-500
  B: '#84cc16',  // lime-500
  C: '#eab308',  // yellow-500
  D: '#f97316',  // orange-500
  F: '#ef4444',  // red-500
};

function isPlaceholder(url: string | null | undefined) {
  if (!url) return true;
  if (url.startsWith('data:')) return true; // base64 embedded — treat as missing
  return url.includes('placehold.co') || url.includes('via.placeholder');
}

interface Props { product: Product; }

export default function ProductCard({ product }: Props) {
  const tr = useTrans();
  const { lang } = useLang();
  const [imgError, setImgError] = useState(false);
  // Product names always stay in English
  const displayName = product.name_en;

  // Only show the catalogue image linked to this exact SKU; do not guess with a web-image search.
  const primaryUrl = !isPlaceholder(product.image_url) ? parseApprovedImageUrl(product.image_url ?? '') : null;
  const proxyUrl   = primaryUrl ? `/api/proxy-image?url=${encodeURIComponent(primaryUrl.toString())}` : null;
  const src = proxyUrl && !imgError ? proxyUrl : null;

  const hasScore = hasPublishedScore(product);
  const gradeBg = hasScore ? GRADE_BG[product.grade!] : null;
  const isFood = ['wet', 'dry', 'freeze_dried', 'treat', 'supplement'].includes(product.category);

  return (
    <Link href={`/products/${product.id}`} className="block group">
      <div
        className="bg-white rounded-2xl overflow-hidden transition-all duration-200 group-hover:-translate-y-0.5"
        style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}
      >
        {/* ── Image ── */}
        <div className="relative aspect-square bg-gray-50 overflow-hidden">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- preserve exact product image through the allowlisted proxy.
            <img
              src={src}
              alt={displayName}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              onError={() => {
                // Keep the failure visible; a guessed image could belong to another SKU.
                setImgError(true);
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="text-4xl opacity-20">{CAT_EMOJI[product.category] ?? '🐱'}</span>
            </div>
          )}

          {/* Halal dot — top-right */}
          {product.is_halal && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500 shadow-sm" title="Halal" />
          )}

          {/* Grade badge — bottom-right */}
          {gradeBg && (
            <span
              className="absolute bottom-2 right-2 text-[11px] font-bold px-2 py-0.5 rounded-full leading-none text-white shadow-sm"
              style={{ backgroundColor: gradeBg }}
            >
              {scoreGroupLabel(product, lang)} {product.grade}
            </span>
          )}
        </div>

        {/* ── Info ── */}
        <div className="px-3 pt-2.5 pb-3">
          {/* Brand */}
          <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider truncate mb-1">
            {product.brand}
          </p>

          {/* Product name */}
          <h3 className="text-[12.5px] font-semibold text-gray-900 leading-snug line-clamp-2 mb-2.5" style={{ minHeight: '2.8em' }}>
            {displayName}
          </h3>

          {isFood && !hasScore && (
            <p className="text-[10px] leading-snug text-amber-700 mb-2" title={scorePendingLabel(product, lang)}>
              {scorePendingLabel(product, lang)}
            </p>
          )}

          {/* Price + weight */}
          <div className="flex items-baseline justify-between gap-1">
            {product.price_myr ? (
              <span className="text-[14px] font-bold text-orange-500 leading-none">
                RM {Number(product.price_myr).toFixed(2)}
              </span>
            ) : (
              <span className="text-[12px] text-gray-300">—</span>
            )}
            {product.weight_g && (
              <span className="text-[10px] text-gray-400 shrink-0">{product.weight_g}g</span>
            )}
          </div>

          {/* Cost per 100g — value density indicator */}
          {product.price_myr && product.weight_g ? (
            <p className="text-[10px] text-gray-400 mt-0.5">
              RM {((Number(product.price_myr) / product.weight_g) * 100).toFixed(2)}/100g
            </p>
          ) : (
            <p className="text-[10px] text-transparent mt-0.5">—</p>
          )}

          {/* Halal label + MY tag */}
          {(product.is_halal || product.is_local_brand) && (
            <div className="flex gap-1.5 mt-1.5">
              {product.is_halal && (
                <span className="text-[9px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">{tr('tag.halal')}</span>
              )}
              {product.is_local_brand && (
                <span className="text-[9px] font-semibold text-orange-500 bg-orange-50 px-1.5 py-0.5 rounded-full">{tr('tag.myBrand')}</span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
