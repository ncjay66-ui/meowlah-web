'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { Product } from '@/lib/api';
import { localePath, type Lang } from '@/lib/locale';
import { hasPublishedScore, merchantLink, money, recordShoppingEvent, scoreGroupLabel, SCORED_DIMENSIONS, words, type Merchant } from '@/lib/shopping';
import { findCandidates, recommend, scanAllowedIn, type ScanLabel } from '@/lib/scan-match';
import ShoppingImage from './ShoppingImage';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://meowlah-production.up.railway.app';
const NUMBERS = ['protein', 'fat', 'moisture', 'ash', 'fiber', 'calcium', 'phosphorus'] as const;
const LIMITS = { protein: 95, fat: 70, moisture: 99, ash: 20, fiber: 15, calcium: 5, phosphorus: 5 };
type NumberKey = typeof NUMBERS[number];
type Form = Record<NumberKey | 'brand' | 'product_name' | 'category' | 'food_purpose' | 'weight_g' | 'ingredients', string> & { is_prescription: boolean };
interface ReadResult extends Partial<Record<NumberKey, number | null>> {
  readable: boolean; animal: string; brand: string; product_name: string; category: string | null;
  food_purpose: string | null; is_prescription: boolean; weight_g: number | null; ingredients: string;
}
interface Report {
  not_applicable?: boolean; grade: string; final_score: number; dimension_scores: Record<string, number>;
  dm_protein: number; dm_fat: number; not_declared: string[];
  flagged: { name_en: string; name_zh: string | null; name_bm: string | null }[];
}
const EMPTY: Form = { brand: '', product_name: '', category: '', food_purpose: '', weight_g: '', ingredients: '', protein: '', fat: '', moisture: '', ash: '', fiber: '', calcium: '', phosphorus: '', is_prescription: false };

/** 缩小并重新编码：上传更快，也去掉照片里的 GPS 等资料。 */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('encode')), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}

class ApiError extends Error {}
async function post(path: string, init: RequestInit) {
  let r: Response;
  try { r = await fetch(`${API}${path}`, { method: 'POST', ...init }); } catch { throw new ApiError('network'); }
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(typeof body?.detail?.error === 'string' ? body.detail.error : r.status === 429 ? 'busy' : r.status === 422 ? 'invalid_data' : 'server');
  return body;
}

