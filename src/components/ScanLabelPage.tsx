'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { Product } from '@/lib/api';
import { localePath, type Lang } from '@/lib/locale';
import { hasPublishedScore, merchantLink, money, recordShoppingEvent, scoreGroupLabel, SCORED_DIMENSIONS, words, type Merchant } from '@/lib/shopping';
import { findCandidates, lifeStageOf, recommend, scanAllowedIn, type ScanLabel } from '@/lib/scan-match';
import ScanCamera, { encodeFile } from './ScanCamera';
import FeedingCostCard from './FeedingCostCard';
import LabelReading from './LabelReading';
import ShoppingImage from './ShoppingImage';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://meowlah-production.up.railway.app';
const NUMBERS = ['protein', 'fat', 'moisture', 'ash', 'fiber', 'calcium', 'phosphorus'] as const;
const LIMITS = { protein: 95, fat: 70, moisture: 99, ash: 20, fiber: 15, calcium: 5, phosphorus: 5 };
type NumberKey = typeof NUMBERS[number];
type Form = Record<NumberKey | 'brand' | 'product_name' | 'category' | 'food_purpose' | 'weight_g' | 'ingredients' | 'kcal_per_kg', string> & { is_prescription: boolean };
interface ReadResult extends Partial<Record<NumberKey, number | null>> {
  readable: boolean; impossible?: boolean; unit?: string; unsure?: string[]; animal: string; brand: string; product_name: string; category: string | null;
  food_purpose: string | null; is_prescription: boolean; weight_g: number | null; ingredients: string; kcal_per_kg?: number | null;
}
interface Report {
  not_applicable?: boolean; grade: string; final_score: number; dimension_scores: Record<string, number>;
  dm_protein: number; dm_fat: number; not_declared: string[];
  flagged: { name_en: string; name_zh: string | null; name_bm: string | null; reason_en?: string | null; reason_zh?: string | null; reason_bm?: string | null }[];
}
const EMPTY: Form = { brand: '', product_name: '', category: '', food_purpose: '', weight_g: '', ingredients: '', protein: '', fat: '', moisture: '', ash: '', fiber: '', calcium: '', phosphorus: '', kcal_per_kg: '', is_prescription: false };

const CONSENT_KEY = 'ml_scan_consent';
/** 评分必需的栏位；AI 没读到的才请客人补，其余直接出结果。 */
const REQUIRED = ['category', 'food_purpose', 'ingredients', 'protein', 'fat', 'moisture'] as const;
const MAX_BACK = 4;
/** back = 重新开始拍；more = 同一包的另一面，和之前的合起来读；front = 正面 */
type Side = 'back' | 'more' | 'front';
type Photos = { back: Blob[]; front: Blob | null };

