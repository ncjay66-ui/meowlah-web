'use client';
import { createContext, useContext, useEffect, useSyncExternalStore, ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/**
 * 语言常量统一来自 @/lib/locale（那是个无 'use client' 的纯模块）。
 * ⚠️ 不要把这些常量搬回本文件：服务端组件从 client 模块读普通对象会得到
 *    代理（undefined），我们因此让 /ms/* 全部 404 过一次。
 */
import { localePath, pathLocale, type Lang } from './locale';
export type { Lang } from './locale';
export { LANG_TO_PREFIX, PREFIX_TO_LANG, HREFLANG, OG_LOCALE, localePath, pathLocale } from './locale';

const STORAGE_KEY = 'ml_lang'; // same key as community.html

function getLanguage(): Lang {
  if (typeof window === 'undefined') return 'en';
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'zh' || stored === 'bm' || stored === 'en') return stored;
  const nav = (navigator.language || '').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : nav.startsWith('ms') || nav.startsWith('bm') ? 'bm' : 'en';
}

function subscribeLanguage(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('meowlah:language-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('meowlah:language-change', callback);
  };
}

const getServerLanguage = () => 'en' as const;

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({
  lang: 'en',
  setLang: () => {},
});

/**
 * forcedLang：由 /ms 或 /zh 路由的 layout 从服务端传入。
 * 传了就以它为准（服务端和客户端都是），这样 Google 爬 /ms/... 时
 * 拿到的就是真正的马来文 HTML，而不是英文。
 * 不传则维持原有行为（localStorage + 浏览器语言），完全向后兼容。
 */
