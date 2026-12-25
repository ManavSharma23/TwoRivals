import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Palette, Play, Volume2, VolumeX } from 'lucide-react';
import {
  ALL_STUDIO_ITEMS,
  DEFAULT_CONTROLS,
  getStudioItem,
  SpeedPreset,
  StudioControlsState,
  StudioItemId,
  ViewportPreset,
} from './studioConfig';
import { StudioNav } from './StudioNav';
import { StudioInspector } from './StudioInspector';
import {
  AccordionSpiralPreview,
  CarouselExplodedPreview,
  DitherParticleAsciiPreview,
  MotionCurvesPreview,
} from './previews/MotionTimingsPreviews';
import {
  BattleshipShowcase,
  ChessGameShowcase,
  ClashCompactShowcase,
  Connect4Showcase,
  DotsBoxesShowcase,
  GreedDiceShowcase,
  MatchingFruitShowcase,
  RpsGameShowcase,
  TicTacToeShowcase,
  WordleGameShowcase,
} from './previews/TenGamesPreviews';
import { BanSlashPreview } from './previews/VetoCrossGamePreviews';
import {
  NavChoreographyPreview,
  SocialCountryBannersPreview,
  SwipeFanOutPreview,
} from './previews/NavDraftSocialPreviews';
import { AssetAuditPreview, SoundBoardPreview } from './previews/SocialAudioQaPreviews';
import { sound } from '../../lib/sound';

const VIEWPORT_OPTIONS: { id: ViewportPreset; label: string; dimensions: string }[] = [
  { id: 'desktop1440', label: 'Desktop 1440', dimensions: '1440px' },
  { id: 'laptop1280', label: 'Laptop 1280', dimensions: '1280px' },
  { id: 'mobile390', label: 'Mobile 390', dimensions: '390×844' },
  { id: 'compact360', label: 'Compact 360', dimensions: '360×740' },
];

const SPEED_OPTIONS: SpeedPreset[] = [0.5, 1, 1.5];

