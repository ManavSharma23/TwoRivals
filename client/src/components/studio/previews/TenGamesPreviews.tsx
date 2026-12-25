import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RELIC_CARDS } from '@tworivals/shared';
import { Dices, Eye, Radar, Sparkles } from 'lucide-react';
import {
  DitherExplosion,
  ExplodedDeityCard,
  ImageAccordion,
  LiquidDistortionBox,
  OdometerNumber,
  SpiralGallery,
  TextDecode,
} from '../../MotionPrimitives';
import { GameSvgIcon } from '../../GameSvgIcon';
import { GameBackdropArt } from '../../GameBackdropArt';
import { RelicArt } from '../../games/CardArt';
import { GAME_ORDER, GAME_THEMES } from '../../../lib/gameThemes';
import { StudioControlsState } from '../studioConfig';
import { sound } from '../../../lib/sound';
import { soundEngine } from '../../../lib/soundEngine';
import {
  ChessGlidePreview,
  RpsRevealPreview,
  WordleFlipPreview,
} from './VetoCrossGamePreviews';
import {
  ClassWheelPreview,
  ShowdownTimelinePreview,
} from './ClashPreviews';

interface PreviewProps {
  controls: StudioControlsState;
  onPatchControls: (patch: Partial<StudioControlsState>) => void;
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}

/* =========================================================================
 * #07 10-GAME CAROUSEL DEPTH, IMAGE ACCORDION, SPIRAL GALLERY & EXPLODED VIEW
 * ========================================================================= */