export function LanguageProvider({
  children,
  forcedLang,
}: {
  children: ReactNode;
  forcedLang?: Lang;
}) {
  const stored = useSyncExternalStore(subscribeLanguage, getLanguage, getServerLanguage);
  const router = useRouter();
  const pathname = usePathname();

  // 优先级：显式 forcedLang → URL 前缀 → localStorage/浏览器语言
  //
  // 中间这层「URL 前缀」是必须的，原因在于 Provider 有两层：
  //   app/layout.tsx          <LanguageProvider>        ← 无 forcedLang，Navbar/BottomNav 在这层
  //   app/[lang]/layout.tsx     <LanguageProvider forcedLang>  ← 只包住页面内容
  // forcedLang 只到得了内层，导航在外层，服务端渲染时 getServerLanguage()
  // 直接返回 'en' —— 结果 /ms/products 的首屏 HTML 里底栏是 "Products / Create"，
  // 要等 hydration 之后才跳成 "Produk / Cipta"。
  //
  // 影响不只是闪一下：Google 抓到的是英文导航，会干扰它对 /ms/* 和 /zh/*
  // 的语言判断，而那正是做多语言路由想要的 SEO 收益。
  //
  // usePathname() 在 App Router 里服务端渲染客户端组件时就能拿到正确路径，
  // 所以这一行同时修好了服务端和客户端，不需要改任何 layout。
  const lang = forcedLang ?? pathLocale(pathname) ?? stored;

  // 用户直接打开 /ms/... 时，把该语言同步进 localStorage，
  // 这样他之后点到无前缀页面也还是马来文，体验连贯。
  useEffect(() => {
    if (!forcedLang) return;
    try {
      if (localStorage.getItem(STORAGE_KEY) !== forcedLang) {
        localStorage.setItem(STORAGE_KEY, forcedLang);
        window.dispatchEvent(new Event('meowlah:language-change'));
      }
    } catch {
      // localStorage 可能被隐私模式禁用，忽略即可
    }
  }, [forcedLang]);

  const setLang = (l: Lang) => {
    try {
      localStorage.setItem(STORAGE_KEY, l);
      window.dispatchEvent(new Event('meowlah:language-change'));
    } catch {
      /* 同上 */
    }
    // 只有当前已经在带前缀的 URL 上时才跳转 —— 否则 forcedLang 会把切换覆盖掉。
    // 无前缀页面维持原行为（仅切 localStorage），不改变既有 UX。
    if (pathLocale(pathname)) {
      const next = localePath(pathname, l);
      if (next !== pathname) router.push(next);
    }
  };

  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

// Product names always stay in English — never use pickName for product names
export function pickName(en: string, zh: string | null, bm: string | null, lang: Lang): string {
  if (lang === 'zh' && zh) return zh;
  if (lang === 'bm' && bm) return bm;
  return en;
}

// ── Translations ────────────────────────────────────────────────────────────

const T: Record<string, Record<Lang, string>> = {
  'cat.toys': {en:'Cat toys',zh:'猫玩具',bm:'Mainan kucing'},
  'cat.litter': {en:'Cat litter',zh:'猫砂',bm:'Pasir kucing'},
  'cat.litter_box': {en:'Litter boxes',zh:'猫砂盆',bm:'Tandas kucing'},
  'cat.scratchers': {en:'Scratchers',zh:'猫抓板',bm:'Papan cakar'},
  'cat.carrier': {en:'Cat carriers',zh:'猫咪外出箱',bm:'Pengangkut kucing'},
  // Bottom Nav
  'nav.home':       { en: 'Share',    zh: '分享区', bm: 'Kongsi'   },
  'nav.products':   { en: 'Products', zh: '产品',   bm: 'Produk'   },
  'nav.cats':       { en: 'Cats',     zh: '猫咪',   bm: 'Kucing'   },
  'nav.me':         { en: 'Me',       zh: '我',     bm: 'Saya'     },
  // 和 community.html 的 create_cta 取同一组译文，两边底栏文字必须一致
  // bm 用 Cipta（创建），不能用 Kongsi —— 那是 nav.home 的译文，
  // 两个都叫 Kongsi 的话底栏会出现两个一样的词
  'nav.create':     { en: 'Create',   zh: '发布',   bm: 'Cipta'    },
  // Category tabs
  'cat.all':          { en: 'All',          zh: '全部', bm: 'Semua'           },
  'cat.wet':          { en: 'Wet Food',     zh: '湿粮', bm: 'Makanan Basah'   },
  'cat.dry':          { en: 'Dry Food',     zh: '干粮', bm: 'Makanan Kering'  },
  'cat.freeze_dried': { en: 'Freeze-Dried', zh: '冻干', bm: 'Beku Kering'     },
  'cat.treat':        { en: 'Treats',       zh: '零食', bm: 'Makanan Ringan'  },
  'cat.supplement':   { en: 'Supplement',   zh: '保健品',bm: 'Suplemen'       },
  'filter.localBrand': { en: 'Malaysia brand', zh: '马来西亚品牌', bm: 'Jenama Malaysia' },
  'home.searchResults': { en: 'Search results', zh: '搜索结果', bm: 'Hasil carian' },
  'home.topPicks': { en: 'Cat picks', zh: '猫咪好物', bm: 'Pilihan kucing' },
  'home.noProducts': { en: 'No products found', zh: '没有找到商品', bm: 'Produk tidak ditemui' },
  'home.tryFilter': { en: 'Try changing your search or filters.', zh: '试试更换搜索词或筛选条件。', bm: 'Cuba ubah carian atau penapis anda.' },
  'home.loadError': { en: 'We couldn’t load products. Check your connection and try again.', zh: '商品暂时无法加载，请检查网络后重试。', bm: 'Produk tidak dapat dimuatkan. Semak sambungan dan cuba lagi.' },
  'home.retry': { en: 'Try again', zh: '重试', bm: 'Cuba lagi' },
  // Error states (used by localised product pages)
  'error.unavailableTitle': {
    en: 'Service temporarily unavailable',
    zh: '服务暂时不可用',
    bm: 'Perkhidmatan tidak tersedia buat sementara',
  },
  'error.unavailableBody': {
    en: 'Our scoring engine is warming up. Please try again in a moment.',
    zh: '评分服务正在启动，请稍后重试。',
    bm: 'Enjin pemarkahan kami sedang dimulakan. Sila cuba sebentar lagi.',
  },
  'error.retry': { en: 'Try again', zh: '重试', bm: 'Cuba lagi' },
  'error.backToAll': {
    en: 'Back to all products',
    zh: '返回全部产品',
    bm: 'Kembali ke semua produk',
  },
  // Product detail — info
  'detail.weight': { en: 'Weight', zh: '重量', bm: 'Berat' },
  'detail.origin': { en: 'Origin', zh: '产地', bm: 'Asal'  },
  // Product detail — score
  'detail.score':          { en: 'MeowLah Score',   zh: 'MeowLah 评分', bm: 'Skor MeowLah'      },
  'detail.scoreBreakdown': { en: 'Score Breakdown',  zh: '评分细则',     bm: 'Pecahan Skor'      },
  'detail.scorePending':   {
    en: 'No MeowLah Score yet because the available nutrition label and ingredient data are not complete or reliable enough for this food’s scoring track. Missing information is never treated as zero.',
    zh: '暂未提供 MeowLah 评分：目前可查的营养标签或成分资料尚不完整或可靠度不足，无法按相应食品规则计算。缺少资料不会被当作零分。',
    bm: 'Skor MeowLah belum tersedia kerana maklumat label nutrisi atau ramuan yang boleh dipercayai masih belum mencukupi untuk kaedah penilaian makanan ini. Maklumat yang tiada tidak dianggap sifar.',
  },
  'detail.scoreStale': {
    en: 'This product has an older score that has not been rechecked against the current scoring rules and verified label data. It is temporarily hidden; this does not mean the food received a low score.',
    zh: '这款商品曾有旧版评分，但尚未依据现行规则和已核验的标签资料重新检查，因此暂时隐藏。这不代表它得分低。',
    bm: 'Produk ini mempunyai skor lama yang belum disemak semula mengikut kaedah terkini dan data label yang disahkan. Skor disembunyikan buat sementara; ini tidak bermaksud skornya rendah.',
  },
  'detail.scoreNeedsVerification': {
    en: 'No score is published until the nutrition label and complete ingredient list have been verified. Missing information is not treated as zero.',
    zh: '营养标签与完整成分表完成核验前，不会发布评分。缺失资料不会被当作零分。',
    bm: 'Skor tidak diterbitkan sehingga label nutrisi dan senarai ramuan lengkap disahkan. Maklumat yang tiada tidak dianggap sifar.',
  },
  'detail.scoreSnackPending': {
    en: 'No MeowLah Score yet because complementary foods use a separate scoring track, and this product’s nutrition label or ingredient details are not complete enough to assess it. Missing information is never treated as zero.',
    zh: '暂未提供 MeowLah 评分：辅食采用独立评分规则，目前这款商品的营养标签或成分资料不足以完成评估。缺少资料不会被当作零分。',
    bm: 'Skor MeowLah belum tersedia kerana makanan pelengkap menggunakan kaedah penilaian berasingan dan butiran nutrisi atau ramuan produk ini belum mencukupi. Maklumat yang tiada tidak dianggap sifar.',
  },
  'detail.scoreNotApplicable': {
    en: 'Not applicable: MeowLah Scores assess cat-food nutrition. Toys and supplies are not nutrition-rated.',
    zh: '不适用：MeowLah 评分评估猫粮营养；玩具和日用品不进行营养评分。',
    bm: 'Tidak berkenaan: Skor MeowLah menilai nutrisi makanan kucing. Mainan dan kelengkapan tidak dinilai dari segi nutrisi.',
  },
  'detail.gradeCap': { en: 'Grade capped at', zh: '评级限制于', bm: 'Gred dihadkan kepada' },
  // Product detail — nutrition
  'detail.nutrition':     { en: 'Nutrition Analysis', zh: '营养分析',  bm: 'Analisis Nutrisi' },
  'detail.verified':      { en: '✓ Verified',         zh: '✓ 已验证', bm: '✓ Disahkan'       },
  'nutr.protein':         { en: '🥩 Protein',         zh: '🥩 蛋白质', bm: '🥩 Protein'       },
  'nutr.fat':             { en: '🫧 Fat',              zh: '🫧 脂肪',   bm: '🫧 Lemak'         },
  'nutr.moisture':        { en: '💧 Moisture',         zh: '💧 水分',   bm: '💧 Kelembapan'    },
  'nutr.fiber':           { en: '🌿 Fiber',            zh: '🌿 纤维',   bm: '🌿 Serat'         },
  'nutr.ash':             { en: '⚗️ Ash',              zh: '⚗️ 灰分',   bm: '⚗️ Abu'           },
  'nutr.carbs':           { en: '🌾 Carbs',            zh: '🌾 碳水',   bm: '🌾 Karbohidrat'   },
  // Product detail — ingredients
  'detail.ingredients':   { en: 'Ingredients',        zh: '成分',      bm: 'Bahan'                 },
  'detail.flaggedCount':  { en: 'flagged',             zh: '项标记',    bm: 'ditanda'               },
  'detail.flaggedTitle':  { en: 'Flagged ingredients:', zh: '被标记成分：', bm: 'Bahan yang ditanda:' },
  // Dimension score labels
  'dim.protein':           { en: 'Protein',           zh: '蛋白质',   bm: 'Protein'          },
  'dim.fat':               { en: 'Fat',               zh: '脂肪',     bm: 'Lemak'            },
  'dim.protein_quality':   { en: 'Protein Quality',   zh: '蛋白质品质',bm: 'Kualiti Protein'  },
  'dim.moisture':          { en: 'Moisture',          zh: '水分',     bm: 'Kelembapan'       },
  'dim.moisture_adequacy': { en: 'Moisture',          zh: '水分充足',  bm: 'Kecukupan Air'    },
  'dim.ingredient_quality':{ en: 'Ingredient Quality',zh: '食材品质', bm: 'Kualiti Bahan'    },
  'dim.label_transparency':{ en: 'Label transparency',zh: '标签透明度',bm: 'Ketelusan Label' },
  'dim.protein_source':    { en: 'Protein source',    zh: '蛋白来源', bm: 'Sumber Protein'   },
  'dim.ingredient_purity': { en: 'Ingredient purity', zh: '成分纯净度',bm: 'Ketulenan Bahan'  },
  'dim.quality':           { en: 'Ingredient Quality',zh: '食材品质', bm: 'Kualiti Bahan'    },
  'dim.value_for_money':   { en: 'Value for Money',   zh: '性价比',   bm: 'Nilai Wang'       },
  'dim.value':             { en: 'Value for Money',   zh: '性价比',   bm: 'Nilai Wang'       },
  'dim.freshness':         { en: 'Freshness',         zh: '新鲜度',   bm: 'Kesegaran'        },
  'dim.carb':              { en: 'Carbohydrate',      zh: '碳水化合物',bm: 'Karbohidrat'      },
  'dim.ash':               { en: 'Ash',               zh: '灰分',     bm: 'Abu'              },
  'dim.fiber':             { en: 'Fiber',             zh: '纤维',     bm: 'Serat'            },
  'dim.protein_fat':       { en: 'Lean Muscle Balance', zh: '营养均衡度',  bm: 'Keseimbangan Otot'  },
  'dim.calcium_phosphorus':{ en: 'Calcium/Phosphorus',  zh: '钙磷比',     bm: 'Kalsium/Fosforus'   },
  // Nutrition detail extra
  'detail.dmNote': {
    en: '* Carbohydrate % shown on dry matter (DM) basis — comparable across wet & dry foods.',
    zh: '* 碳水含量以干物质（DM）基准计算，便于与干粮横向对比。',
    bm: '* % Karbohidrat dikira atas asas bahan kering (DM) — boleh dibanding dengan makanan kering.',
  },
  'detail.scoreNote': {
    en: '* Each dimension is scored /100. The final score is their weighted average, minus any ingredient flags.',
    zh: '* 各维度满分 100 分，综合分为加权平均值，再减去争议成分扣分（如有）。',
    bm: '* Setiap dimensi dinilai /100. Skor akhir ialah purata berwajaran, ditolak bahan yang ditanda (jika ada).',
  },
  'detail.priceDisclaimer': {
    en: '* Price is indicative. Actual price may vary on Shopee & Lazada.',
    zh: '* 价格仅供参考，实际价格以 Shopee 及 Lazada 为准。',
    bm: '* Harga adalah anggaran. Harga sebenar mungkin berbeza di Shopee & Lazada.',
  },
  'detail.goodProtein': { en: 'Quality animal protein', zh: '优质动物蛋白', bm: 'Protein haiwan berkualiti' },
  'detail.flaggedLabel':{ en: 'Flagged ingredient',     zh: '标记成分',    bm: 'Bahan bermasalah'          },
  'detail.summary':     { en: 'MeowLah Verdict', zh: 'MeowLah 总结', bm: 'Rumusan MeowLah' },
  'detail.summaryPros': { en: 'Strengths',        zh: '优点',         bm: 'Kelebihan'       },
  'detail.summaryCons': { en: 'Weaknesses',       zh: '缺点',         bm: 'Kelemahan'       },
  'detail.summaryUses': { en: 'Best for',         zh: '适合场景',     bm: 'Terbaik untuk'   },
};

/** Translate a key for the given language, falling back to English */
export function t(key: string, lang: Lang): string {
  return T[key]?.[lang] ?? T[key]?.en ?? key;
}

/** Hook that returns a pre-applied translator for the current language */
export function useTrans() {
  const { lang } = useLang();
  return (key: string) => t(key, lang);
}

/** Get a translated category label */
export function getCategoryLabel(category: string, lang: Lang): string {
  const key = `cat.${category}`;
  return T[key]?.[lang] ?? T[key]?.en ?? category;
}

/** Get a translated dimension score label */
export function getDimLabel(key: string, lang: Lang): string {
  const tKey = `dim.${key}`;
  return T[tKey]?.[lang] ?? T[tKey]?.en ?? key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
