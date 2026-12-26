'use client';
import { useMemo } from 'react';
import type { Lang } from '@/lib/locale';
import { words } from '@/lib/shopping';
import { isAnimal, KIND_COPY } from '@/lib/ingredients';
import { AAFCO, dryMatter, firstFive, parseIngredients, type LabelNumbers } from '@/lib/label-reading';

/** 用白话讲解一张标签：重点、去水后的比例、每种配料是什么。只讲标签上的事实，不讲疗效。 */
export default function LabelReading({ lang, numbers, ingredients, complete, kitten }: {
  lang: Lang; numbers: LabelNumbers; ingredients: string; complete: boolean; kitten: boolean;
}) {
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  const list = useMemo(() => parseIngredients(ingredients), [ingredients]);
  const dm = dryMatter(numbers), top = firstFive(list);
  const round = (n: number) => n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  // good 只用于有公认标准可对照的（AAFCO）；其余一律中性陈述，不暗示好坏
  const good: string[] = [], note: string[] = [];

  if (dm && complete) {
    const min = kitten ? AAFCO.proteinGrowth : AAFCO.protein, p = round(dm.protein), f = round(dm.fat);
    const who = kitten ? w('kittens', '幼猫', 'anak kucing') : w('adult cats', '成猫', 'kucing dewasa');
    (dm.protein >= min ? good : note).push(dm.protein >= min
      ? w(`Protein is ${p}% without water, above the AAFCO minimum of ${min}% for ${who}.`, `去掉水分后蛋白质 ${p}%，高于 AAFCO ${who}最低标准 ${min}%。`, `Protein ${p}% tanpa air, melebihi minimum AAFCO ${min}% untuk ${who}.`)
      : w(`The label guarantees at least ${p}% protein without water. The AAFCO minimum for ${who} is ${min}%. The real figure may be higher.`, `按标签保证的最低值换算，去水后蛋白质至少 ${p}%；AAFCO ${who}最低标准是 ${min}%。实际含量可能更高。`, `Label menjamin sekurang-kurangnya ${p}% protein tanpa air. Minimum AAFCO untuk ${who} ialah ${min}%. Kandungan sebenar mungkin lebih tinggi.`));
    if (dm.fat < AAFCO.fat) note.push(w(`The label guarantees at least ${f}% fat without water. The AAFCO minimum is ${AAFCO.fat}%. The real figure may be higher.`, `按标签保证的最低值换算，去水后脂肪至少 ${f}%；AAFCO 最低标准是 ${AAFCO.fat}%。实际含量可能更高。`, `Label menjamin sekurang-kurangnya ${f}% lemak tanpa air. Minimum AAFCO ialah ${AAFCO.fat}%. Kandungan sebenar mungkin lebih tinggi.`));
  }
  if (top.total >= 3) {
    const { animal, total } = top;
    note.push(w(`${animal} of the first ${total} ingredients come from animals.`, `前 ${total} 种配料里，有 ${animal} 种来自动物。`, `${animal} daripada ${total} bahan pertama berasal daripada haiwan.`));
  }
  if (top.first && !isAnimal(top.first) && top.first.kind !== 'unknown') note.push(w(`The largest ingredient is ${top.first.text} (${KIND_COPY[top.first.kind].en[0].toLowerCase()}).`, `分量最多的是 ${top.first.text}（${KIND_COPY[top.first.kind].zh[0]}）。`, `Bahan terbanyak ialah ${top.first.text} (${KIND_COPY[top.first.kind].bm[0].toLowerCase()}).`));
  if (top.unnamed.length) note.push(w(`Animal source not specific: ${top.unnamed.map(i => i.text).join(', ')}.`, `动物来源写得不具体：${top.unnamed.map(i => i.text).join('、')}。`, `Sumber haiwan tidak khusus: ${top.unnamed.map(i => i.text).join(', ')}.`));
  if (list.some(i => i.kind === 'additive')) note.push(w('Contains added colour, sugar or similar.', '含有色素、糖或类似添加物。', 'Mengandungi pewarna, gula atau bahan tambahan seumpamanya.'));
  if (!top.percent) note.push(w('The label does not say how much of the main ingredients it contains.', '标签没有写主要配料各占多少。', 'Label tidak menyatakan jumlah bahan utama.'));

  const restName = !dm ? '' : dm.restIncludes.length === 2 ? w('Carbohydrate, ash and fibre', '碳水、灰分和纤维', 'Karbohidrat, abu dan serat') : dm.restIncludes[0] === 'ash' ? w('Carbohydrate and ash', '碳水和灰分', 'Karbohidrat dan abu') : dm.restIncludes[0] === 'fiber' ? w('Carbohydrate and fibre', '碳水和纤维', 'Karbohidrat dan serat') : w('Carbohydrate', '碳水', 'Karbohidrat');
  const bars = dm && dm.rest != null ? ([['protein', w('Protein', '蛋白质', 'Protein'), dm.protein], ['fat', w('Fat', '脂肪', 'Lemak'), dm.fat], ['fiber', w('Fibre', '纤维', 'Serat'), dm.fiber], ['ash', w('Ash', '灰分', 'Abu'), dm.ash], ['rest', restName, dm.rest]] as const).filter(b => b[2] != null && b[2] > 0) : [];

  return <>
    {(good.length > 0 || note.length > 0) && <div className="scan-block"><h2>{w('In plain words', '看懂重点', 'Secara ringkas')}</h2>
      <ul className="read-points">{good.map(t => <li key={t} className="read-good">{t}</li>)}{note.map(t => <li key={t} className="read-note">{t}</li>)}</ul></div>}

    {bars.length > 0 && <div className="scan-block"><h2>{w('What is left without the water', '去掉水分后的比例', 'Kandungan tanpa air')}</h2>
      <div className="read-bar" aria-hidden="true">{bars.map(([k, , v]) => <i key={k} className={`read-${k}`} style={{ flexGrow: v! }} />)}</div>
      <ul className="read-legend">{bars.map(([k, t, v]) => <li key={k}><i className={`read-${k}`} aria-hidden="true" /><span>{t}</span><b>{k === 'rest' ? w('about ', '约 ', 'kira-kira ') : ''}{round(v!)}%</b></li>)}</ul>
      <p className="scan-tip">{w('Labels give minimums (protein, fat) and maximums (fibre, water), so the real food will differ a little.', '标签上的蛋白质和脂肪通常是最低值，纤维和水分是最高值，所以实际比例会有些出入。', 'Label memberi nilai minimum (protein, lemak) dan maksimum (serat, air), jadi kandungan sebenar mungkin berbeza sedikit.')}</p></div>}

    {list.length > 0 && <div className="scan-block"><h2>{w('What each ingredient is', '每种配料是什么', 'Apakah setiap bahan')}</h2>
      <p className="scan-tip">{w('Listed from most to least by weight.', '按重量由多到少排列。', 'Disusun daripada berat paling banyak kepada paling sedikit.')}</p>
      <ol className="read-list">{list.slice(0, 10).map((i, n) => <li key={n}><div><strong>{i.text}</strong><p>{KIND_COPY[i.kind][lang][1]}</p></div><span className={`read-tag${isAnimal(i) ? ' read-tag-animal' : ''}`}>{KIND_COPY[i.kind][lang][0]}</span></li>)}</ol>
      {list.length > 10 && <details><summary>{w(`${list.length - 10} more`, `其余 ${list.length - 10} 种`, `${list.length - 10} lagi`)}</summary><p>{list.slice(10).map(i => i.text).join(', ')}</p></details>}</div>}
  </>;
}