/** 投稿只存一张背面图：拍了几面就上下接成一张，方便审核。 */
async function stack(photos: Blob[]): Promise<Blob> {
  if (photos.length === 1) return photos[0];
  const images = await Promise.all(photos.map(async photo => {
    const img = new Image();
    img.src = URL.createObjectURL(photo);
    await img.decode();
    return img;
  }));
  const width = 1500, heights = images.map(i => Math.round(i.naturalHeight * width / i.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = heights.reduce((a, h) => a + h, 0);
  const ctx = canvas.getContext('2d')!;
  let y = 0;
  images.forEach((img, i) => { ctx.drawImage(img, 0, y, width, heights[i]); y += heights[i]; URL.revokeObjectURL(img.src); });
  for (const quality of [0.85, 0.65, 0.45]) {
    const out = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', quality));
    if (out && out.size < 3.8 * 1024 * 1024) return out;
  }
  throw new Error('encode');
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
  const [step, setStep] = useState<'photo' | 'more' | 'ask' | 'check' | 'result'>('photo');
  const [photos, setPhotos] = useState<Photos>({ back: [], front: null });
  const [consent, setConsent] = useState(false);
  const [camera, setCamera] = useState<Side | null>(null);
  const [noCamera, setNoCamera] = useState(false);
  const [preview, setPreview] = useState('');
  const [unclear, setUnclear] = useState(false);
  /** 包装上有、但 AI 几次读得不一样的栏位。客人补上后就不再算。 */
  const [unsure, setUnsure] = useState<string[]>([]);
  const [impossible, setImpossible] = useState(false);
  const [converted, setConverted] = useState(false);
  const [fromPhoto, setFromPhoto] = useState(false);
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
    queueMicrotask(() => {
      if (!active) return;
      const ok = scanAllowedIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
      setAllowed(ok);
      let agreed = false;
      try { agreed = localStorage.getItem(CONSENT_KEY) === '1'; } catch { /* 无痕模式：每次都问 */ }
      if (!ok || !agreed) return;
      setConsent(true);
      // 手机上同意过就直接开相机；电脑多半要选图，不自动开镜头
      if (window.matchMedia('(pointer: coarse)').matches) setCamera('back');
    });
    fetch(`${API}/scan/products`).then(r => r.ok ? r.json() : null).then(d => { if (active && Array.isArray(d?.items)) setApproved(d.items); }).catch(() => { /* 只影响匹配，不影响评分 */ });
    return () => { active = false; };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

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

  function agree(value: boolean) {
    setConsent(value);
    try { if (value) localStorage.setItem(CONSENT_KEY, '1'); else localStorage.removeItem(CONSENT_KEY); } catch { /* 只影响下次是否再问 */ }
  }

  /** 拍完或选完照片就直接识别，不需要再按一次。 */
  async function handlePhoto(side: Side, photo: Blob) {
    const next: Photos = side === 'front' ? { ...photos, front: photo } : { back: side === 'more' ? [...photos.back, photo].slice(-MAX_BACK) : [photo], front: side === 'more' ? photos.front : null };
    setCamera(null); setPhotos(next); setPreview(URL.createObjectURL(photo));
    if (next.back.length) await read(next, side);
  }
  async function pick(side: Side, file?: File) {
    if (!file) return;
    setCamera(null); setError('');
    let small: Blob;
    try { small = await encodeFile(file); } catch { setError(errorText('not_a_photo')); return; }
    await handlePhoto(side, small);
  }

  async function read(shots: Photos, side: Side) {
    // 加拍失败时，保留原来读到的，也不留下那张没用的照片
    const stay = () => { if (side === 'back') return; setPhotos(photos); setStep(side === 'front' ? 'result' : 'more'); };
    setBusy(true); setError(''); setStep('photo');
    try {
      const body = new FormData();
      shots.back.forEach(p => body.append('back', p, 'back.jpg'));
      if (shots.front) body.append('front', shots.front, 'front.jpg');
      body.append('consent', 'true');
      const d: ReadResult = await post('/scan/read', { body });
      if (['dog', 'other'].includes(d.animal)) {
        setError(w('This pack does not look like cat food. MeowLah only scores cat food.', '这包看起来不是猫粮。MeowLah 只给猫粮评分。', 'Pek ini nampaknya bukan makanan kucing. MeowLah hanya menilai makanan kucing.'));
        stay(); return;
      }
      const text = (v: unknown) => v == null ? '' : String(v);
      const filled: Form = { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).filter(k => k !== 'is_prescription').map(k => [k, text(d[k as keyof ReadResult])])), is_prescription: d.is_prescription };
      if (!filled.ingredients && !filled.protein && !filled.fat) {
        setError(!d.readable ? w('This photo is not clear enough to read reliably, so we did not score it. Hold steady, tap the text to focus, and try again.', '照片不够清楚，读出来的内容不可靠，所以没有评分。请拿稳手机，点一下文字对焦再拍。', 'Gambar ini tidak cukup jelas untuk dibaca dengan tepat, jadi kami tidak memberi skor. Pegang dengan stabil, ketik teks untuk fokus, dan cuba lagi.') : w('We could not find an ingredient list or analysis table in this photo. Move closer and try again.', '照片里找不到配料表或营养表。请靠近一点再拍。', 'Senarai bahan atau jadual analisis tidak ditemui dalam gambar ini. Dekatkan kamera dan cuba lagi.'));
        stay(); return;
      }
      setForm(filled); setFromPhoto(true);
      setUnclear(!d.readable); setUnsure(d.unsure ?? []); setImpossible(!!d.impossible); setConverted(['per_serving', 'g_per_kg'].includes(d.unit ?? ''));
      // 还缺配料或主要数字：说明缺什么，请客人再拍那一面，不丢整张表格给客人
      if (REQUIRED.slice(2).some(k => !filled[k].trim())) { go('more'); return; }
      if (!filled.category || !filled.food_purpose) { go('ask'); return; }
      await scoreForm(filled);
    } catch (e) { fail(e); stay(); } finally { setBusy(false); }
  }

  async function scoreForm(f: Form) {
    const num = (s: string) => s.trim() === '' ? null : Number(s);
    const d: ScanLabel = {
      brand: f.brand.trim(), product_name: f.product_name.trim(), category: f.category as ScanLabel['category'],
      food_purpose: f.food_purpose as ScanLabel['food_purpose'], is_prescription: f.is_prescription,
      weight_g: num(f.weight_g), ingredients: f.ingredients.trim(),
      protein: Number(f.protein), fat: Number(f.fat), moisture: Number(f.moisture),
      ash: num(f.ash), fiber: num(f.fiber), calcium: num(f.calcium), phosphorus: num(f.phosphorus), kcal_per_kg: num(f.kcal_per_kg),
    };
    setReport(await post('/scan/score', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }));
    setLabel(d); setMatch(null); setSent(false); setKeep(false);
    setCandidates(findCandidates(d.brand, d.product_name, d.weight_g, approved));
    go('result');
  }

  async function answer(k: 'category' | 'food_purpose', v: string) {
    const f = { ...form, [k]: v };
    setForm(f);
    if (!f.category || !f.food_purpose) return;
    setBusy(true); setError('');
    try { await scoreForm(f); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  async function score(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await scoreForm(form); } catch (err) { fail(err); } finally { setBusy(false); }
  }

  async function submit() {
    if (!label || !photos.back.length || !keep) return;
    setBusy(true); setError('');
    try {
      const body = new FormData();
      body.append('data', JSON.stringify(label));
      body.append('back', await stack(photos.back), 'back.jpg');
      if (photos.front) body.append('front', photos.front, 'front.jpg');
      if (match && /^[0-9a-f-]{36}$/.test(match.id)) body.append('product_id', match.id);
      body.append('consent', 'true');
      await post('/scan/submit', { body });
      setSent(true);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const restart = () => {
    setPhotos({ back: [], front: null }); setPreview(''); setForm(EMPTY); setNotice(''); setReport(null); setLabel(null); setMatch(null); setFromPhoto(false); go('photo');
    if (allowed && consent && !noCamera) setCamera('back');
  };
  const again = useRef(restart);
  useEffect(() => { again.current = () => { if (!busy) restart(); }; });
  useEffect(() => {
    const listen = () => again.current();
    window.addEventListener('meowlah:scan', listen);
    return () => window.removeEventListener('meowlah:scan', listen);
  }, []);
  const manual = () => { setNotice(''); setUnclear(false); setImpossible(false); if (step === 'photo') setUnsure([]); if (step === 'photo') setFromPhoto(false); go('check'); };
  const names: Record<NumberKey, string> = {
    protein: w('Protein', '蛋白质', 'Protein'), fat: w('Fat', '脂肪', 'Lemak'), moisture: w('Moisture', '水分', 'Kelembapan'),
    ash: w('Ash', '灰分', 'Abu'), fiber: w('Fibre', '纤维', 'Serat'), calcium: w('Calcium', '钙', 'Kalsium'), phosphorus: w('Phosphorus', '磷', 'Fosforus'),
  };
  const dimensions: Record<string, string> = {
    protein: names.protein, fat: names.fat, ingredient_quality: w('Animal protein position', '动物蛋白排位', 'Kedudukan protein haiwan'),
    calcium_phosphorus: w('Calcium : phosphorus', '钙磷比', 'Kalsium : fosforus'), label_transparency: w('Label transparency', '标签透明度', 'Ketelusan label'),
    protein_source: w('Animal protein position', '动物蛋白排位', 'Kedudukan protein haiwan'), ingredient_purity: w('Additive check', '添加物检查', 'Semakan bahan tambahan'),
  };
  const noIngredients = !form.ingredients.trim();
  const missingNumbers = (['protein', 'fat', 'moisture'] as const).filter(k => !form[k].trim());
  const missingHint = noIngredients && missingNumbers.length ? w('Move close to the ingredients and analysis table', '靠近配料表和营养表，拍满画面', 'Dekatkan pada senarai bahan dan jadual analisis')
    : noIngredients ? w('Now the ingredient list', '现在拍配料表', 'Sekarang senarai bahan')
    : missingNumbers.length === 1 && missingNumbers[0] === 'moisture' ? w('Now the side that shows moisture', '现在拍写有水分（Moisture）的那一面', 'Sekarang sisi yang menunjukkan kelembapan (Moisture)') : w('Now the analysis table (protein, fat, moisture)', '现在拍营养表（蛋白质、脂肪、水分）', 'Sekarang jadual analisis (protein, lemak, kelembapan)');
  const set = (k: keyof Form, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));
  const doubtful = NUMBERS.filter(k => unsure.includes(k) && label?.[k] == null);
  const undeclared = (report?.not_declared ?? []).filter(k => !doubtful.includes(k as NumberKey));
  const list = (keys: readonly string[]) => keys.map(k => names[k as NumberKey]).join(w(', ', '、', ', '));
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
      <ol className="scan-steps">{([['photo', w('Photo', '拍照', 'Gambar')], ['check', w('Check', '核对', 'Semak')], ['result', w('Result', '结果', 'Keputusan')]] as const).map(([k, t], i) => <li key={k} aria-current={(step === 'ask' || step === 'more' ? 'check' : step) === k ? 'step' : undefined}>{i + 1}. {t}</li>)}</ol>
    </header>

    {camera && <ScanCamera lang={lang} hint={camera === 'front' ? w('Now the front of the pack', '现在拍包装正面', 'Sekarang bahagian depan pek') : camera === 'more' ? missingHint : w('Move close to the ingredients and analysis table', '靠近配料表和营养表，拍满画面', 'Dekatkan pada senarai bahan dan jadual analisis')} onShot={photo => void handlePhoto(camera, photo)} onFile={file => void pick(camera, file)} onClose={() => setCamera(null)}
      onUnavailable={() => { setCamera(null); setNoCamera(true); }} />}

    {step === 'photo' && <section>
      {busy ? <div className="scan-reading" role="status">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && <img src={preview} alt="" />}
        <strong>{w('Reading the label…', '正在读取标签…', 'Membaca label…')}</strong><p>{w('This usually takes a few seconds.', '通常需要几秒钟。', 'Biasanya mengambil beberapa saat.')}</p></div>
      : allowed ? <>
        <label className="scan-check"><input type="checkbox" checked={consent} onChange={e => agree(e.target.checked)} /><span>{w('I am 18 or older, and I agree that Google’s Gemini AI reads these photos. Google may use them to improve its products and people at Google may review them. MeowLah does not store them at this step.', '我已满 18 岁，并同意由 Google 的 Gemini AI 读取这些照片。Google 可能用它们改进产品，也可能有人工查看。MeowLah 在这一步不保存照片。', 'Saya berumur 18 tahun ke atas dan bersetuju AI Gemini Google membaca gambar ini. Google boleh menggunakannya untuk menambah baik produknya dan kakitangannya mungkin menyemaknya. MeowLah tidak menyimpannya pada langkah ini.')}</span></label>
        {noCamera ? <>
          <p className="scan-warn" role="status">{w('We could not open the camera inside this page. Allow camera access in your browser, or use the button below.', '无法在页面里打开相机。请在浏览器允许使用相机，或用下面的按钮。', 'Kamera tidak dapat dibuka dalam halaman ini. Benarkan akses kamera dalam pelayar, atau gunakan butang di bawah.')}</p>
          <label className={`shop-primary scan-main scan-file${consent ? '' : ' scan-file-off'}`}>{w('Take a photo', '拍照', 'Ambil gambar')}<input type="file" accept="image/*" capture="environment" disabled={!consent} onChange={e => { void pick('back', e.target.files?.[0]); e.target.value = ''; }} /></label>
        </> : <button className="shop-primary scan-main" disabled={!consent} onClick={() => { setError(''); setCamera('back'); }}>{w('Open camera', '打开相机', 'Buka kamera')}</button>}
        <label className={`scan-text-button scan-file${consent ? '' : ' scan-file-off'}`}>{w('Choose from album', '从相册选择', 'Pilih dari album')}<input type="file" accept="image/*" disabled={!consent} onChange={e => { void pick('back', e.target.files?.[0]); e.target.value = ''; }} /></label>
        <p className="scan-tip">{w('Photograph the back of the pack: hold it flat, fill the frame and avoid glare. Keep people and personal details out of the photo.', '拍包装背面：拉平、靠近拍满画面、避开反光。请不要拍到人或个人资料。', 'Ambil gambar belakang pek: ratakan, penuhkan bingkai dan elakkan silau. Jangan masukkan orang atau maklumat peribadi.')}</p>
      </> : <p className="scan-tip">{w('Photo reading is not available in your region. You can type in the label instead.', '你所在的地区不提供照片识别，可以手动输入标签。', 'Bacaan gambar tidak tersedia di wilayah anda. Anda boleh menaip label.')}</p>}
      {!busy && <button className="scan-text-button" onClick={manual}>{w('Type in the label instead', '改为手动输入', 'Taip label sendiri')}</button>}
    </section>}

    {step === 'more' && <section className="scan-block"><h2>{w('One more photo needed', '还差一张照片', 'Perlu satu gambar lagi')}</h2>
      {impossible && <div className="scan-warn" role="status"><strong>{w('The numbers on this label do not add up.', '这张标签的数字不合理。', 'Nombor pada label ini tidak munasabah.')}</strong><p>{w('Protein, fat, carbohydrate and the rest come to more than 100% of the food, so we cannot score it. Photograph the analysis table on the actual pack.', '蛋白质、脂肪、碳水等加起来超过了食品本身的 100%，所以不能评分。请拍实物包装上的营养表。', 'Jumlah protein, lemak, karbohidrat dan lain-lain melebihi 100% makanan, jadi kami tidak dapat memberi skor. Ambil gambar jadual analisis pada pek sebenar.')}</p></div>}
      <ul className="scan-found">
        <li className={noIngredients ? '' : 'scan-ok'}>{noIngredients ? w('Ingredient list: not found yet', '配料表：还没读到', 'Senarai bahan: belum ditemui') : w('Ingredient list: read', '配料表：已读到', 'Senarai bahan: telah dibaca')}</li>
        {(['protein', 'fat', 'moisture'] as const).map(k => <li key={k} className={form[k].trim() ? 'scan-ok' : ''}>{names[k]}{form[k].trim() ? `: ${form[k]}%` : w(': not found yet', '：还没读到', ': belum ditemui')}</li>)}
      </ul>
      <p className="scan-tip">{w('These are often on another side of the pack. We keep what we already read.', '配料表和营养表常常在包装的不同面。已经读到的会保留。', 'Maklumat ini selalunya di sisi lain pek. Kami simpan apa yang telah dibaca.')}</p>
      {noCamera ? <label className="shop-primary scan-main scan-file">{missingHint}<input type="file" accept="image/*" capture="environment" onChange={e => { void pick('more', e.target.files?.[0]); e.target.value = ''; }} /></label>
        : <button className="shop-primary scan-main" onClick={() => setCamera('more')}>{missingHint}</button>}
      <button className="scan-text-button" onClick={manual}>{w('The pack does not show it, or I want to type it', '包装没写，或想自己填', 'Tiada pada pek, atau saya mahu menaipnya')}</button></section>}

    {step === 'ask' && <section className="scan-block scan-ask"><h2>{!form.category ? w('What type of food is this?', '这是哪一种？', 'Apakah jenis makanan ini?') : w('What does the pack say?', '包装上写的是？', 'Apakah yang tertulis pada pek?')}</h2>
      <div>{(!form.category ? [['dry', w('Dry', '干粮', 'Kering')], ['wet', w('Wet', '湿粮', 'Basah')], ['freeze_dried', w('Freeze-dried', '冻干', 'Kering beku')], ['treat', w('Treat', '零食', 'Snek')]]
        : [['complete', w('Complete food, main meal', '主食 / Complete', 'Makanan lengkap')], ['complementary', w('Complementary or treat', '辅食、零食 / Complementary', 'Pelengkap atau snek')]]).map(([v, t]) =>
        <button key={v} disabled={busy} onClick={() => void answer(form.category ? 'food_purpose' : 'category', v)}>{t}</button>)}</div>
      <p className="scan-tip">{w('The photo did not show this, and it decides how the food is scored.', '照片里没有写，但这会决定用哪一套标准评分。', 'Gambar tidak menunjukkannya, tetapi ia menentukan cara makanan dinilai.')}</p></section>}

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
        <label>{w('Energy (kcal/kg)', '热量（kcal/kg）', 'Tenaga (kcal/kg)')}<input inputMode="numeric" type="number" min={200} max={7000} step={1} value={form.kcal_per_kg} onChange={e => set('kcal_per_kg', e.target.value)} /></label>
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
          <small>{fromPhoto ? w('Read from your photo by AI, not checked by MeowLah. Compare the numbers below with the pack.', 'AI 读取自你的照片，未经 MeowLah 核实。请拿下面的数字和包装对一下。', 'Dibaca oleh AI daripada gambar anda, belum disahkan oleh MeowLah. Bandingkan nombor di bawah dengan pek.') : w('Based on the label you entered. Not checked by MeowLah.', '根据你提供的标签计算，未经 MeowLah 核实。', 'Berdasarkan label yang anda berikan. Belum disahkan oleh MeowLah.')}</small></div>
        <dl>{SCORED_DIMENSIONS[label.food_purpose].filter(k => report.dimension_scores[k] != null).map(k => <div key={k}><dt>{dimensions[k]}</dt><dd><i style={{ width: `${Math.max(2, Math.min(100, report.dimension_scores[k]))}%` }} /></dd><span>{Math.round(report.dimension_scores[k])}</span></div>)}</dl>
        <ul>
          {undeclared.length > 0 && <li>{w('Not shown on the label: ', '标签没有写：', 'Tiada pada label: ')}{list(undeclared)}</li>}
          {doubtful.length > 0 && <li>{w('On the label but not clear in the photo: ', '标签上有，但照片里看不清：', 'Ada pada label tetapi tidak jelas dalam gambar: ')}{list(doubtful)}</li>}
          {report.flagged.map(f => { const note = words(lang, f.reason_en ?? '', f.reason_zh ?? '', f.reason_bm ?? ''); return <li key={f.name_en}><b>{words(lang, f.name_en, f.name_zh || f.name_en, f.name_bm || f.name_en)}</b>{note && w(`: ${note}`, `：${note}`, `: ${note}`)}</li>; })}
        </ul>
      </div>}

      {fromPhoto && unclear && <div className="scan-warn"><strong>{doubtful.length ? `${w('Hard to read: ', '看不太清楚：', 'Sukar dibaca: ')}${list(doubtful)}` : w('Some text was hard to read.', '有些字看不太清楚。', 'Sesetengah teks sukar dibaca.')}</strong><p>{doubtful.length ? w('We left it blank instead of guessing. Tap “Something wrong? Correct it” to add it from the pack.', '我们没有猜，先留空。可以点「有错？点这里修改」照包装补上。', 'Kami biarkan kosong dan tidak meneka. Ketik “Ada kesilapan? Betulkan” untuk mengisinya daripada pek.') : w('Compare the numbers below with the pack, or take a clearer photo.', '请拿下面的数字和包装对一下，或再拍清楚一点。', 'Bandingkan nombor di bawah dengan pek, atau ambil gambar yang lebih jelas.')}</p></div>}
      <div className="scan-block"><h2>{w('On the label', '标签上写的', 'Pada label')}</h2>
        <ul className="scan-values">{NUMBERS.filter(k => label[k] != null).map(k => <li key={k}><span>{names[k]}</span><b>{label[k]}%</b></li>)}</ul>
        {fromPhoto && converted && <p className="scan-tip">{w('This label lists grams, not percentages. We converted them.', '这张标签写的是克数，已换算成百分比。', 'Label ini menggunakan gram, bukan peratus. Kami telah menukarkannya.')}</p>}
        <div className="scan-links"><button onClick={() => { setNotice(''); go('check'); }}>{w('Something wrong? Correct it', '有错？点这里修改', 'Ada kesilapan? Betulkan')}</button>
          {fromPhoto && !photos.front && allowed && (noCamera ? <label className="scan-file">{w('Add front photo', '加拍正面找同款', 'Tambah gambar depan')}<input type="file" accept="image/*" capture="environment" onChange={e => { void pick('front', e.target.files?.[0]); e.target.value = ''; }} /></label>
            : <button onClick={() => setCamera('front')}>{w('Add front photo to find the product', '加拍正面找同款', 'Tambah gambar depan untuk mencari produk')}</button>)}</div></div>

      {label.food_purpose === 'complete' && !label.is_prescription && lifeStageOf(label.product_name) !== 'kitten' && <FeedingCostCard key={`${label.kcal_per_kg}-${label.weight_g}`} lang={lang} kcal={label.kcal_per_kg} price={null} grams={label.weight_g} />}

      <LabelReading lang={lang} numbers={label} ingredients={label.ingredients} complete={label.food_purpose === 'complete' && !label.is_prescription} kitten={lifeStageOf(label.product_name) === 'kitten'} />

      {candidates.length > 0 && !match && <div className="scan-block"><h2>{w('Is it one of these?', '是其中一款吗？', 'Adakah salah satu daripada ini?')}</h2>
        <div className="scan-candidates">{candidates.map(p => <button key={p.id} onClick={() => setMatch(p)}><span className="scan-card-image"><ShoppingImage key={p.image_url} url={p.image_url} name={p.name_en} /></span><span>{p.name_en}{p.weight_g ? ` · ${p.weight_g}g` : ''}</span></button>)}</div>
        <button className="scan-text-button" onClick={() => setCandidates([])}>{w('None of these', '都不是', 'Bukan semua ini')}</button></div>}
      {match && <div className="scan-block"><h2>{published ? w('Our checked score for this product', '这款产品的正式评分', 'Skor rasmi untuk produk ini') : w('This product in our catalogue', '产品库里的这一款', 'Produk ini dalam katalog kami')}</h2>{card(match)}<button className="scan-text-button" onClick={() => setMatch(null)}>{w('Not this one', '不是这款', 'Bukan yang ini')}</button></div>}

      {!report.not_applicable && <div className="scan-block"><h2>{w('Higher-scoring foods of the same type', '同类中评分更高的产品', 'Produk sejenis dengan skor lebih tinggi')}</h2>
        {picks.length ? <>{picks.map(card)}<p className="scan-tip">{w('Ranked by score, then price per 100g. Links are affiliate links: we may earn a commission, which never affects the order. Halal status is on each product page.', '按评分排列，同分时每 100g 较便宜的在前。以上为联盟链接，我们可能获得佣金，但不影响排序。清真状态请看各产品页。', 'Disusun mengikut skor, kemudian harga setiap 100g. Ini pautan affiliate: kami mungkin menerima komisen, tetapi ia tidak menjejaskan susunan. Status halal ada pada setiap halaman produk.')}</p></>
          : <p className="scan-tip">{w('We have no higher-scoring food of this type in the catalogue yet.', '产品库里暂时没有同类而评分更高的产品。', 'Belum ada produk sejenis dengan skor lebih tinggi dalam katalog kami.')}</p>}</div>}

      {!published && (match || !candidates.length) && photos.back.length > 0 && <div className="scan-block scan-share">{sent ? <p role="status"><strong>{w('Thank you! We will check the label before publishing it.', '谢谢！我们核对标签后才会公开。', 'Terima kasih! Kami akan menyemak label sebelum menerbitkannya.')}</strong></p> : <>
        <h2>{w('Help other cat owners', '帮助其他猫奴', 'Bantu pemilik kucing lain')}</h2>
        <p>{w('We do not have a checked score for this food yet. Share your label so we can review and add it.', '我们还没有这款的正式评分。提交标签，我们核对后就能加入产品库。', 'Kami belum mempunyai skor yang disahkan untuk makanan ini. Kongsi label anda supaya kami boleh menyemak dan menambahnya.')}</p>
        <label className="scan-check"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /><span>{w('I checked the numbers above against the pack. I took these photos, and I agree that MeowLah stores them for review. They are deleted after review, or after 90 days.', '我已对照包装核对上面的数字。照片由我拍摄，我同意 MeowLah 保存照片用于审核。审核后或满 90 天即删除。', 'Saya telah menyemak nombor di atas dengan pek. Saya mengambil gambar ini dan bersetuju MeowLah menyimpannya untuk semakan. Ia dipadam selepas semakan atau selepas 90 hari.')}</span></label>
        <button className="shop-primary" disabled={!keep || busy || !label.brand || label.product_name.length < 2} onClick={() => void submit()}>{busy ? w('Sending…', '提交中…', 'Menghantar…') : w('Share this label', '提交标签', 'Kongsi label ini')}</button>
        {(!label.brand || label.product_name.length < 2) && <p className="scan-tip">{w('Tap “Something wrong? Correct it” and add the brand and product name first.', '请先点「有错？点这里修改」补上品牌和产品名称。', 'Ketik “Ada kesilapan? Betulkan” dan isi jenama serta nama produk dahulu.')}</p>}</>}</div>}
      <button className="shop-primary scan-main" onClick={restart}>{w('Scan another', '再拍一款', 'Imbas yang lain')}</button>
      <p className="scan-tip">{w('Scores compare label information within one food type. They are not veterinary advice.', '评分只在同类食品之间比较标签资料，不代替兽医建议。', 'Skor membandingkan maklumat label dalam jenis yang sama. Ia bukan nasihat veterinar.')} <Link href={localePath('/how-we-score', lang)} className="scan-link">{w('How we score', '评分方法', 'Cara kami menilai')}</Link></p>
    </section>}
    {error && <p className="scan-error" role="alert">{error}</p>}
  </div>;
}
