'use client';
import { useState } from 'react';
import type { Lang } from '@/lib/locale';
import { words } from '@/lib/shopping';
import { dailyKcal, feedingCost } from '@/lib/feeding-cost';

/** 每天喂食花费。价格、重量、热量都可以改；缺哪项就请客人填，不代填。 */
export default function FeedingCostCard({ lang, kcal, kcalSource, price, grams }: {
  lang: Lang; kcal: number | null; kcalSource?: string | null; price: number | null; grams: number | null;
}) {
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  const text = (n: number | null) => n ? String(n) : '';
  const [cat, setCat] = useState('4');
  const [rm, setRm] = useState(text(price));
  const [pack, setPack] = useState(text(grams));
  const [energy, setEnergy] = useState(text(kcal));
  const kg = Number(cat), need = kg > 0 ? dailyKcal(kg) : null;
  const cost = feedingCost(kg, Number(energy), Number(rm), Number(pack));
  const range = ([a, b]: [number, number], digits: number) => a.toFixed(digits) === b.toFixed(digits) ? a.toFixed(digits) : `${a.toFixed(digits)}–${b.toFixed(digits)}`;
  const field = (label: string, value: string, set: (v: string) => void, step = 'any') => <label>{label}<input type="number" inputMode="decimal" min={0} step={step} value={value} onChange={e => set(e.target.value)} /></label>;

  return <section className="scan-block feed-cost"><h2>{w('What it costs per day', '每天喂食要花多少', 'Kos sehari')}</h2>
    <div className="feed-fields">
      <label>{w('Cat’s weight', '猫的体重', 'Berat kucing')}<select value={cat} onChange={e => setCat(e.target.value)}>{[2.5, 3, 3.5, 4, 4.5, 5, 6, 7].map(n => <option key={n} value={n}>{n} kg</option>)}</select></label>
      {field(w('Price (RM)', '价格（RM）', 'Harga (RM)'), rm, setRm)}
      {field(w('Pack weight (g)', '包装重量（克）', 'Berat pek (g)'), pack, setPack)}
      {!kcal && field(w('Energy on pack (kcal/kg)', '包装上的热量（kcal/kg）', 'Tenaga pada pek (kcal/kg)'), energy, setEnergy)}
    </div>
    {cost ? <div className="feed-result" role="status">
      <div><strong>RM {range(cost.day, 2)}</strong><span>{w('per day', '每天', 'sehari')}</span></div>
      <div><strong>RM {range(cost.month, 0)}</strong><span>{w('per 30 days', '每 30 天', 'setiap 30 hari')}</span></div>
      <div><strong>{range(cost.grams, 0)} g</strong><span>{w('food per day', '每天食量', 'makanan sehari')}</span></div>
      <div><strong>{range(cost.packDays, Number(pack) < 1000 ? 1 : 0)}</strong><span>{w('days per pack', '一包可吃天数', 'hari setiap pek')}</span></div>
    </div> : <p className="scan-tip">{kcal ? w('Enter the price and pack weight to see the cost.', '填上价格和重量就会算出来。', 'Masukkan harga dan berat pek untuk melihat kos.') : w('Fill in the boxes to see the cost. If the pack does not show energy, we cannot work it out.', '填好以上资料就会算出来。如果包装没有写热量，就无法计算。', 'Isi ruang di atas untuk melihat kos. Jika pek tidak menunjukkan tenaga, kos tidak dapat dikira.')}</p>}
    <p className="scan-tip">{need && w(`Based on ${Math.round(need.low)}–${Math.round(need.high)} kcal a day for a healthy adult cat (FEDIAF): the lower figure for indoor or neutered cats, the higher for active cats. `, `以健康成猫每天 ${Math.round(need.low)}–${Math.round(need.high)} kcal 计算（FEDIAF）：较低的适合室内或已绝育的猫，较高的适合活动量大的猫。`, `Berdasarkan ${Math.round(need.low)}–${Math.round(need.high)} kcal sehari untuk kucing dewasa yang sihat (FEDIAF): angka rendah untuk kucing dalam rumah atau dimandulkan, angka tinggi untuk kucing aktif. `)}
      {w('An estimate for one food fed alone. Follow the pack’s feeding guide and your vet.', '这是只喂这一款的估算，请以包装喂食指南和兽医建议为准。', 'Anggaran jika makanan ini sahaja diberi. Ikut panduan pada pek dan nasihat doktor haiwan.')}
      {kcal ? ` ${w('Energy', '热量', 'Tenaga')}: ${kcal} kcal/kg` : ''}{kcalSource && <> · <a className="scan-link" href={kcalSource} target="_blank" rel="noopener nofollow">{w('brand source', '品牌来源', 'sumber jenama')}</a></>}</p>
  </section>;
}
