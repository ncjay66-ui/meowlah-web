'use client';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/locale';
import { words } from '@/lib/shopping';

/** 缩小并重新编码：上传更快，也去掉照片里的 GPS 等资料。 */
export function encode(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const scale = Math.min(1, 3000 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  const jpeg = (quality: number) => new Promise<Blob>((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('encode')), 'image/jpeg', quality));
  return jpeg(0.88).then(b => b.size > 3.8 * 1024 * 1024 ? jpeg(0.7) : b); // 后端上限 4MB
}

export async function encodeFile(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await encode(img, img.naturalWidth, img.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}

// 镜头的进阶控制还没进 TypeScript 的标准定义；浏览器各自支持不同，一律先查 capabilities 再用
type Range = { min: number; max: number };
type Caps = { focusMode?: string[]; exposureMode?: string[]; whiteBalanceMode?: string[]; zoom?: Range; torch?: boolean };
const capsOf = (track?: MediaStreamTrack): Caps => { try { return (track?.getCapabilities?.() ?? {}) as Caps; } catch { return {}; } };
// applyConstraints 每次都取代上一次的设置，所以把之前的合并进去，否则切换变焦会丢掉对焦
const applied = new WeakMap<MediaStreamTrack, Record<string, unknown>>();
async function apply(track: MediaStreamTrack | undefined, set: Record<string, unknown>) {
  if (!track) return;
  const all = { ...applied.get(track), ...set };
  applied.set(track, all);
  await track.applyConstraints({ advanced: [all as MediaTrackConstraintSet] }).catch(() => { /* 不支持就维持原样 */ });
}
const ZOOMS = [1, 1.5, 2];
const DEFAULT_ZOOM = 1.5; // 稍微放大，手机不必贴近包装，避免近到对不上焦或挡光

/** 调成适合拍小字：连续对焦、自动曝光，并稍微放大。 */
async function tuneForText(track: MediaStreamTrack | undefined): Promise<Caps> {
  const caps = capsOf(track);
  for (const mode of ['focusMode', 'exposureMode', 'whiteBalanceMode'] as const)
    if (caps[mode]?.includes('continuous')) await apply(track, { [mode]: 'continuous' });
  if (caps.zoom && caps.zoom.max >= DEFAULT_ZOOM && caps.zoom.min <= DEFAULT_ZOOM) await apply(track, { zoom: DEFAULT_ZOOM });
  return caps;
}

/** 用镜头的照片模式拍，比视频画面清楚得多。iPhone 不支持，太慢或失败时改抓画面。 */
async function fullPhoto(track: MediaStreamTrack | undefined): Promise<Blob | null> {
  const Capture = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto(): Promise<Blob> } }).ImageCapture;
  if (!Capture || !track) return null;
  try {
    const raw = await Promise.race([new Capture(track).takePhoto(), new Promise<null>(done => setTimeout(() => done(null), 4000))]);
    return raw && await encodeFile(raw);
  } catch { return null; }
}

/**
 * 全屏相机。打不开（没权限、没镜头、App 内置浏览器不支持）时调用 onUnavailable，
 * 由页面改用系统相机或相册，不能让客人卡在黑屏。
 */
export default function ScanCamera({ lang, hint, onShot, onFile, onClose, onUnavailable }: {
  lang: Lang; hint: string;
  onShot: (photo: Blob) => void; onFile: (file: File) => void; onClose: () => void; onUnavailable: () => void;
}) {
  const w = (en: string, zh: string, bm: string) => words(lang, en, zh, bm);
  const video = useRef<HTMLVideoElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [caps, setCaps] = useState<Caps>({});
  const [zoom, setZoom] = useState(1);
  const [torch, setTorch] = useState(false);
  const [shooting, setShooting] = useState(false);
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
        const found = await tuneForText(s.getVideoTracks()[0]);
        if (!active) return;
        setCaps(found); setTorch(false);
        setZoom(found.zoom && found.zoom.max >= DEFAULT_ZOOM && found.zoom.min <= DEFAULT_ZOOM ? DEFAULT_ZOOM : 1);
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

  const track = () => (video.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
  const zooms = caps.zoom ? ZOOMS.filter(z => z >= caps.zoom!.min && z <= caps.zoom!.max) : [];
  /** 点画面：重新对焦；支持的话对准点的位置。 */
  const focusAt = async (x: number, y: number) => {
    const v = video.current;
    if (!v?.videoWidth || !caps.focusMode?.includes('single-shot')) return;
    const box = v.getBoundingClientRect();
    const scale = Math.max(box.width / v.videoWidth, box.height / v.videoHeight); // object-fit: cover
    const at = (p: number, size: number, full: number) => Math.min(1, Math.max(0, ((p - size / 2) / scale + full / 2) / full));
    await apply(track(), { focusMode: 'single-shot', pointsOfInterest: [{ x: at(x - box.left, box.width, v.videoWidth), y: at(y - box.top, box.height, v.videoHeight) }] });
  };

  const shoot = async () => {
    const v = video.current;
    if (!v?.videoWidth || shooting) return;
    setShooting(true);
    try {
      const frame = await encode(v, v.videoWidth, v.videoHeight);
      onShot(await fullPhoto(track()) ?? frame);
    } catch { onUnavailable(); }
  };

  return <div className="scan-camera" role="dialog" aria-modal="true" aria-label={w('Camera', '相机', 'Kamera')} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
    <video ref={video} playsInline muted autoPlay onLoadedData={() => setReady(true)} onClick={e => void focusAt(e.clientX, e.clientY)} />
    <div className="scan-camera-top">
      <button ref={closeButton} onClick={onClose} aria-label={w('Close camera', '关闭相机', 'Tutup kamera')}>×</button>
      <p>{shooting ? w('Hold still…', '请拿稳…', 'Jangan gerak…') : hint}</p>
    </div>
    <div className="scan-camera-frame" aria-hidden="true" />
    {zooms.length > 1 && <div className="scan-camera-zoom" role="group" aria-label={w('Zoom', '变焦', 'Zum')}>{zooms.map(z => <button key={z} aria-pressed={zoom === z} onClick={() => { setZoom(z); void apply(track(), { zoom: z }); }}>{z}x</button>)}</div>}
    <div className="scan-camera-bottom">
      <label className="scan-camera-side">{w('Album', '相册', 'Album')}<input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); }} /></label>
      <button className="scan-shutter" disabled={!ready || shooting} onClick={() => void shoot()} aria-label={w('Take photo', '拍照', 'Ambil gambar')} />
      {caps.torch ? <button className="scan-camera-side" aria-pressed={torch} onClick={() => { const on = !torch; setTorch(on); void apply(track(), { torch: on }); }}>{torch ? w('Light off', '关灯', 'Tutup lampu') : w('Light on', '开灯', 'Buka lampu')}</button>
        : <span className="scan-camera-side" aria-hidden="true" />}
    </div>
  </div>;
}
