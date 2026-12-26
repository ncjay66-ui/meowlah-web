import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ScanLabelPage from '@/components/ScanLabelPage';
// ⚠️ 从纯模块 locale 导入，不要从 language.tsx（'use client'）
import { PREFIX_TO_LANG, PREFIXED_PARAMS } from '@/lib/locale';
import { scanMetadata } from '@/lib/scan-metadata';

type Props = { params: Promise<{ lang: string }> };

export function generateStaticParams() {
  return PREFIXED_PARAMS;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const internal = PREFIX_TO_LANG[(await params).lang];
  return internal ? scanMetadata(internal) : { title: 'Not found', robots: { index: false, follow: false } };
}

export default async function LocalisedScanPage({ params }: Props) {
  const internal = PREFIX_TO_LANG[(await params).lang];
  if (!internal) notFound();
  return <ScanLabelPage lang={internal} />;
}
