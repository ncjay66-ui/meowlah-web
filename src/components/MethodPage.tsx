import type { Lang } from '@/lib/locale';
import { method as M } from '@/lib/method-copy';
import CorrectionForm from './CorrectionForm';

/** 服务端组件：评分说明要出现在 HTML 里，让品牌、记者和搜索引擎都读得到。 */
export default function MethodPage({ lang }: { lang: Lang }) {
  return <div className="shop-shell scan method">
    <h1>{M.title[lang]}</h1>
    <p className="method-intro">{M.intro[lang]}</p>
    <section className="scan-block"><h2>{M.partsTitle[lang]}</h2>
      <ul className="method-parts">{M.parts.map(p => <li key={p.name.en}><b>{p.weight}</b><div><strong>{p.name[lang]}</strong><p>{p.text[lang]}</p></div></li>)}</ul>
      {M.notes.map(n => <p key={n.en} className="method-text">{n[lang]}</p>)}</section>
    <section className="scan-block"><h2>{M.limitsTitle[lang]}</h2><ul className="method-list">{M.limits.map(l => <li key={l.en}>{l[lang]}</li>)}</ul>
      <p className="method-text"><a className="scan-link" href="https://wsava.org/global-guidelines/global-nutrition-guidelines/" rel="noopener" target="_blank">WSAVA Global Nutrition Guidelines ↗</a></p></section>
    <section className="scan-block"><h2>{M.sourceTitle[lang]}</h2><p className="method-text">{M.source[lang]}</p></section>
    <section className="scan-block" id="correction"><h2>{M.formTitle[lang]}</h2><p className="method-text">{M.formIntro[lang]}</p><CorrectionForm lang={lang} /></section>
  </div>;
}
