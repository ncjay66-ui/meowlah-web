'use client';
import Link from 'next/link';
import groups from '@/data/flavour-groups.json';
import { catalogueProducts } from '@/lib/catalogue';
import { useLang } from '@/lib/language';
import { hasPublishedScore, scoreGroupLabel, scorePendingLabel, words } from '@/lib/shopping';

/** 多口味链接没有单一的营养标签，不能给一个总分；这里列出能对上官方标签的各个口味。 */
export default function FlavourLinks({ id }: { id: string }) {
  const { lang } = useLang();
  const group = groups.find(g => g.parents.includes(id) || g.members.includes(id));
  if (!group) return null;
  const isParent = group.parents.includes(id);
  const items = group.members.filter(m => m !== id)
    .map(m => catalogueProducts.find(p => p.id === m)).filter(p => p != null);
  if (!items.length) return null;
  return (
    <section className="bg-white rounded-2xl p-5">
      <h2 className="text-[15px] font-bold text-gray-800">
        {isParent ? words(lang, 'Scores by flavour', '按口味看评分', 'Skor mengikut perisa') : words(lang, 'Other flavours', '同系列其他口味', 'Perisa lain')}
      </h2>
      {isParent && <p className="mt-1 text-[12px] text-gray-500">{words(lang,
        'This listing covers several flavours, so it has no single score. These are the flavours we could match to an official label.',
        '这个链接包含多种口味，所以没有单一评分。以下是能对上官方标签的口味。',
        'Penyenaraian ini merangkumi beberapa perisa, jadi tiada satu skor. Berikut perisa yang dapat dipadankan dengan label rasmi.')}</p>}
      <ul className="mt-3 divide-y divide-gray-100">
        {items.map(p => (
          <li key={p.id}>
            <Link href={`/products/${p.id}`} className="flex min-h-11 items-center justify-between gap-3 py-2 text-[13px] text-gray-800">
              <span>{p.name_en}</span>
              <span className="shrink-0 font-semibold">{hasPublishedScore(p) ? `${scoreGroupLabel(p, lang)} ${p.grade}` : scorePendingLabel(p, lang)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
