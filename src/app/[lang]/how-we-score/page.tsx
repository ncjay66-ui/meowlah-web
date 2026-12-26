import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import MethodPage from '@/components/MethodPage';
// ⚠️ 从纯模块 locale 导入，不要从 language.tsx（'use client'）
import { PREFIX_TO_LANG, PREFIXED_PARAMS } from '@/lib/locale';
import { methodMetadata } from '@/lib/method-copy';

type Props = { params: Promise<{ lang: string }> };

export function generateStaticParams() {
  return PREFIXED_PARAMS;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const internal = PREFIX_TO_LANG[(await params).lang];
  return internal ? methodMetadata(internal) : { title: 'Not found', robots: { index: false, follow: false } };
}

export default async function LocalisedMethodPage({ params }: Props) {
  const internal = PREFIX_TO_LANG[(await params).lang];
  if (!internal) notFound();
  return <MethodPage lang={internal} />;
}