export default function ScanLabelPage({ lang }: { lang: Lang }) {
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  const [step, setStep] = useState<'photo' | 'check' | 'result'>('photo');
  const [photos, setPhotos] = useState<{ back: Blob | null; front: Blob | null }>({ back: null, front: null });
  const [consent, setConsent] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [allowed, setAllowed] = useState(true);
  const [approved, setApproved] = useState<Product[]>([]);
  const [candidates, setCandidates] = useState<Product[]>([]);
  const [match, setMatch] = useState<Product | null>(null);
  const [label, setLabel] = useState<ScanLabel | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [keep, setKeep] = useState(false);
  const [sent, setSent] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) setAllowed(scanAllowedIn(Intl.DateTimeFormat().resolvedOptions().timeZone)); });
    fetch(`${API}/scan/products`).then(r => r.ok ? r.json() : null).then(d => { if (active && Array.isArray(d?.items)) setApproved(d.items); }).catch(() => { /* 只影响匹配，不影响评分 */ });
    return () => { active = false; };
  }, []);

  const go = (next: typeof step) => { setStep(next); setError(''); requestAnimationFrame(() => top.current?.scrollIntoView()); };
  const errorText = (code: string) => ({
    network: w('No connection. Check your internet and try again.', '网络连接失败，请检查网络后重试。', 'Tiada sambungan. Semak internet dan cuba lagi.'),
    daily_personal: w('You have reached today’s photo limit. You can still type in the label.', '你今天的拍照次数已用完，仍可手动输入标签。', 'Had gambar hari ini telah dicapai. Anda masih boleh menaip label.'),
    daily_total: w('Photo reading is full for today. You can still type in the label.', '今天的拍照识别额度已用完，仍可手动输入标签。', 'Kuota bacaan gambar hari ini telah habis. Anda masih boleh menaip label.'),
    photo_too_large: w('This photo is too large. Please retake it.', '照片太大，请重拍。', 'Gambar terlalu besar. Sila ambil semula.'),
    not_a_photo: w('This file is not a photo we can read.', '这个文件不是可以读取的照片。', 'Fail ini bukan gambar yang boleh dibaca.'),
    invalid_data: w('Some values do not look right. Please check them against the pack.', '有些数值不合理，请对照包装再检查一次。', 'Sesetengah nilai kelihatan tidak betul. Sila semak dengan pek.'),
    queue_full: w('We have many labels waiting for review. Please try again another day.', '目前待审核的标签较多，请改天再提交。', 'Banyak label sedang menunggu semakan. Sila cuba pada hari lain.'),
  } as Record<string, string>)[code] ?? w('We could not read the photo just now. Try again, or type in the label.', '暂时无法读取照片，请重试，或手动输入标签。', 'Gambar tidak dapat dibaca buat masa ini. Cuba lagi, atau taip label.');
  const fail = (e: unknown) => setError(errorText(e instanceof ApiError ? e.message : 'server'));

  async function pick(side: 'back' | 'front', file?: File) {
    if (!file) return;
    setError('');
    try { const small = await shrink(file); setPhotos(p => ({ ...p, [side]: small })); }
    catch { setError(errorText('not_a_photo')); }
  }

  async function read() {
    if (!photos.back || !consent) return;
    setBusy(true); setError('');
    try {
      const body = new FormData();
      body.append('back', photos.back, 'back.jpg');
      if (photos.front) body.append('front', photos.front, 'front.jpg');
      body.append('consent', 'true');
      const d: ReadResult = await post('/scan/read', { body });
      if (['dog', 'other'].includes(d.animal)) {
        setError(w('This pack does not look like cat food. MeowLah only scores cat food.', '这包看起来不是猫粮。MeowLah 只给猫粮评分。', 'Pek ini nampaknya bukan makanan kucing. MeowLah hanya menilai makanan kucing.'));
        return;
      }
      const text = (v: unknown) => v == null ? '' : String(v);
      setForm({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).filter(k => k !== 'is_prescription').map(k => [k, text(d[k as keyof ReadResult])])), is_prescription: d.is_prescription });
      setNotice(!d.readable ? w('Parts of the label were hard to read. Fill in the blanks, or go back and retake the photo.', '标签有些地方看不清。请补上空白处，或返回重拍。', 'Sebahagian label sukar dibaca. Isi ruang kosong, atau kembali dan ambil gambar semula.') : '');
      go('check');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  async function score(e: FormEvent) {
    e.preventDefault();
    const num = (s: string) => s.trim() === '' ? null : Number(s);
    const d: ScanLabel = {
      brand: form.brand.trim(), product_name: form.product_name.trim(), category: form.category as ScanLabel['category'],
      food_purpose: form.food_purpose as ScanLabel['food_purpose'], is_prescription: form.is_prescription,
      weight_g: num(form.weight_g), ingredients: form.ingredients.trim(),
      protein: Number(form.protein), fat: Number(form.fat), moisture: Number(form.moisture),
      ash: num(form.ash), fiber: num(form.fiber), calcium: num(form.calcium), phosphorus: num(form.phosphorus),
    };
    setBusy(true); setError('');
    try {
      setReport(await post('/scan/score', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }));
      setLabel(d); setMatch(null); setSent(false); setKeep(false);
      setCandidates(findCandidates(d.brand, d.product_name, d.weight_g, approved));
      go('result');
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  async function submit() {
    if (!label || !photos.back || !keep) return;
    setBusy(true); setError('');
    try {
      const body = new FormData();
      body.append('data', JSON.stringify(label));
      body.append('back', photos.back, 'back.jpg');
      if (photos.front) body.append('front', photos.front, 'front.jpg');
      if (match && /^[0-9a-f-]{36}$/.test(match.id)) body.append('product_id', match.id);
      body.append('consent', 'true');
      await post('/scan/submit', { body });
      setSent(true);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const restart = () => { setPhotos({ back: null, front: null }); setForm(EMPTY); setNotice(''); setReport(null); setLabel(null); setMatch(null); go('photo'); };
  const manual = () => { setNotice(''); go('check'); };
  const names: Record<NumberKey, string> = {
    protein: w('Protein', '蛋白质', 'Protein'), fat: w('Fat', '脂肪', 'Lemak'), moisture: w('Moisture', '水分', 'Kelembapan'),
    ash: w('Ash', '灰分', 'Abu'), fiber: w('Fibre', '纤维', 'Serat'), calcium: w('Calcium', '钙', 'Kalsium'), phosphorus: w('Phosphorus', '磷', 'Fosforus'),
  };
  const dimensions: Record<string, string> = {
    protein: names.protein, fat: names.fat, ingredient_quality: w('Ingredient quality', '原料质量', 'Kualiti bahan'),
    calcium_phosphorus: w('Calcium : phosphorus', '钙磷比', 'Kalsium : fosforus'), label_transparency: w('Label transparency', '标签透明度', 'Ketelusan label'),
    protein_source: w('Protein source', '蛋白来源', 'Sumber protein'), ingredient_purity: w('Ingredient purity', '原料纯净度', 'Ketulenan bahan'),
  };
  const set = (k: keyof Form, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));
  const published = match && hasPublishedScore(match) ? match : null;
  const compareScore = published?.final_score ?? report?.final_score ?? null;
  const picks = label && !label.is_prescription ? recommend(label, compareScore, match ? [match.id] : candidates.map(p => p.id)) : [];

  const shops = (p: Product) => (['shopee', 'lazada'] as Merchant[]).map(platform => {
    const link = merchantLink(p, platform);
    return link?.affiliate && <a key={platform} className={`scan-buy scan-buy-${platform}`} href={link.url} target="_blank" rel="noopener sponsored nofollow"
      onClick={() => recordShoppingEvent('affiliate_click', p.id, platform, link.kind)}>{platform === 'shopee' ? 'Shopee' : 'Lazada'} ↗</a>;
  });
  const card = (p: Product) => <article className="scan-card" key={p.id}>
    <div className="scan-card-image"><ShoppingImage key={p.image_url} url={p.image_url} name={p.name_en} /></div>
    <div><strong>{p.name_en}</strong>
      <p>{hasPublishedScore(p) ? `${scoreGroupLabel(p, lang)} ${p.grade} · ${Math.round(p.final_score!)}/100` : w('Not scored yet', '尚未评分', 'Belum dinilai')}{p.price_myr ? ` · ${money(p.price_myr)}` : ''}</p>
      <div className="scan-links">{shops(p)}<Link href={localePath(`/products/${p.id}`, lang)} prefetch={false}>{w('Details', '详情', 'Butiran')}</Link></div></div>
  </article>;

  return <div className="shop-shell scan" ref={top}>
    <header className="scan-head">
      <span className="shop-eyebrow">{w('IN THE SHOP? CHECK BEFORE YOU BUY', '逛街时，先看懂再买', 'DI KEDAI? SEMAK SEBELUM BELI')}</span>
      <h1>{w('Scan a cat food label', '拍照分析猫粮标签', 'Imbas label makanan kucing')}</h1>
      <p>{w('Photograph the ingredients and analysis table on the back. We score it with the same method as our catalogue.', '拍下包装背面的配料表和营养表，我们用和产品库相同的方法评分。', 'Ambil gambar senarai bahan dan jadual analisis di belakang pek. Kami menilainya dengan kaedah yang sama seperti katalog kami.')}</p>
      <ol className="scan-steps">{([['photo', w('Photo', '拍照', 'Gambar')], ['check', w('Check', '核对', 'Semak')], ['result', w('Result', '结果', 'Keputusan')]] as const).map(([k, t], i) => <li key={k} aria-current={step === k ? 'step' : undefined}>{i + 1}. {t}</li>)}</ol>
    </header>

    {step === 'photo' && <section>
      {allowed ? <>
        <div className="scan-photos">{(['back', 'front'] as const).map(side => <label key={side} className={`scan-photo${photos[side] ? ' scan-photo-done' : ''}`}>
          <input type="file" accept="image/*" onChange={e => { void pick(side, e.target.files?.[0]); e.target.value = ''; }} />
          <b>{side === 'back' ? w('Back of pack', '包装背面', 'Belakang pek') : w('Front of pack', '包装正面', 'Depan pek')}</b>
          <span>{photos[side] ? w('Photo added · tap to change', '已选照片 · 点一下可更换', 'Gambar ditambah · ketik untuk tukar') : side === 'back' ? w('Required: ingredients and analysis table', '必拍：配料表和营养表', 'Wajib: bahan dan jadual analisis') : w('Optional: helps us find the product', '选拍：帮助找到同一款', 'Pilihan: membantu mencari produk')}</span>
        </label>)}</div>
        <p className="scan-tip">{w('Hold the pack flat, fill the frame and avoid glare. Keep people and personal details out of the photo.', '把包装拉平、靠近拍满画面、避开反光。请不要拍到人或个人资料。', 'Ratakan pek, penuhkan bingkai dan elakkan silau. Jangan masukkan orang atau maklumat peribadi.')}</p>
        <label className="scan-check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>{w('I am 18 or older, and I agree that Google’s Gemini AI reads these photos. Google may use them to improve its products and people at Google may review them. MeowLah does not store them at this step.', '我已满 18 岁，并同意由 Google 的 Gemini AI 读取这些照片。Google 可能用它们改进产品，也可能有人工查看。MeowLah 在这一步不保存照片。', 'Saya berumur 18 tahun ke atas dan bersetuju AI Gemini Google membaca gambar ini. Google boleh menggunakannya untuk menambah baik produknya dan kakitangannya mungkin menyemaknya. MeowLah tidak menyimpannya pada langkah ini.')}</span></label>
        <button className="shop-primary scan-main" disabled={!photos.back || !consent || busy} onClick={() => void read()}>{busy ? w('Reading the label…', '正在读取标签…', 'Membaca label…') : w('Read the label', '读取标签', 'Baca label')}</button>
      </> : <p className="scan-tip">{w('Photo reading is not available in your region. You can type in the label instead.', '你所在的地区不提供照片识别，可以手动输入标签。', 'Bacaan gambar tidak tersedia di wilayah anda. Anda boleh menaip label.')}</p>}
      <button className="scan-text-button" onClick={manual}>{w('Type in the label instead', '改为手动输入', 'Taip label sendiri')}</button>
    </section>}

    {step === 'check' && <form onSubmit={score}>
      <h2>{w('Check against the pack', '请对照包装核对', 'Semak dengan pek')}</h2>
      <p className="scan-tip">{w('The score is only as good as these numbers. Leave a value blank if the pack does not show it.', '评分取决于这些数字是否正确。包装没写的请留空。', 'Skor bergantung pada nombor ini. Biarkan kosong jika tiada pada pek.')}</p>
      {notice && <p className="scan-warn" role="status">{notice}</p>}
      <div className="scan-fields">
        <label>{w('Brand', '品牌', 'Jenama')}<input value={form.brand} maxLength={100} onChange={e => set('brand', e.target.value)} /></label>
        <label>{w('Product and flavour', '产品和口味', 'Produk dan perisa')}<input value={form.product_name} maxLength={200} onChange={e => set('product_name', e.target.value)} /></label>
        <label>{w('Type *', '类型 *', 'Jenis *')}<select required value={form.category} onChange={e => set('category', e.target.value)}><option value="">{w('Choose', '请选择', 'Pilih')}</option><option value="dry">{w('Dry', '干粮', 'Kering')}</option><option value="wet">{w('Wet', '湿粮', 'Basah')}</option><option value="freeze_dried">{w('Freeze-dried', '冻干', 'Kering beku')}</option><option value="treat">{w('Treat', '零食', 'Snek')}</option></select></label>
        <label>{w('The pack says *', '包装标示 *', 'Pek menyatakan *')}<select required value={form.food_purpose} onChange={e => set('food_purpose', e.target.value)}><option value="">{w('Choose', '请选择', 'Pilih')}</option><option value="complete">{w('Complete food (main meal)', '主食 / Complete', 'Makanan lengkap')}</option><option value="complementary">{w('Complementary or treat', '辅食、零食 / Complementary', 'Pelengkap atau snek')}</option></select></label>
        <label>{w('Net weight (g)', '净重（克）', 'Berat bersih (g)')}<input inputMode="numeric" type="number" min={1} max={50000} step={1} value={form.weight_g} onChange={e => set('weight_g', e.target.value)} /></label>
      </div>
      <label className="scan-wide">{w('Ingredients *', '配料表 *', 'Bahan *')}<textarea required minLength={5} maxLength={5000} rows={6} value={form.ingredients} onChange={e => set('ingredients', e.target.value)} /></label>
      <div className="scan-numbers">{NUMBERS.map((k, i) => <label key={k}>{names[k]} %{i < 3 ? ' *' : ''}<input required={i < 3} inputMode="decimal" type="number" min={k === 'protein' ? 0.01 : 0} max={LIMITS[k]} step="any" value={form[k]} onChange={e => set(k, e.target.value)} /></label>)}</div>
      <label className="scan-check"><input type="checkbox" checked={form.is_prescription} onChange={e => set('is_prescription', e.target.checked)} /><span>{w('This is a veterinary or prescription diet', '这是兽医处方粮', 'Ini diet veterinar atau preskripsi')}</span></label>
      <button className="shop-primary scan-main" disabled={busy}>{busy ? w('Scoring…', '评分中…', 'Menilai…') : w('Show the score', '查看评分', 'Lihat skor')}</button>
      <button type="button" className="scan-text-button" onClick={() => go('photo')}>← {w('Back to photos', '返回拍照', 'Kembali ke gambar')}</button>
    </form>}

    {step === 'result' && report && label && <section>
      {report.not_applicable ? <div className="scan-warn"><strong>{w('Prescription diets are not scored.', '处方粮不参与评分。', 'Diet preskripsi tidak dinilai.')}</strong><p>{w('Please follow your vet’s advice for this food.', '请按照兽医的指示使用。', 'Sila ikut nasihat doktor haiwan anda.')}</p></div> : <div className="scan-score">
        <div className={`scan-grade scan-grade-${report.grade}`}>{report.grade}</div>
        <div><strong>{scoreGroupLabel(label, lang)} · {Math.round(report.final_score)}/100</strong><p>{[label.brand, label.product_name].filter(Boolean).join(' ')}</p>
          <small>{w('Based on the label you entered. Not checked by MeowLah.', '根据你提供的标签计算，未经 MeowLah 核实。', 'Berdasarkan label yang anda berikan. Belum disahkan oleh MeowLah.')}</small></div>
        <dl>{SCORED_DIMENSIONS[label.food_purpose].filter(k => report.dimension_scores[k] != null).map(k => <div key={k}><dt>{dimensions[k]}</dt><dd><i style={{ width: `${Math.max(2, Math.min(100, report.dimension_scores[k]))}%` }} /></dd><span>{Math.round(report.dimension_scores[k])}</span></div>)}</dl>
        <ul>
          <li>{w('Without water, protein is', '去掉水分后，蛋白质占', 'Tanpa air, protein ialah')} {report.dm_protein.toFixed(1)}%{w(' and fat is ', '，脂肪占 ', ' dan lemak ialah ')}{report.dm_fat.toFixed(1)}%</li>
          {report.not_declared.length > 0 && <li>{w('Not shown on the label: ', '标签没有写：', 'Tiada pada label: ')}{report.not_declared.map(k => names[k as NumberKey]).join(w(', ', '、', ', '))}</li>}
          {report.flagged.length > 0 && <li>{w('Ingredients to note: ', '需要留意的成分：', 'Bahan untuk diberi perhatian: ')}{report.flagged.map(f => words(lang, f.name_en, f.name_zh || f.name_en, f.name_bm || f.name_en)).join(w(', ', '、', ', '))}</li>}
        </ul>
      </div>}

      {candidates.length > 0 && !match && <div className="scan-block"><h2>{w('Is it one of these?', '是其中一款吗？', 'Adakah salah satu daripada ini?')}</h2>
        <div className="scan-candidates">{candidates.map(p => <button key={p.id} onClick={() => setMatch(p)}><span className="scan-card-image"><ShoppingImage key={p.image_url} url={p.image_url} name={p.name_en} /></span><span>{p.name_en}{p.weight_g ? ` · ${p.weight_g}g` : ''}</span></button>)}</div>
        <button className="scan-text-button" onClick={() => setCandidates([])}>{w('None of these', '都不是', 'Bukan semua ini')}</button></div>}
      {match && <div className="scan-block"><h2>{published ? w('Our checked score for this product', '这款产品的正式评分', 'Skor rasmi untuk produk ini') : w('This product in our catalogue', '产品库里的这一款', 'Produk ini dalam katalog kami')}</h2>{card(match)}<button className="scan-text-button" onClick={() => setMatch(null)}>{w('Not this one', '不是这款', 'Bukan yang ini')}</button></div>}

      {!report.not_applicable && <div className="scan-block"><h2>{w('Higher-scoring foods of the same type', '同类中评分更高的产品', 'Produk sejenis dengan skor lebih tinggi')}</h2>
        {picks.length ? <>{picks.map(card)}<p className="scan-tip">{w('Ranked by score, then price per 100g. Links are affiliate links: we may earn a commission, which never affects the order. Halal status is on each product page.', '按评分排列，同分时每 100g 较便宜的在前。以上为联盟链接，我们可能获得佣金，但不影响排序。清真状态请看各产品页。', 'Disusun mengikut skor, kemudian harga setiap 100g. Ini pautan affiliate: kami mungkin menerima komisen, tetapi ia tidak menjejaskan susunan. Status halal ada pada setiap halaman produk.')}</p></>
          : <p className="scan-tip">{w('We have no higher-scoring food of this type in the catalogue yet.', '产品库里暂时没有同类而评分更高的产品。', 'Belum ada produk sejenis dengan skor lebih tinggi dalam katalog kami.')}</p>}</div>}

      {!published && (match || !candidates.length) && photos.back && <div className="scan-block scan-share">{sent ? <p role="status"><strong>{w('Thank you! We will check the label before publishing it.', '谢谢！我们核对标签后才会公开。', 'Terima kasih! Kami akan menyemak label sebelum menerbitkannya.')}</strong></p> : <>
        <h2>{w('Help other cat owners', '帮助其他猫奴', 'Bantu pemilik kucing lain')}</h2>
        <p>{w('We do not have a checked score for this food yet. Share your label so we can review and add it.', '我们还没有这款的正式评分。提交标签，我们核对后就能加入产品库。', 'Kami belum mempunyai skor yang disahkan untuk makanan ini. Kongsi label anda supaya kami boleh menyemak dan menambahnya.')}</p>
        <label className="scan-check"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /><span>{w('I took these photos, and I agree that MeowLah stores them for review. They are deleted after review, or after 90 days.', '照片由我拍摄，我同意 MeowLah 保存照片用于审核。审核后或满 90 天即删除。', 'Saya mengambil gambar ini dan bersetuju MeowLah menyimpannya untuk semakan. Ia dipadam selepas semakan atau selepas 90 hari.')}</span></label>
        <button className="shop-primary" disabled={!keep || busy || !label.brand || label.product_name.length < 2} onClick={() => void submit()}>{busy ? w('Sending…', '提交中…', 'Menghantar…') : w('Share this label', '提交标签', 'Kongsi label ini')}</button>
        {(!label.brand || label.product_name.length < 2) && <p className="scan-tip">{w('Go back and add the brand and product name first.', '请先返回补上品牌和产品名称。', 'Kembali dan isi jenama serta nama produk dahulu.')}</p>}</>}</div>}
      <button className="scan-text-button" onClick={() => go('check')}>← {w('Correct the label', '修改标签资料', 'Betulkan label')}</button>
      <button className="scan-text-button" onClick={restart}>{w('Scan another', '再拍一款', 'Imbas yang lain')}</button>
      <p className="scan-tip">{w('Scores compare label information within one food type. They are not veterinary advice.', '评分只在同类食品之间比较标签资料，不代替兽医建议。', 'Skor membandingkan maklumat label dalam jenis yang sama. Ia bukan nasihat veterinar.')}</p>
    </section>}
    {error && <p className="scan-error" role="alert">{error}</p>}
  </div>;
}