export function MotionStudioPage({
  onBack,
  onOpenDesignSystem,
}: {
  onBack: () => void;
  onOpenDesignSystem?: () => void;
}) {
  const [activeId, setActiveId] = useState<StudioItemId>('accordion_spiral');
  const [viewport, setViewport] = useState<ViewportPreset>('desktop1440');
  const [speed, setSpeed] = useState<SpeedPreset>(1);
  const [muted, setMuted] = useState<boolean>(() => sound.muted);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      : false
  );
  const [controls, setControls] = useState<StudioControlsState>(DEFAULT_CONTROLS);
  const [replayEpoch, setReplayEpoch] = useState(0);
  const [fps, setFps] = useState(60);
  const [overflowPx, setOverflowPx] = useState(0);

  const stageBezelRef = useRef<HTMLDivElement | null>(null);
  const touchSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const activeItem = getStudioItem(activeId);

  const handleReplay = useCallback(() => {
    setReplayEpoch((n) => n + 1);
  }, []);

  const handleReset = useCallback(() => {
    sound.click();
    setControls(DEFAULT_CONTROLS);
    setSpeed(1);
    setReplayEpoch((n) => n + 1);
  }, []);

  const handlePatchControls = useCallback((patch: Partial<StudioControlsState>) => {
    setControls((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleSound = useCallback(() => {
    const next = !muted;
    sound.muted = next;
    setMuted(next);
    if (!next) sound.click();
  }, [muted]);

  // Live requestAnimationFrame FPS counter
  useEffect(() => {
    let rafId = 0;
    let frameCount = 0;
    let lastSample = performance.now();

    const tick = (now: number) => {
      frameCount++;
      const elapsed = now - lastSample;
      if (elapsed >= 500) {
        setFps(Math.min(120, Math.round((frameCount * 1000) / elapsed)));
        frameCount = 0;
        lastSample = now;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Live Overflow Sensor (checks scrollWidth > clientWidth on stage bezel)
  const measureOverflow = useCallback(() => {
    const el = stageBezelRef.current;
    if (!el) return;
    const diff = Math.max(0, Math.ceil(el.scrollWidth - el.clientWidth));
    setOverflowPx(diff);
  }, []);

  useEffect(() => {
    measureOverflow();
    const el = stageBezelRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => measureOverflow());
    ro.observe(el);

    const mo = new MutationObserver(() => measureOverflow());
    mo.observe(el, { childList: true, subtree: true, attributes: true });

    const settleId = window.setTimeout(measureOverflow, 180);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.clearTimeout(settleId);
    };
  }, [measureOverflow, activeId, viewport, replayEpoch, controls]);

  // Space shortcut to replay animation cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleReplay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReplay]);

  const cycleStudioItem = (dir: -1 | 1) => {
    const idx = ALL_STUDIO_ITEMS.findIndex((i) => i.id === activeId);
    const next = (idx + dir + ALL_STUDIO_ITEMS.length) % ALL_STUDIO_ITEMS.length;
    sound.click();
    setActiveId(ALL_STUDIO_ITEMS[next].id);
  };

  const bezelSizeClass =
    viewport === 'desktop1440'
      ? 'w-full max-w-[1440px] h-full rounded-xl border border-white/10'
      : viewport === 'laptop1280'
        ? 'w-full max-w-[1280px] h-full rounded-xl border border-white/10'
        : viewport === 'mobile390'
          ? 'w-[390px] max-w-full h-[min(100%,844px)] rounded-[28px] border-2 border-[#2A3734] shadow-[0_24px_80px_rgba(0,0,0,0.75)]'
          : 'w-[360px] max-w-full h-[min(100%,740px)] rounded-[24px] border-2 border-[#2A3734] shadow-[0_24px_80px_rgba(0,0,0,0.75)]';

  const sharedProps = {
    controls,
    onPatchControls: handlePatchControls,
    speed,
    reducedMotion,
    replayEpoch,
  };

  const renderPreview = () => {
    switch (activeId) {
      case 'motion_curves':
        return <MotionCurvesPreview {...sharedProps} />;
      case 'accordion_spiral':
        return <AccordionSpiralPreview {...sharedProps} />;
      case 'carousel_exploded':
        return <CarouselExplodedPreview {...sharedProps} />;
      case 'dither_particle_ascii':
        return <DitherParticleAsciiPreview {...sharedProps} />;
      case 'game_chess':
        return <ChessGameShowcase {...sharedProps} />;
      case 'game_wordle':
        return <WordleGameShowcase {...sharedProps} />;
      case 'game_connect4':
        return <Connect4Showcase {...sharedProps} />;
      case 'game_battleship':
        return <BattleshipShowcase {...sharedProps} />;
      case 'game_dots_boxes':
        return <DotsBoxesShowcase {...sharedProps} />;
      case 'game_greed_dice':
        return <GreedDiceShowcase {...sharedProps} />;
      case 'game_matching_fruit':
        return <MatchingFruitShowcase {...sharedProps} />;
      case 'game_rps':
        return <RpsGameShowcase {...sharedProps} />;
      case 'game_ttt':
        return <TicTacToeShowcase {...sharedProps} />;
      case 'game_clash':
        return <ClashCompactShowcase {...sharedProps} />;
      case 'draft_ban_slash':
        return (
          <BanSlashPreview
            speed={speed}
            reducedMotion={reducedMotion}
            replayEpoch={replayEpoch}
          />
        );
      case 'nav_choreography':
        return <NavChoreographyPreview {...sharedProps} />;
      case 'swipe_fan_out':
        return <SwipeFanOutPreview {...sharedProps} />;
      case 'social_country_banners':
        return <SocialCountryBannersPreview {...sharedProps} />;
      case 'sound_board':
        return <SoundBoardPreview {...sharedProps} />;
      case 'asset_audit':
        return <AssetAuditPreview {...sharedProps} />;
    }
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#0A0E0D] text-[#F3F6F5]">
      {/* TOP COMMAND BAR */}
      <header className="h-14 shrink-0 border-b border-white/10 bg-[#0D1211] px-3 lg:px-4 flex items-center justify-between gap-2 lg:gap-4 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.click();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141918] hover:bg-[#1B2220] border border-white/10 hover:border-[#32E6C5]/50 text-xs font-bold text-[#DCE5E2] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#32E6C5]" />
            <span>Arena</span>
          </button>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-lg bg-[#101615] border border-white/10">
            <span className="w-2 h-2 rounded-full bg-[#32E6C5]" aria-hidden="true" />
            <span className="text-[11px] font-black tracking-[0.12em] uppercase text-white">
              MOTION STUDIO
            </span>
          </div>
          {onOpenDesignSystem && (
            <button
              type="button"
              onClick={() => {
                sound.click();
                onOpenDesignSystem();
              }}
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141918] hover:bg-[#1B2220] border border-white/10 text-[11px] font-bold text-[#9BA8A4] hover:text-white cursor-pointer"
            >
              <Palette className="w-3 h-3 text-[#32E6C5]" />
              <span>UI Lab</span>
            </button>
          )}
        </div>

        {/* Viewport Simulator + Live Overflow Sensor */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Viewport simulator"
            className="hidden md:flex items-center p-1 rounded-xl bg-[#0A0E0D] border border-white/10"
          >
            {VIEWPORT_OPTIONS.map((v) => {
              const active = viewport === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setViewport(v.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#32E6C5] text-[#0A0E0D]'
                      : 'text-[#8C9895] hover:text-[#F3F6F5]'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>

          <span
            title="Measures preview stage scrollWidth > clientWidth in real time"
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold tabular-nums whitespace-nowrap ${
              overflowPx === 0
                ? 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
                : 'bg-[#251312] border-[#F26457]/60 text-[#F26457]'
            }`}
          >
            {overflowPx === 0 ? '✓ 0px Overflow' : `⚠ +${overflowPx}px Overflow`}
          </span>
        </div>

        {/* Global Motion Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Playback speed"
            className="flex items-center p-0.5 rounded-lg bg-[#0A0E0D] border border-white/10"
          >
            {SPEED_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  sound.click();
                  setSpeed(s);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                  speed === s ? 'bg-[#32E6C5] text-[#0A0E0D]' : 'text-[#8C9895] hover:text-[#F3F6F5]'
                }`}
              >
                {s}×
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleSound}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
              muted
                ? 'bg-[#121817] border-white/10 text-[#8C9895]'
                : 'bg-[#102320] border-[#246E61] text-[#32E6C5]'
            }`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{muted ? 'Muted' : 'On'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.click();
              setReducedMotion((r) => !r);
            }}
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
              reducedMotion
                ? 'bg-[#241C0E] border-[#F5A623]/60 text-[#F5A623]'
                : 'bg-[#121817] border-white/10 text-[#9BA8A4] hover:text-[#F3F6F5]'
            }`}
            title="Simulate prefers-reduced-motion"
          >
            Reduced Motion
          </button>

          <span className="px-2 py-1 rounded-lg bg-[#0A0E0D] border border-white/10 text-[11px] font-mono font-bold text-[#32E6C5] tabular-nums whitespace-nowrap">
            {fps} FPS
          </span>
        </div>
      </header>

      {/* Mobile Section Selector */}
      <div className="lg:hidden shrink-0 border-b border-white/10 bg-[#0C1110] px-3 py-2 flex items-center gap-2">
        <select
          aria-label="Select studio item"
          value={activeId}
          onChange={(e) => {
            sound.click();
            setActiveId(e.target.value as StudioItemId);
          }}
          className="flex-1 rounded-lg bg-[#141918] border border-white/15 focus:border-[#32E6C5] outline-none px-3 py-1.5 text-xs font-bold text-[#F3F6F5]"
        >
          {ALL_STUDIO_ITEMS.map((item) => (
            <option key={item.id} value={item.id}>
              {String(item.num).padStart(2, '0')} · {item.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#32E6C5] text-[#0A0E0D] text-xs font-black cursor-pointer shrink-0"
        >
          <Play className="w-3 h-3 fill-current" /> Replay
        </button>
      </div>

      {/* 3-PANE WORKBENCH BODY */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="hidden lg:flex">
          <StudioNav
            activeId={activeId}
            onSelect={(id) => {
              sound.click();
              setActiveId(id);
            }}
          />
        </div>

        {/* CENTER STAGE */}
        <main
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              touchSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
          }}
          onTouchEnd={(e) => {
            if (!touchSwipeRef.current) return;
            const dx = e.changedTouches[0].clientX - touchSwipeRef.current.x;
            const dy = Math.abs(e.changedTouches[0].clientY - touchSwipeRef.current.y);
            if (Math.abs(dx) > 80 && dy < 45) {
              cycleStudioItem(dx < 0 ? 1 : -1);
            }
            touchSwipeRef.current = null;
          }}
          className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#0A0E0D]"
        >
          <div
            className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex items-center justify-center"
            style={{
              backgroundImage: 'radial-gradient(rgba(50, 230, 197, 0.12) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            <div
              ref={stageBezelRef}
              className={`${bezelSizeClass} bg-[#0A0E0D]/90 backdrop-blur-sm overflow-x-auto overflow-y-auto transition-[width,max-width] duration-200`}
            >
              <div className="min-h-full w-full flex flex-col items-center justify-center p-4 sm:p-6">
                {renderPreview()}
              </div>
            </div>
          </div>

          {/* COMPACT BOTTOM STAGE BAR */}
          <div className="h-11 shrink-0 border-t border-white/10 bg-[#0D1211] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded bg-[#102320] border border-[#246E61] text-[10px] font-mono font-bold text-[#32E6C5] shrink-0">
                #{String(activeItem.num).padStart(2, '0')}
              </span>
              <span className="text-xs font-black text-white truncate">{activeItem.title}</span>
              <span className="hidden sm:inline text-[11px] text-[#8C9895] truncate">
                — {activeItem.subtitle}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden md:inline text-[10px] font-mono text-[#8C9895]">
                {VIEWPORT_OPTIONS.find((v) => v.id === viewport)?.dimensions} · {speed}×
              </span>
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#32E6C5] hover:bg-[#49f0d1] text-[#0A0E0D] text-xs font-black cursor-pointer transition-colors"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Replay</span>
                <kbd className="hidden sm:inline ml-0.5 px-1 rounded bg-[#0A0E0D]/20 text-[9px] font-mono">
                  Space
                </kbd>
              </button>
            </div>
          </div>
        </main>

        <div className="hidden lg:flex">
          <StudioInspector
            activeId={activeId}
            controls={controls}
            speed={speed}
            reducedMotion={reducedMotion}
            muted={muted}
            onUpdateControls={handlePatchControls}
            onReplay={handleReplay}
            onReset={handleReset}
          />
        </div>
      </div>
    </div>
  );
}

export default MotionStudioPage;
