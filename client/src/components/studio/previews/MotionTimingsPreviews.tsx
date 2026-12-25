import { useState } from 'react';
import { motion } from 'framer-motion';
import { GAME_ORDER, GAME_THEMES } from '../../../lib/gameThemes';
import { GameSvgIcon } from '../../GameSvgIcon';
import { GameBackdropArt } from '../../GameBackdropArt';
import {
  AsciiArenaBanner,
  BeforeAfterCompare,
  ExplodedDeityCard,
  ImageAccordion,
  InteractiveDitherCanvas,
  ParticlePortrait,
  SpiralGallery,
  TextDecode,
  TiltParallaxCard,
  VenomButton,
} from '../../MotionPrimitives';
import { StudioControlsState } from '../studioConfig';
import { sound } from '../../../lib/sound';
import { Zap } from 'lucide-react';

interface MotionPreviewProps {
  controls: StudioControlsState;
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}

/* =========================================================================
 * #01 SPRING PRESETS, TIMINGS, DARK-MODE SWIPE & BEFORE/AFTER SPLIT
 * ========================================================================= */
export function MotionCurvesPreview({ controls, speed, reducedMotion, replayEpoch }: MotionPreviewProps) {
  const [wipeTick, setWipeTick] = useState(0);

  const presets = [
    {
      name: 'CARD_SPRING (Inspector Live)',
      spec: `stiffness: ${controls.springStiffness}, damping: ${controls.springDamping}`,
      transition: { type: 'spring' as const, stiffness: controls.springStiffness, damping: controls.springDamping },
      color: '#32E6C5',
    },
    {
      name: 'CINEMATIC_EASE',
      spec: 'cubic-bezier(0.22, 1, 0.36, 1)',
      transition: { duration: 1.0 / speed, ease: [0.22, 1, 0.36, 1] as const },
      color: '#E8A838',
    },
    {
      name: 'URGENT_PULSE',
      spec: '500ms scale 1 -> 1.06',
      transition: { duration: 0.5 / speed, repeat: 2, repeatType: 'reverse' as const },
      color: '#F26457',
    },
  ];

  return (
    <div key={replayEpoch} className="w-full max-w-3xl space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {presets.map((p) => (
          <div key={`${p.name}-${replayEpoch}`} className="rounded-2xl bg-[#121817] border border-white/10 p-4 space-y-3">
            <div>
              <p className="text-xs font-mono font-bold" style={{ color: p.color }}>
                {p.name}
              </p>
              <p className="text-[11px] font-mono text-[#8C9895] mt-0.5">{p.spec}</p>
            </div>
            <div className="h-10 rounded-xl bg-[#0A0E0D] border border-white/10 px-2 flex items-center overflow-hidden">
              <motion.div
                initial={{ x: 0 }}
                animate={reducedMotion ? { x: 0 } : { x: 145 }}
                transition={reducedMotion ? { duration: 0 } : p.transition}
                style={{ backgroundColor: p.color }}
                className="w-8 h-5 rounded-md shrink-0"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Circular Clip-Path Dark-Mode Swipe Motion Demo */}
      <div className="relative overflow-hidden rounded-2xl bg-[#121817] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        {wipeTick > 0 && !reducedMotion && (
          <motion.div
            key={wipeTick}
            initial={{ clipPath: 'circle(0% at 92% 50%)', opacity: 0.9 }}
            animate={{ clipPath: 'circle(150% at 92% 50%)', opacity: 0 }}
            transition={{ duration: 0.65 / speed, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 bg-[#32E6C5]/25 z-20"
          />
        )}
        <div>
          <p className="text-sm font-black text-white">Circular Clip-Path Theme Wipe</p>
          <p className="text-xs text-[#8C9895]">Pure GPU `clip-path` wave radiating from trigger origin.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.click();
            setWipeTick((t) => t + 1);
          }}
          className="px-4 py-2 rounded-xl bg-[#32E6C5] text-[#081311] text-xs font-black cursor-pointer"
        >
          Trigger Swipe Wave
        </button>
      </div>

      {/* Draggable Split Handle Comparator */}
      <BeforeAfterCompare />
    </div>
  );
}

