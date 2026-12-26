import type { Metadata } from 'next';
import type { Lang } from './locale';
import { scanCopy } from './scan-copy';
import { SITE, HREFLANG, OG_LOCALE } from './seo';

export const SCAN_PATHS: Record<Lang, string> = { en: `${SITE}/scan`, bm: `${SITE}/ms/scan`, zh: `${SITE}/zh/scan` };

export function scanMetadata(lang: Lang): Metadata {
  return {
    title: { absolute: scanCopy.metaTitle[lang] },
    description: scanCopy.metaDescription[lang],
    alternates: {
      canonical: SCAN_PATHS[lang],
      languages: { [HREFLANG.en]: SCAN_PATHS.en, [HREFLANG.bm]: SCAN_PATHS.bm, [HREFLANG.zh]: SCAN_PATHS.zh, 'x-default': SCAN_PATHS.en },
    },
    openGraph: {
      type: 'website', siteName: 'MeowLah', url: SCAN_PATHS[lang], title: scanCopy.metaTitle[lang],
      description: scanCopy.metaDescription[lang], locale: OG_LOCALE[lang],
      images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'MeowLah' }],
    },
  };
}
