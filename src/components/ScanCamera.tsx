'use client';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/locale';
import { words } from '@/lib/shopping';

/** 缩小并重新编码：上传更快，也去掉照片里的 GPS 等资料。 */
export function encode(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const scale = Math.min(1, 2400 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('encode')), 'image/jpeg', 0.85));
}

/**
 * 全屏相机。打不开（没权限、没镜头、App 内置浏览器不支持）时调用 onUnavailable，
 * 由页面改用系统相机或相册，不能让客人卡在黑屏。
 */
export default function ScanCamera({ lang, side, onShot, onFile, onClose, onUnavailable }: {
  lang: Lang; side: 'back' | 'front';
  onShot: (photo: Blob) => void; onFile: (file: File) => void; onClose: () => void; onUnavailable: () => void;
}) {
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  const video = useRef<HTMLVideoElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const failed = useRef(onUnavailable);
  useEffect(() => { failed.current = onUnavailable; });

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (!active || document.hidden) { s.getTracks().forEach(t => t.stop()); return; }
        stop(); stream = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => { /* 画面出现时 onLoadedData 会再确认 */ }); }
      } catch { if (active) failed.current(); }
    };
    // 切到别的 App 时关掉镜头，回来再打开
    const visibility = () => { if (document.hidden) { stop(); setReady(false); } else if (!stream) void start(); };
    void start();
    document.addEventListener('visibilitychange', visibility);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    return () => { active = false; stop(); document.removeEventListener('visibilitychange', visibility); document.body.style.overflow = overflow; };
  }, []);

  const shoot = async () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    try { onShot(await encode(v, v.videoWidth, v.videoHeight)); } catch { onUnavailable(); }
  };

  return <div className="scan-camera" role="dialog" aria-modal="true" aria-label={w('Camera', '相机', 'Kamera')} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
    <video ref={video} playsInline muted autoPlay onLoadedData={() => setReady(true)} />
    <div className="scan-camera-top">
      <button ref={closeButton} onClick={onClose} aria-label={w('Close camera', '关闭相机', 'Tutup kamera')}>×</button>
      <p>{side === 'back' ? w('Fill the frame with the ingredients and analysis table', '把配料表和营养表拍满画面', 'Penuhkan bingkai dengan senarai bahan dan jadual analisis') : w('Now the front of the pack', '现在拍包装正面', 'Sekarang bahagian depan pek')}</p>
    </div>
    <div className="scan-camera-frame" aria-hidden="true" />
    <div className="scan-camera-bottom">
      <label className="scan-camera-side">{w('Album', '相册', 'Album')}<input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); }} /></label>
      <button className="scan-shutter" disabled={!ready} onClick={() => void shoot()} aria-label={w('Take photo', '拍照', 'Ambil gambar')} />
      <span className="scan-camera-side" aria-hidden="true" />
    </div>
  </div>;
}