/* =========================================================================
 * #02 10-GAME IMAGE ACCORDION & SPIRAL GALLERY
 * ========================================================================= */
export function AccordionSpiralPreview({ replayEpoch }: MotionPreviewProps) {
  const [view, setView] = useState<'accordion' | 'spiral'>('accordion');

  return (
    <div key={replayEpoch} className="w-full max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-[#121817] border border-white/10 gap-1">
          <button
            type="button"
            onClick={() => {
              sound.click();
              setView('accordion');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              view === 'accordion' ? 'bg-[#32E6C5] text-[#081311]' : 'text-[#9BA8A4] hover:text-white'
            }`}
          >
            10-Game Image Accordion
          </button>
          <button
            type="button"
            onClick={() => {
              sound.click();
              setView('spiral');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              view === 'spiral' ? 'bg-[#32E6C5] text-[#081311]' : 'text-[#9BA8A4] hover:text-white'
            }`}
          >
            10-Game Spiral Orbit
          </button>
        </div>
        <span className="text-[11px] font-mono text-[#8C9895]">Exclusive to Motion Studio</span>
      </div>

      {view === 'accordion' ? <ImageAccordion /> : <SpiralGallery />}
    </div>
  );
}

/* =========================================================================
 * #03 3D CAROUSEL DEPTH, 3D PARALLAX, VENOM CTA & EXPLODED VIEW
 * ========================================================================= */