export function TenGameShowcasePreview({ reducedMotion, replayEpoch }: PreviewProps) {
  const [mode, setMode] = useState<'accordion' | 'carousel' | 'spiral' | 'exploded'>('accordion');
  const [carouselIdx, setCarouselIdx] = useState(0);

  return (
    <div key={replayEpoch} className="w-full max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#121817] border border-white/10 gap-1">
          {(
            [
              { id: 'accordion', label: 'Image Accordion' },
              { id: 'carousel', label: 'Carousel Depth' },
              { id: 'spiral', label: 'Spiral Gallery' },
              { id: 'exploded', label: '3D Exploded View' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                sound.click();
                setMode(m.id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                mode === m.id ? 'bg-[#32E6C5] text-[#081311]' : 'text-[#9BA8A4] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-mono text-[#8C9895]">Equal 10-Game Showcase</span>
      </div>

      {mode === 'accordion' && <ImageAccordion />}

      {mode === 'spiral' && <SpiralGallery />}

      {mode === 'exploded' && <ExplodedDeityCard />}

      {mode === 'carousel' && (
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
    </div>
  );
}

/* =========================================================================
 * #08 BLITZ CHESS (Reuses ChessGlidePreview with bold title header)
 * ========================================================================= */
export function ChessGameShowcase(props: PreviewProps) {
  return (
    <div className="w-full max-w-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#102320] border border-[#32E6C5]/40 text-[#32E6C5] flex items-center justify-center">
            <GameSvgIcon gameId="chess" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Blitz Chess (2+1)</h3>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#102320] border border-[#32E6C5]/40 text-[11px] font-mono font-bold text-[#32E6C5]">
          0x88 Alpha-Beta
        </span>
      </div>
      <ChessGlidePreview speed={props.speed} reducedMotion={props.reducedMotion} replayEpoch={props.replayEpoch} />
    </div>
  );
}

/* =========================================================================
 * #09 WORDLE RACE (Reuses WordleFlipPreview + TextDecode title)
 * ========================================================================= */
export function WordleGameShowcase(props: PreviewProps) {
  return (
    <div className="w-full max-w-md space-y-4 flex flex-col items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#102518] border border-[#4ADE80]/40 text-[#4ADE80] flex items-center justify-center">
            <GameSvgIcon gameId="wordle_race" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">
            <TextDecode text="Wordle Race" triggerKey={props.replayEpoch} />
          </h3>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#102518] border border-[#4ADE80]/40 text-[11px] font-mono font-bold text-[#4ADE80]">
          Guess 2/6 · 2:00
        </span>
      </div>
      <WordleFlipPreview speed={props.speed} reducedMotion={props.reducedMotion} replayEpoch={props.replayEpoch} />
    </div>
  );
}

/* =========================================================================
 * #10 CONNECT 4 (Gravity Disc Drop + SVG Win Line + Odometer)
 * ========================================================================= */
export function Connect4Showcase({ reducedMotion, replayEpoch }: PreviewProps) {
  const [droppedCol, setDroppedCol] = useState<number>(3);
  const [discCount, setDiscCount] = useState(14);

  const dropIn = (col: number) => {
    sound.connect4Drop();
    setDroppedCol(col);
    setDiscCount((d) => d + 1);
  };

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0F202B] border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center">
            <GameSvgIcon gameId="connect_4" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Connect 4</h3>
        </div>
        <div className="text-xs font-mono font-bold text-[#38BDF8] bg-[#0F202B] border border-[#38BDF8]/40 px-2.5 py-1 rounded-full">
          Discs: <OdometerNumber value={discCount} /> / 42
        </div>
      </div>

      {/* Column Drop Hover Preview + Interactive 7x4 Grid */}
      <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 space-y-2 relative">
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, c) => (
            <button
              key={c}
              type="button"
              onClick={() => dropIn(c)}
              className="py-1 rounded-lg bg-[#0A0E0D] hover:bg-[#38BDF8]/20 border border-white/10 text-[10px] font-mono font-bold text-[#38BDF8] cursor-pointer"
            >
              ↓ {c + 1}
            </button>
          ))}
        </div>

        <div className="relative grid grid-cols-7 gap-2 pt-1">
          {Array.from({ length: 28 }).map((_, idx) => {
            const r = Math.floor(idx / 7);
            const c = idx % 7;
            const isWin = r === 2 && c >= 1 && c <= 4;
            const isRival = (r === 3 && (c === 1 || c === 4)) || (r === 1 && c === 5);
            const isJustDropped = r === 0 && c === droppedCol;
            return (
              <motion.div
                key={`${idx}-${isJustDropped ? discCount : 0}`}
                initial={isJustDropped && !reducedMotion ? { y: -44, scale: 0.9 } : false}
                animate={{ y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                className={`aspect-square rounded-full border-2 ${
                  isWin
                    ? 'bg-[#32E6C5] border-white shadow-[0_0_12px_rgba(50,230,197,0.6)]'
                    : isJustDropped
                      ? 'bg-[#38BDF8] border-white'
                      : isRival
                        ? 'bg-[#E8A838] border-[#E8A838]/60'
                        : 'bg-[#0A0E0D] border-white/10'
                }`}
              />
            );
          })}

          {/* SVG 4-in-a-row Draw Line */}
          <svg viewBox="0 0 280 160" className="pointer-events-none absolute inset-0 w-full h-full">
            <motion.line
              x1="56"
              y1="98"
              x2="184"
              y2="98"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              initial={reducedMotion ? undefined : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #11 MINI BATTLESHIP (Liquid Distortion + Drag-Lift + Dither Sink)
 * ========================================================================= */
export function BattleshipShowcase({ reducedMotion, replayEpoch }: PreviewProps) {
  const [shots, setShots] = useState<number[]>([7, 8, 9]);
  const [sinkBurst, setSinkBurst] = useState(1);

  const fireCell = (idx: number) => {
    sound.boxPop();
    setShots((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    if (idx === 10 || idx === 11) {
      soundEngine.clashImpact();
      setSinkBurst((b) => b + 1);
    }
  };

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0E2228] border border-[#22D3EE]/40 text-[#22D3EE] flex items-center justify-center">
            <GameSvgIcon gameId="mini_battleship" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Mini Battleship</h3>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0E2228] border border-[#22D3EE]/40 text-[11px] font-mono font-bold text-[#22D3EE]">
          <Radar className="w-3 h-3" /> Ships Placed: 3/3
        </span>
      </div>

      <LiquidDistortionBox intensity={10} className="rounded-2xl bg-[#0D1A1F] border border-[#22D3EE]/35 p-4">
        <div className="relative grid grid-cols-6 gap-1.5">
          <DitherExplosion trigger={sinkBurst} color="#F26457" className="z-20" />
          {Array.from({ length: 18 }).map((_, idx) => {
            const hasShip = idx === 7 || idx === 8 || idx === 9 || idx === 10 || idx === 11;
            const hit = shots.includes(idx) && hasShip;
            const miss = shots.includes(idx) && !hasShip;
            return (
              <motion.button
                key={idx}
                type="button"
                whileHover={reducedMotion ? undefined : { scale: 1.08, y: -2 }}
                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                onClick={() => fireCell(idx)}
                className={`aspect-square rounded-lg border text-xs font-black flex items-center justify-center cursor-pointer transition-colors ${
                  hit
                    ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
                    : miss
                      ? 'bg-[#121817] border-white/10 text-[#6F7E7A]'
                      : 'bg-[#10252C] border-[#22D3EE]/25 hover:border-[#22D3EE] text-[#22D3EE]'
                }`}
              >
                {hit ? '💥' : miss ? '•' : ''}
              </motion.button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#8C9895] mt-3">
          Liquid distortion ripple wraps enemy waters · Tap any tile to fire or trigger Dither Sink burst.
        </p>
      </LiquidDistortionBox>
    </div>
  );
}

/* =========================================================================
 * #12 DOTS & BOXES (4th-Side Edge Snap + SVG Box Claim + Odometer)
 * ========================================================================= */
export function DotsBoxesShowcase({ reducedMotion, replayEpoch }: PreviewProps) {
  const [closed, setClosed] = useState(true);

  const toggleClose = () => {
    sound.boxPop();
    setClosed((c) => !c);
  };

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#1C1427] border border-[#C084FC]/40 text-[#C084FC] flex items-center justify-center">
            <GameSvgIcon gameId="dots_and_boxes" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Dots &amp; Boxes</h3>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#1C1427] border border-[#C084FC]/40 text-xs font-mono font-bold text-[#C084FC]">
          Claimed: <OdometerNumber value={closed ? 4 : 3} /> Boxes
        </span>
      </div>

      <div className="rounded-2xl bg-[#121817] border border-white/10 p-6 flex flex-col items-center gap-4">
        <div className="relative w-36 h-36 flex items-center justify-center">
          <AnimatePresence>
            {closed && (
              <motion.div
                initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                className="w-24 h-24 rounded-xl bg-[#32E6C5]/20 border border-[#32E6C5] flex flex-col items-center justify-center"
              >
                <span className="text-xl font-black text-[#32E6C5]">YOU</span>
                <span className="text-[10px] font-mono text-white">+1 Bonus Turn!</span>
              </motion.div>
            )}
          </AnimatePresence>
          {/* SVG 4 sides */}
          <svg viewBox="0 0 120 120" className="pointer-events-none absolute inset-0 w-full h-full">
            <line x1="16" y1="16" x2="104" y2="16" stroke="#32E6C5" strokeWidth="5" strokeLinecap="round" />
            <line x1="16" y1="16" x2="16" y2="104" stroke="#32E6C5" strokeWidth="5" strokeLinecap="round" />
            <line x1="104" y1="16" x2="104" y2="104" stroke="#E8A838" strokeWidth="5" strokeLinecap="round" />
            {closed && (
              <motion.line
                x1="16"
                y1="104"
                x2="104"
                y2="104"
                stroke="#32E6C5"
                strokeWidth="5"
                strokeLinecap="round"
                initial={reducedMotion ? undefined : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3 }}
              />
            )}
            {[16, 104].map((y) =>
              [16, 104].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill="#F3F6F5" />)
            )}
          </svg>
        </div>

        <button
          type="button"
          onClick={toggleClose}
          className="px-4 py-2 rounded-xl bg-[#C084FC] text-[#0A0E0D] text-xs font-black cursor-pointer"
        >
          {closed ? 'Re-open 4th Edge' : 'Snap 4th Edge to Claim Box'}
        </button>
      </div>
    </div>
  );
}

/* =========================================================================
 * #13 GREED DICE (Odometer Pot + Cycling Bust Die + Anchored CTAs)
 * ========================================================================= */
export function GreedDiceShowcase({ reducedMotion, replayEpoch }: PreviewProps) {
  const [die, setDie] = useState(5);
  const [turnPot, setTurnPot] = useState(14);
  const [banked, setBanked] = useState(32);
  const [bustNumber, setBustNumber] = useState(2);

  const roll = () => {
    sound.drop();
    const next = Math.floor(Math.random() * 6) + 1;
    setDie(next);
    if (next === bustNumber) {
      sound.lose();
      setTurnPot(0);
      setBustNumber((b) => (b % 6) + 1);
    } else {
      setTurnPot((p) => p + next);
    }
  };

  const bank = () => {
    if (turnPot === 0) return;
    sound.win();
    setBanked((b) => Math.min(50, b + turnPot));
    setTurnPot(0);
    setBustNumber((b) => (b % 6) + 1);
  };

  const isBust = die === bustNumber && turnPot === 0;

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#26160C] border border-[#F97316]/40 text-[#F97316] flex items-center justify-center">
            <GameSvgIcon gameId="greed_dice" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Greed Dice</h3>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#251312] border border-[#F26457]/50 text-[11px] font-mono font-bold text-[#F26457]">
          Bust Number: {bustNumber}
        </span>
      </div>

      <div className="rounded-2xl bg-[#121817] border border-white/10 p-5 space-y-4 text-center">
        {/* Progress bar to 50 pts */}
        <div className="space-y-1 text-left">
          <div className="flex justify-between text-xs font-mono font-bold">
            <span className="text-[#32E6C5]">Race to 50 pts</span>
            <span className="text-white">
              <OdometerNumber value={banked} /> / 50
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#0A0E0D] overflow-hidden border border-white/10">
            <div className="h-full bg-[#F97316] transition-all duration-300" style={{ width: `${(banked / 50) * 100}%` }} />
          </div>
        </div>

        <div className="flex items-center justify-center gap-6">
          <motion.div
            key={`${die}-${turnPot}`}
            initial={reducedMotion ? false : { rotate: -18, scale: 0.85 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 18 }}
            className={`w-20 h-20 rounded-2xl border-2 flex items-center justify-center text-4xl font-black ${
              isBust ? 'bg-[#251312] border-[#F26457] text-[#F26457]' : 'bg-[#F3F6F5] border-white text-[#0A0E0D]'
            }`}
          >
            {die}
          </motion.div>
          <div className="text-left">
            <p className="text-[11px] font-mono uppercase text-[#8C9895]">Turn Pot</p>
            <p className="text-3xl font-black text-[#F97316] tabular-nums">
              +<OdometerNumber value={turnPot} />
            </p>
          </div>
        </div>

        {/* Anchored CTAs + Disabled Bank Explainer */}
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={roll}
              className="flex-1 py-2.5 rounded-xl bg-[#F97316] text-[#0A0E0D] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Dices className="w-4 h-4" /> Roll Die
            </button>
            <button
              type="button"
              disabled={turnPot === 0}
              onClick={bank}
              className="flex-1 py-2.5 rounded-xl bg-[#32E6C5] disabled:bg-[#101413] disabled:text-white/35 text-[#081311] text-xs font-black cursor-pointer disabled:cursor-not-allowed"
            >
              Bank +{turnPot}
            </button>
          </div>
          {turnPot === 0 && (
            <p className="text-[11px] text-[#8C9895]">
              Roll at least once without hitting Bust ({bustNumber}) to unlock Bank.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #14 MATCHING FRUIT (3D Flip + Peek Sweep + Dither Match Burst)
 * ========================================================================= */
const DEMO_FRUITS = ['🍎', '🍓', '🍓', '🍎', '🍇', '🍉', '🍉', '🍇'];

export function MatchingFruitShowcase({ reducedMotion, replayEpoch }: PreviewProps) {
  const [matched, setMatched] = useState<number[]>([1, 2]);
  const [peek, setPeek] = useState(false);
  const [burstKey, setBurstKey] = useState(1);

  const claimNext = () => {
    sound.matchChime();
    setBurstKey((k) => k + 1);
    setMatched((prev) => (prev.length >= 8 ? [1, 2] : [...prev, prev.length, prev.length + 1]));
  };

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#281319] border border-[#FB7185]/40 text-[#FB7185] flex items-center justify-center">
            <GameSvgIcon gameId="matching_fruit" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Matching Fruit</h3>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#281319] border border-[#FB7185]/40 text-xs font-mono font-bold text-[#FB7185]">
          {matched.length / 2} / 4 Pairs
        </span>
      </div>

      <div className="relative rounded-2xl bg-[#121817] border border-white/10 p-4 space-y-3">
        <DitherExplosion trigger={burstKey} color="#FB7185" className="z-20" />
        <div className="grid grid-cols-4 gap-2">
          {DEMO_FRUITS.map((emoji, idx) => {
            const isUp = peek || matched.includes(idx);
            return (
              <motion.button
                key={idx}
                type="button"
                onClick={claimNext}
                animate={reducedMotion ? undefined : { rotateY: isUp ? 0 : 180 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className={`h-16 rounded-xl border-2 text-2xl flex items-center justify-center cursor-pointer ${
                  matched.includes(idx)
                    ? 'bg-[#281319] border-[#FB7185]'
                    : peek
                      ? 'bg-[#1D1626] border-[#C084FC]/60'
                      : 'bg-[#0A0E0D] border-white/15'
                }`}
              >
                {isUp ? emoji : <span className="text-xs font-mono text-[#5D6B67]">?</span>}
              </motion.button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              sound.flip();
              setPeek(true);
              window.setTimeout(() => setPeek(false), 1000);
            }}
            className="flex-1 py-2 rounded-xl bg-[#1C1427] border border-[#C084FC]/50 text-[#C084FC] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" /> 1s Peek Power-Up
          </button>
          <button
            type="button"
            onClick={claimNext}
            className="flex-1 py-2 rounded-xl bg-[#FB7185] text-[#0A0E0D] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Trigger Match Burst
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #15 ROCK PAPER SCISSORS (Bold Header + Single-Fire Tester)
 * ========================================================================= */
export function RpsGameShowcase(props: PreviewProps) {
  return (
    <div className="w-full max-w-lg space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#26200D] border border-[#FACC15]/40 text-[#FACC15] flex items-center justify-center">
            <GameSvgIcon gameId="rps" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Rock Paper Scissors</h3>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#26200D] border border-[#FACC15]/40 text-[11px] font-mono font-bold text-[#FACC15]">
          Best of 3
        </span>
      </div>
      <RpsRevealPreview speed={props.speed} reducedMotion={props.reducedMotion} replayEpoch={props.replayEpoch} />
    </div>
  );
}

/* =========================================================================
 * #16 TIC-TAC-TOE (SVG Stroke Draw + Win Sweep + Fading Mark Blink)
 * ========================================================================= */
export function TicTacToeShowcase({ reducedMotion, replayEpoch }: PreviewProps) {
  const [fadingMode, setFadingMode] = useState(true);
  const cells = ['X', 'O', 'X', null, 'X', 'O', null, null, 'X'];

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0F2321] border border-[#2DD4BF]/40 text-[#2DD4BF] flex items-center justify-center">
            <GameSvgIcon gameId="tic_tac_toe" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Tic-Tac-Toe</h3>
        </div>
        <button
          type="button"
          onClick={() => setFadingMode((f) => !f)}
          className="px-2.5 py-1 rounded-full bg-[#0F2321] border border-[#2DD4BF]/45 text-[11px] font-mono font-bold text-[#2DD4BF] cursor-pointer"
        >
          Variant: {fadingMode ? 'Fading (Max 3)' : 'Classic'}
        </button>
      </div>

      <div className="rounded-2xl bg-[#121817] border border-white/10 p-5 flex flex-col items-center gap-3">
        <div className="relative grid grid-cols-3 gap-2 w-56 h-56">
          {cells.map((mark, idx) => {
            const isOldestFading = fadingMode && idx === 0;
            return (
              <div
                key={idx}
                className={`relative rounded-xl border bg-[#0A0E0D] flex items-center justify-center text-3xl font-black ${
                  isOldestFading ? 'border-[#F26457]/60' : 'border-white/10'
                }`}
              >
                <span className="absolute top-1 left-1.5 text-[9px] font-mono text-white/30">
                  {idx + 1}
                </span>
                {mark === 'X' && (
                  <motion.span
                    animate={
                      isOldestFading && !reducedMotion ? { opacity: [1, 0.35, 1] } : { opacity: 1 }
                    }
                    transition={{ duration: 0.9, repeat: Infinity }}
                    className="text-[#32E6C5]"
                  >
                    X
                  </motion.span>
                )}
                {mark === 'O' && <span className="text-[#E8A838]">O</span>}
              </div>
            );
          })}

          {/* Diagonal Win Line Draw */}
          <svg viewBox="0 0 180 180" className="pointer-events-none absolute inset-0 w-full h-full">
            <motion.line
              x1="22"
              y1="22"
              x2="158"
              y2="158"
              stroke="#32E6C5"
              strokeWidth="5"
              strokeLinecap="round"
              initial={reducedMotion ? undefined : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
        </div>
        <p className="text-[11px] text-[#8C9895]">
          {fadingMode
            ? 'Oldest X blinks before vanishing when placing your 4th mark.'
            : 'SVG line sweeps cleanly across all 3 winning cells.'}
        </p>
      </div>
    </div>
  );
}

/* =========================================================================
 * #17 CLASH OF PANTHEONS (Balanced 1-of-10 Showcase Tab)
 * ========================================================================= */
export function ClashCompactShowcase(props: PreviewProps) {
  const [subTab, setSubTab] = useState<'showdown' | 'wheel' | 'relics'>('showdown');
  const activeRelic =
    RELIC_CARDS.find((r) => r.id === props.controls.selectedRelicId) ?? RELIC_CARDS[0];

  return (
    <div className="w-full max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#241C0E] border border-[#E8A838]/40 text-[#E8A838] flex items-center justify-center">
            <GameSvgIcon gameId="gods_trump_clash" animated className="w-5 h-5" />
          </span>
          <h3 className="text-xl md:text-2xl font-black tracking-tight text-white">Clash of Pantheons</h3>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#121817] border border-white/10 gap-1">
          {(['showdown', 'wheel', 'relics'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                sound.click();
                setSubTab(t);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                subTab === t ? 'bg-[#E8A838] text-[#141008]' : 'text-[#9BA8A4] hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'showdown' && (
        <ShowdownTimelinePreview
          controls={props.controls}
          speed={props.speed}
          reducedMotion={props.reducedMotion}
          replayEpoch={props.replayEpoch}
        />
      )}
      {subTab === 'wheel' && <ClassWheelPreview />}
      {subTab === 'relics' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[#121817] border border-[#E8A838]/50 p-3.5 flex items-center gap-3">
            <div className="w-12 h-16 shrink-0">
              <RelicArt relic={activeRelic} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-black text-[#E8A838]">{activeRelic.name}</p>
                <span className="px-2 py-0.5 rounded bg-[#241C0E] text-[10px] font-mono font-bold text-[#F5A623]">
                  {activeRelic.shortTag}
                </span>
              </div>
              <p className="text-xs text-white mt-0.5">{activeRelic.description}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {RELIC_CARDS.slice(0, 8).map((r) => {
              const selected = r.id === activeRelic.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    sound.click();
                    props.onPatchControls({ selectedRelicId: r.id });
                  }}
                  className={`rounded-xl border p-2.5 flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#241C0E] border-[#E8A838]'
                      : 'bg-[#0B100F] border-white/10 hover:border-[#E8A838]/50'
                  }`}
                >
                  <div className="w-10 h-14 shrink-0">
                    <RelicArt relic={r} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#E8A838] truncate">{r.name}</p>
                    <p className="text-[10px] font-mono text-white/75 truncate">{r.shortTag}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
