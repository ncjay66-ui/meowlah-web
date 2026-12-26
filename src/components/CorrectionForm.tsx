'use client';
import { useState, type FormEvent } from 'react';
import type { Lang } from '@/lib/locale';
import { words } from '@/lib/shopping';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://meowlah-production.up.railway.app';

export default function CorrectionForm({ lang }: { lang: Lang }) {
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'limit'>('idle');
  const [reference, setReference] = useState('');

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    setState('busy');
    try {
      const r = await fetch(`${API}/corrections`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        relationship: text('relationship'), product: text('product'), message: text('message'), evidence_url: text('evidence_url') || null, email: text('email'), consent: f.get('consent') === 'on' }) });
      if (r.status === 429) { setState('limit'); return; }
      if (!r.ok) throw new Error();
      setReference((await r.json()).reference); setState('idle');
    } catch { setState('failed'); }
  }

  if (reference) return <p role="status" className="read-points"><span className="read-good method-done">{w('Thank you. Your request has been received. Reference: ', '谢谢，我们已收到你的申请。编号：', 'Terima kasih. Permohonan anda telah diterima. Rujukan: ')}<b>{reference}</b></span></p>;
  return <form onSubmit={send} className="method-form">
    <label>{w('You are', '你是', 'Anda ialah')}<select name="relationship" required defaultValue=""><option value="" disabled>{w('Choose', '请选择', 'Pilih')}</option><option value="brand">{w('The brand or its distributor', '品牌或代理商', 'Jenama atau pengedarnya')}</option><option value="seller">{w('A seller', '卖家', 'Penjual')}</option><option value="owner">{w('A cat owner', '猫主人', 'Pemilik kucing')}</option></select></label>
    <label>{w('Product name or MeowLah page link', '产品名称或 MeowLah 页面链接', 'Nama produk atau pautan halaman MeowLah')}<input name="product" required minLength={3} maxLength={300} /></label>
    <label>{w('What is wrong, and what should it say?', '哪里有误？正确的内容是什么？', 'Apa yang salah, dan apa yang sepatutnya?')}<textarea name="message" required minLength={10} maxLength={3000} rows={5} /></label>
    <label>{w('Link to the current label (optional)', '现行标签的链接（选填）', 'Pautan ke label semasa (pilihan)')}<input name="evidence_url" type="url" pattern="https?://.+" maxLength={600} placeholder="https://" /></label>
    <label>{w('Your email', '你的邮箱', 'E-mel anda')}<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
    <label className="scan-check"><input type="checkbox" name="consent" required /><span>{w('MeowLah may use my email to reply about this request. It is deleted when the request is closed.', '我同意 MeowLah 用我的邮箱回复这项申请。结案后邮箱会删除。', 'MeowLah boleh menggunakan e-mel saya untuk membalas permohonan ini. Ia dipadam apabila permohonan ditutup.')}</span></label>
    <button className="shop-primary scan-main" disabled={state === 'busy'}>{state === 'busy' ? w('Sending…', '提交中…', 'Menghantar…') : w('Send request', '提交申请', 'Hantar permohonan')}</button>
    {state === 'failed' && <p className="scan-error" role="alert">{w('We could not send this. Check the fields and your connection, then try again.', '提交失败。请检查内容和网络后重试。', 'Tidak dapat dihantar. Semak maklumat dan sambungan anda, kemudian cuba lagi.')}</p>}
    {state === 'limit' && <p className="scan-error" role="alert">{w('Too many requests today. Please try again tomorrow.', '今天的提交次数已满，请明天再试。', 'Terlalu banyak permohonan hari ini. Sila cuba esok.')}</p>}
  </form>;
}