export function CarouselExplodedPreview({ reducedMotion, replayEpoch }: MotionPreviewProps) {
  const [tab, setTab] = useState<'carousel' | 'parallax' | 'exploded'>('carousel');
  const [carouselIdx, setCarouselIdx] = useState(0);

  return (
    <div key={replayEpoch} className="w-full max-w-3xl space-y-4">
      <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#121817] border border-white/10 gap-1">
        {(
          [
            { id: 'carousel', label: '3D Carousel Depth' },
            { id: 'parallax', label: '3D Parallax + Venom + TextDecode' },
            { id: 'exploded', label: '3D Exploded Anatomy' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              sound.click();
              setTab(t.id);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === t.id ? 'bg-[#32E6C5] text-[#081311]' : 'text-[#9BA8A4] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'carousel' && (
        <div className="rounded-2xl bg-[#121817] border border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#8C9895]">
            <span>3D Perspective Depth Carousel ({carouselIdx + 1}/10)</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setCarouselIdx((i) => (i - 1 + GAME_ORDER.length) % GAME_ORDER.length)}
                className="px-2.5 py-1 rounded-lg bg-[#0B100F] border border-white/10 text-white font-bold cursor-pointer"
              >
                ← Prev
              </button>
              <button
                type="button"
                onClick={() => setCarouselIdx((i) => (i + 1) % GAME_ORDER.length)}
                className="px-2.5 py-1 rounded-lg bg-[#0B100F] border border-white/10 text-white font-bold cursor-pointer"
              >
                Next →
              </button>
            </div>
          </div>

          <div className="relative h-60 flex items-center justify-center overflow-hidden">
            {[-1, 0, 1].map((offset) => {
              const idx = (carouselIdx + offset + GAME_ORDER.length) % GAME_ORDER.length;
              const theme = GAME_THEMES[GAME_ORDER[idx]];
              const isCenter = offset === 0;
              return (
                <motion.button
                  key={`${theme.id}-${offset}`}
                  type="button"
                  onClick={() => setCarouselIdx(idx)}
                  animate={
                    reducedMotion
                      ? { x: offset * 170, opacity: isCenter ? 1 : 0.45 }
                      : {
                          x: offset * 185,
                          scale: isCenter ? 1.03 : 0.82,
                          opacity: isCenter ? 1 : 0.5,
                          rotateY: offset * -14,
                          zIndex: isCenter ? 10 : 2,
                        }
                  }
                  transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                  style={{ borderColor: isCenter ? theme.hex : 'rgba(255,255,255,0.12)' }}
                  className="relative overflow-hidden absolute w-64 rounded-2xl bg-[#0B100F] border p-5 text-left space-y-3 cursor-pointer shadow-2xl"
                >
                  <GameBackdropArt gameId={theme.id} className="absolute inset-0 opacity-45" />
                  <div className="relative z-10 flex items-center justify-between">
                    <span
                      className="w-10 h-10 rounded-xl bg-[#121817]/90 border border-white/10 flex items-center justify-center"
                      style={{ color: theme.hex }}
                    >
                      <GameSvgIcon gameId={theme.id} className="w-6 h-6" />
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full bg-[#121817]/90 text-[10px] font-mono font-bold uppercase"
                      style={{ color: theme.hex }}
                    >
                      {theme.modeBadge}
                    </span>
                  </div>
                  <div className="relative z-10">
                    <h4 className="text-xl font-black tracking-tight text-white">{theme.name}</h4>
                    <p className="text-xs text-[#9BA8A4] mt-1">{theme.tagline}</p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'parallax' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <TiltParallaxCard draggable intensity={14} className="rounded-2xl bg-[#121817] border border-[#32E6C5]/40 p-5 space-y-3">
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#32E6C5]">
              Pointer-Tracked 3D Tilt + Drag Lift
            </span>
            <h4 className="text-xl font-black text-white">
              <TextDecode text="MOVE CURSOR OR DRAG ME" triggerKey={replayEpoch} hoverScramble />
            </h4>
            <p className="text-xs text-[#8C9895]">
              Drives physical perspective tilt across Lobby cards and tabletop pieces.
            </p>
          </TiltParallaxCard>

          <div className="rounded-2xl bg-[#121817] border border-white/10 p-5 space-y-3 text-center">
            <p className="text-xs font-mono text-[#E8A838]">Venom Organic Liquid Fill CTA</p>
            <VenomButton
              onClick={() => sound.win()}
              className="w-full py-3 px-5 rounded-xl bg-[#32E6C5] text-[#081311] text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-current" /> Hover &amp; Click Venom CTA
            </VenomButton>
          </div>
        </div>
      )}

      {tab === 'exploded' && <ExplodedDeityCard />}
    </div>
  );
}

/* =========================================================================
 * #04 DITHER EXPLOSION, PARTICLE PORTRAIT & ASCII RADAR
 * ========================================================================= */
export function DitherParticleAsciiPreview({ replayEpoch }: MotionPreviewProps) {
  const [shape, setShape] = useState<'swords' | 'crown' | 'shield'>('swords');
  const [burst, setBurst] = useState(0);
  const [asciiMode, setAsciiMode] = useState<'queue' | 'chess' | 'clash' | 'matrix'>('queue');

  return (
    <div key={replayEpoch} className="w-full max-w-3xl space-y-5">
      <InteractiveDitherCanvas />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-white">Canvas Particle Portrait</span>
            <div className="flex gap-1">
              {(['swords', 'crown', 'shield'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setShape(s);
                    setBurst((b) => b + 1);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize cursor-pointer ${
                    shape === s ? 'bg-[#32E6C5] text-[#081311]' : 'bg-[#0A0E0D] text-[#8C9895]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-center bg-[#0A0E0D] rounded-xl border border-white/10 p-2">
            <ParticlePortrait width={260} height={145} shape={shape} burstSignal={burst} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-white">ASCII Live Telemetry</span>
            <div className="flex gap-1">
              {(['queue', 'chess', 'clash', 'matrix'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setAsciiMode(m);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase cursor-pointer ${
                    asciiMode === m ? 'bg-[#32E6C5] text-[#081311]' : 'bg-[#0A0E0D] text-[#8C9895]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <AsciiArenaBanner mode={asciiMode} />
          <p className="text-[11px] text-[#8C9895]">
            Used inside Queue Searching overlay and engine diagnostic headers.
          </p>
        </div>
      </div>
    </div>
  );
}
