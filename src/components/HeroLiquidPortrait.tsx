import { useEffect, useRef, useState } from 'react';
import type { I18nDict, ServiceDivision, SiteSettings, SiteTheme } from '../types.ts';

interface HeroLiquidPortraitProps {
  theme: SiteTheme;
  settings: SiteSettings;
  dict: I18nDict;
  services: ServiceDivision[];
  onRequestQuote: () => void;
  onExploreServices: () => void;
  onSelectService: (svc: ServiceDivision) => void;
  onScrollDown: () => void;
}

interface Point {
  x: number;
  y: number;
}

export function HeroLiquidPortrait({
  theme,
  settings,
  dict,
  services,
  onRequestQuote,
  onExploreServices,
  onSelectService,
  onScrollDown,
}: HeroLiquidPortraitProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgError, setImgError] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);

  const focalY = Number.isFinite(theme.heroFocalY) ? theme.heroFocalY : 22;
  const activeService = services[carouselIdx % Math.max(1, services.length)];

  useEffect(() => {
    setImgError(false);
  }, [theme.heroBaseImage, theme.heroRevealImage]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coverCanvas = document.createElement('canvas');
    const coverCtx = coverCanvas.getContext('2d');
    const brushCanvas = document.createElement('canvas');
    const brushCtx = brushCanvas.getContext('2d');
    if (!coverCtx || !brushCtx) return;

    const revealImg = new Image();
    revealImg.crossOrigin = 'anonymous';
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const BRUSH_RADIUS = 148;
    let radiusPx = BRUSH_RADIUS * dpr;
    const points: Point[] = [];
    let lastPt: Point | null = null;
    let idleFrames = 141;
    let isTouchInteraction = false;
    let rafId = 0;

    function drawFocalCover(
      targetCtx: CanvasRenderingContext2D,
      img: HTMLImageElement,
      cw: number,
      ch: number,
      fx: number,
      fy: number
    ) {
      if (!img.complete || img.naturalWidth === 0) return;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const scale = Math.max(cw / iw, ch / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      targetCtx.clearRect(0, 0, cw, ch);
      targetCtx.drawImage(img, (cw - dw) * fx, (ch - dh) * fy, dw, dh);
    }

    function rebuildCanvases() {
      if (!stage || !canvas || !coverCtx || !brushCtx) return;
      const rect = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.round(rect.width * dpr));
      const ch = Math.max(1, Math.round(rect.height * dpr));
      canvas.width = cw;
      canvas.height = ch;
      coverCanvas.width = cw;
      coverCanvas.height = ch;
      radiusPx = BRUSH_RADIUS * dpr;
      const diam = Math.ceil(radiusPx * 2);
      brushCanvas.width = diam;
      brushCanvas.height = diam;
      drawFocalCover(coverCtx, revealImg, cw, ch, 0.5, focalY / 100);
    }

    revealImg.onload = rebuildCanvases;
    revealImg.src = theme.heroRevealImage || theme.heroBaseImage;

    const ro = new ResizeObserver(rebuildCanvases);
    ro.observe(stage);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function queuePointer(clientX: number, clientY: number, isTouch = false) {
      if (prefersReduced || !stage || !canvas) return;
      isTouchInteraction = isTouch;
      const rect = stage.getBoundingClientRect();
      const x = (clientX - rect.left) * dpr;
      const y = (clientY - rect.top) * dpr;
      if (
        x < -radiusPx ||
        y < -radiusPx ||
        x > canvas.width + radiusPx ||
        y > canvas.height + radiusPx
      ) {
        lastPt = null;
        return;
      }
      if (!lastPt) {
        points.push({ x, y });
        lastPt = { x, y };
        return;
      }
      const dx = x - lastPt.x;
      const dy = y - lastPt.y;
      const dist = Math.hypot(dx, dy);
      const step = Math.max(radiusPx * 0.28, 1);
      const n = Math.min(Math.ceil(dist / step), 60);
      for (let i = 1; i <= n; i++) {
        points.push({
          x: lastPt.x + (dx * i) / n,
          y: lastPt.y + (dy * i) / n,
        });
      }
      lastPt = { x, y };
    }

    function stampBrush(x: number, y: number) {
      if (!revealImg.complete || revealImg.naturalWidth === 0 || !ctx || !brushCtx) return;
      const diam = brushCanvas.width;
      const c = diam / 2;
      brushCtx.clearRect(0, 0, diam, diam);
      brushCtx.globalCompositeOperation = 'source-over';
      const grad = brushCtx.createRadialGradient(c, c, 0, c, c, c);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      brushCtx.fillStyle = grad;
      brushCtx.fillRect(0, 0, diam, diam);
      brushCtx.globalCompositeOperation = 'source-in';
      brushCtx.drawImage(coverCanvas, x - c, y - c, diam, diam, 0, 0, diam, diam);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(brushCanvas, x - c, y - c);
    }

    function tick() {
      if (!ctx || !canvas) return;
      const drawing = points.length > 0;
      if (drawing) idleFrames = 0;
      else if (idleFrames <= 140) idleFrames++;

      if (idleFrames <= 140) {
        const baseDecay = isTouchInteraction ? 0.008 : 0.015;
        const fade = drawing ? baseDecay : Math.min(baseDecay + idleFrames * 0.0035, 0.45);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = `rgba(0,0,0,${fade})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (drawing) {
          for (const pt of points) stampBrush(pt.x, pt.y);
          points.length = 0;
        }
        if (idleFrames === 140) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          lastPt = null;
        }
      }
      rafId = requestAnimationFrame(tick);
    }

    const onPointerMove = (e: PointerEvent) => queuePointer(e.clientX, e.clientY, e.pointerType === 'touch');
    const onPointerDown = (e: PointerEvent) => {
      lastPt = null;
      queuePointer(e.clientX, e.clientY, e.pointerType === 'touch');
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) queuePointer(e.touches[0].clientX, e.touches[0].clientY, true);
    };

    if (!prefersReduced) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
      stage.parentElement?.addEventListener('touchmove', onTouchMove, { passive: true });
    }
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      stage.parentElement?.removeEventListener('touchmove', onTouchMove);
    };
  }, [theme.heroRevealImage, theme.heroBaseImage, focalY]);

  return (
    <section
      id="home"
      className="relative isolate overflow-hidden rounded-b-[2rem] bg-[#141417] touch-pan-y"
    >
      {/* Background Portrait Stage: Base Black & White + Hover/Touch Liquid Colour Canvas */}
      <div ref={stageRef} className="absolute inset-0 z-0 overflow-hidden">
        {!imgError ? (
          <img
            src={theme.heroBaseImage}
            alt="AAC Royal Art Creation studio founder portrait"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            style={{ objectPosition: `50% ${focalY}%` }}
            className="absolute inset-0 h-full w-full object-cover grayscale contrast-[1.08] brightness-[0.96] select-none pointer-events-none"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-neutral-900 via-neutral-800 to-stone-900" />
        )}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full pointer-events-none"
        />
      </div>

      {/* Measured Dark Scrim so the Studio Portrait shines clearly while preserving WCAG AA text contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'linear-gradient(100deg, rgba(10,10,12,0.88) 0%, rgba(10,10,12,0.56) 40%, rgba(10,10,12,0.12) 70%, rgba(10,10,12,0.45) 100%), linear-gradient(to top, rgba(10,10,12,0.88) 0%, rgba(10,10,12,0.18) 38%, rgba(10,10,12,0.42) 100%)',
        }}
      />

      <div className="relative z-20 mx-auto max-w-[88rem] px-5 sm:px-8">
        <div className="flex flex-col gap-8 pt-24 pb-10 lg:grid lg:min-h-[100svh] lg:grid-cols-12 lg:items-end lg:gap-10 lg:pt-32 lg:pb-14">
          {/* Left Focal Column */}
          <div className="flex flex-col gap-5 lg:col-span-7 lg:pb-4">
            <p className="text-sm font-medium text-[#e5c158]">
              {dict.heroEyebrow}
            </p>

            <h1 className="max-w-[16ch] text-balance text-4xl font-semibold tracking-[-0.025em] leading-[1.03] text-white sm:text-5xl lg:text-[3.6rem]">
              {dict.heroTitle}
            </h1>

            <p className="max-w-xl text-base font-medium text-white/85 sm:text-[1.05rem]">
              {dict.heroSub}
            </p>

            <p className="text-sm font-medium text-white/70">
              {dict.heroNote}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onRequestQuote}
                className="group inline-flex items-center gap-3 rounded-full bg-white py-1.5 pr-1.5 pl-6 text-sm font-semibold text-[#0a0a0a] transition-transform duration-200 hover:scale-[1.02] whitespace-nowrap shrink-0"
              >
                <span>{dict.requestQuote}</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0a0a0a] text-white transition-transform duration-200 group-hover:translate-x-0.5">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </span>
              </button>

              <button
                type="button"
                onClick={onExploreServices}
                className="inline-flex items-center rounded-full border border-white/30 bg-black/45 px-6 py-3 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-black/70 whitespace-nowrap shrink-0"
              >
                {dict.exploreServices}
              </button>
            </div>
          </div>

          {/* Right Studio Card & Six Divisions */}
          <div className="flex flex-col items-start gap-5 lg:col-span-5 lg:items-end lg:pb-4">
            {activeService && (
              <div className="w-full max-w-sm rounded-[1.25rem] border border-white/15 bg-black/70 p-2 text-white shadow-xl backdrop-blur-md lg:w-[21.5rem]">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectService(activeService)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectService(activeService);
                    }
                  }}
                  className="flex cursor-pointer gap-2 rounded-[0.9rem]"
                >
                  <div className="grid h-[5.25rem] w-[5.25rem] shrink-0 place-items-center rounded-[0.9rem] bg-[#16161b] text-[#e5c158] border border-[#d4af37]/30">
                    <svg width="28" height="28" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
                      <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
                    </svg>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between rounded-[0.9rem] bg-white/10 p-3">
                    <div>
                      <div className="font-mono-tabular text-[0.7rem] font-semibold uppercase tracking-wider text-[#e5c158]">
                        {activeService.idx} · {activeService.price}
                      </div>
                      <div className="mt-0.5 truncate text-sm font-semibold text-white">
                        {activeService.title}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1" aria-hidden="true">
                        {services.map((sv, i) => (
                          <span
                            key={sv.id}
                            className={`h-1 rounded-full transition-all ${
                              i === carouselIdx % services.length ? 'w-4 bg-[#e5c158]' : 'w-1.5 bg-white/30'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          aria-label="Previous division"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCarouselIdx((prev) => (prev - 1 + services.length) % services.length);
                          }}
                          className="grid h-7 w-7 place-items-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="rotate-180">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          aria-label="Next division"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCarouselIdx((prev) => (prev + 1) % services.length);
                          }}
                          className="grid h-7 w-7 place-items-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="w-full max-w-sm lg:w-[21.5rem]">
              <div className="mb-1.5 text-xs font-semibold text-white/80 lg:text-right">
                {dict.allDivisions}
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/15 bg-black/65 p-3 backdrop-blur-md">
                {services.map((sv) => (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => onSelectService(sv)}
                    className="truncate text-left text-xs font-medium text-white/90 transition-colors hover:text-[#e5c158]"
                  >
                    {sv.idx}. {sv.title.replace(' Studio', '')}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Bottom Meta Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 py-4 text-xs font-semibold tracking-wide text-white/85">
          <span>
            {settings.location} · {settings.phone} · {settings.email}
          </span>
          <span className="text-[#e5c158]">Hover or touch portrait to reveal colour</span>
          <button
            type="button"
            onClick={onScrollDown}
            className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-[#e5c158] whitespace-nowrap"
          >
            <span>Scroll to explore</span>
            <span aria-hidden="true">↓</span>
          </button>
        </div>
      </div>
    </section>
  );
}
