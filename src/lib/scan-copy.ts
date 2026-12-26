import type { Lang } from './locale';

/** 纯数据，服务端 metadata 也要用，不能加 'use client'。 */
export const scanCopy: Record<'metaTitle' | 'metaDescription', Record<Lang, string>> = {
  metaTitle: {
    en: 'Scan a Cat Food Label — Instant Score | MeowLah',
    zh: '拍照分析猫粮配料表，即时评分 | MeowLah',
    bm: 'Imbas Label Makanan Kucing — Skor Segera | MeowLah',
  },
  metaDescription: {
    en: 'Take a photo of any cat food label in the shop. MeowLah reads the ingredients and analysis table, scores it with the same method as our catalogue, and shows comparable foods.',
    zh: '逛街看到猫粮，拍下包装背面的配料表和营养表，MeowLah 用和产品库相同的方法即时评分，并列出同类产品供你比较。',
    bm: 'Ambil gambar label makanan kucing di kedai. MeowLah membaca senarai bahan dan jadual analisis, memberi skor dengan kaedah yang sama seperti katalog kami, dan menunjukkan produk setara.',
  },
};
