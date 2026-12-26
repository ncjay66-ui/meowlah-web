'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLang, useTrans } from '@/lib/language';
import { localePath } from '@/lib/locale';

// Community features remain available at /community after the root becomes the product page.
const go = (hash: string) => { window.location.href = `/community${hash}`; };

/**
 * 底栏
 * ────────────────────────────────────────────────────────────────
 * ⚠️ 这一份和 meowlah-prod/community.html 里的 `.bottom-nav` 是**两份实现**
 *    （一份 Next.js 组件，一份内嵌 CSS），用户在 /products 和 /community
 *    之间切换时看到的是不同的代码渲染出来的同一条栏。所以下面这组常量
 *    必须和那边的 CSS 逐项对齐，否则切页时底栏会"跳"一下。
 *
 *    对齐项：栏高 60 · 内容宽 640 居中 · 图标 22 · 标签 10px/700
 *            FAB 60×48 圆角 14 · 选中 #1B2A41 · 未选中 #9A9A9A
 *
 *    改动前先看 community.html 里 `.bottom-nav` 上方的注释。
 */
const NAV_H = 60;        // community.html: --nav-h
const NAV_MAX = 640;     // community.html: --nav-max
const ACTIVE = '#1B2A41';   // community.html: --primary
const IDLE = '#9A9A9A';     // community.html: --text3
const BORDER = '#EEEBE6';   // community.html: --border

const itemCls = 'flex-1 flex flex-col items-center justify-center gap-[3px] transition-colors';
const itemStyle = { fontSize: 10, fontWeight: 700, fontFamily: 'inherit' } as const;

export default function BottomNav() {
  const tr = useTrans();
  const { lang } = useLang();
  const scanning = /^(\/(ms|zh))?\/scan\/?$/.test(usePathname());

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 bg-white z-50 flex items-center"
      style={{
        height: NAV_H,
        borderTop: `1px solid ${BORDER}`,
        // 底色通栏、图标收到中间 —— 和 community.html 用的是同一个写法。
        // 5 个图标摊在整个宽屏上会散得互相找不到。
        paddingInline: `max(0px, calc((100% - ${NAV_MAX}px) / 2))`,
      }}
    >
      {/* Products — 除拍照页外都是选中态 */}
      <button
        onClick={() => { window.location.href = '/products?scope=recommended'; }}
        className={itemCls}
        style={{ ...itemStyle, color: scanning ? IDLE : ACTIVE }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none">
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="8" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
          <rect x="13" y="13" width="8" height="8" rx="2" />
        </svg>
        {tr('nav.products')}
      </button>

      {/* Share */}
      <button onClick={() => go('#home')} className={itemCls} style={{ ...itemStyle, color: IDLE }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z" />
          <path d="M9 21V12h6v9" />
        </svg>
        {tr('nav.home')}
      </button>

      {/* 拍照分析 — 中央 FAB，全站主打功能。圆角方形而不是圆形，和 community.html 对齐 */}
      <div className="flex-1 flex items-center justify-center h-full">
        <Link
          href={localePath('/scan', lang)}
          aria-current={scanning ? 'page' : undefined}
          // 已经在拍照页时，再点一次 = 重新打开相机
          onClick={e => { if (scanning) { e.preventDefault(); window.dispatchEvent(new Event('meowlah:scan')); } }}
          className="flex flex-col items-center justify-center transition-transform active:scale-95"
          style={{
            width: 60, height: 48, gap: 2, borderRadius: 14,
            background: ACTIVE, textDecoration: 'none',
            boxShadow: '0 3px 10px rgba(27,42,65,.32)',
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>
          </svg>
          <span style={{ fontSize: 10, fontWeight: 800, lineHeight: 1, color: '#fff' }}>
            {tr('nav.scan')}
          </span>
        </Link>
      </div>

      {/* Cats */}
      <button onClick={() => go('#cats')} className={itemCls} style={{ ...itemStyle, color: IDLE }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6V3l3 3" />
          <path d="M20 6V3l-3 3" />
          <path d="M12 3C7.03 3 3 7.03 3 12s4.03 9 9 9 9-4.03 9-9-4.03-9-9-9z" />
          <circle cx="9" cy="12" r="1" fill="currentColor" />
          <circle cx="15" cy="12" r="1" fill="currentColor" />
          <path d="M9.5 16c.83.63 2.17.63 3 0" strokeLinecap="round" />
        </svg>
        {tr('nav.cats')}
      </button>

      {/* Me */}
      <button onClick={() => go('#profile')} className={itemCls} style={{ ...itemStyle, color: IDLE }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 3.58-7 8-7s8 3 8 7" />
        </svg>
        {tr('nav.me')}
      </button>
    </nav>
  );
}
