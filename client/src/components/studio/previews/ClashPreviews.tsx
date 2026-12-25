import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GOD_CARDS, RELIC_CARDS } from '@tworivals/shared';
import { CardBack, CLASS_META, GodArt, RelicArt } from '../../games/CardArt';
import { CheckmateDrawSvg, DitherExplosion, OdometerNumber } from '../../MotionPrimitives';
import { StudioControlsState } from '../studioConfig';
import { sound } from '../../../lib/sound';
import { soundEngine } from '../../../lib/soundEngine';

/* =========================================================================
 * #4 RIFFLE SHUFFLE & DEAL
 * ========================================================================= */
export function RiffleShufflePreview({
  speed,
  reducedMotion,
  replayEpoch,
}: {
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}) {
  const [step, setStep] = useState<'riffle' | 'deal'>('riffle');
  const [youDealt, setYouDealt] = useState(0);
  const [botDealt, setBotDealt] = useState(0);

  useEffect(() => {
    setStep('riffle');
    setYouDealt(0);
    setBotDealt(0);

    const t1 = window.setTimeout(() => setStep('deal'), Math.round(1300 / speed));
    const intervals: number[] = [];
    const t2 = window.setTimeout(() => {
      let tick = 0;
      const id = window.setInterval(() => {
        tick++;
        if (tick % 2 === 1) {
          setYouDealt((c) => Math.min(27, c + 3));
        } else {
          setBotDealt((c) => Math.min(27, c + 3));
        }
        sound.flip();
        if (tick >= 18) window.clearInterval(id);
      }, Math.round(85 / speed));
      intervals.push(id);
    }, Math.round(1350 / speed));

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      intervals.forEach((id) => window.clearInterval(id));
    };
  }, [replayEpoch, speed]);

  return (
    <div className="w-full max-w-2xl rounded-2xl bg-[#121817] border border-white/10 p-6 flex flex-col items-center gap-6">
      <div className="w-full flex items-center justify-between text-xs font-mono font-bold">
        <span className="px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5]">
          YOU: <OdometerNumber value={youDealt} /> / 27
        </span>
        <span className="text-[#8C9895] uppercase tracking-widest text-[10px]">
          {step === 'riffle' ? '54 Deities Riffle Shuffle' : 'Alternating Deal Burst'}
        </span>
        <span className="px-3 py-1 rounded-full bg-[#241C0E] border border-[#E8A838]/55 text-[#E8A838]">
          ATLASBOT: <OdometerNumber value={botDealt} /> / 27
        </span>
      </div>

      <div className="relative h-52 w-full flex items-center justify-center overflow-hidden">
        {step === 'riffle' ? (
          <div className="relative flex items-center justify-center">
            <motion.div
              animate={
                reducedMotion
                  ? undefined
                  : { x: [-64, -12, -58, 0], rotate: [-10, -2, -9, 0] }
              }
              transition={{ duration: 1.2 / speed, ease: 'easeInOut' }}
              className="w-24"
            >
              <CardBack variant="mint" />
            </motion.div>
            <motion.div
              animate={
                reducedMotion
                  ? undefined
                  : { x: [64, 12, 58, 0], rotate: [10, 2, 9, 0] }
              }
              transition={{ duration: 1.2 / speed, ease: 'easeInOut' }}
              className="w-24"
            >
              <CardBack variant="amber" />
            </motion.div>
          </div>
        ) : (
          <div className="relative w-full h-full flex items-center justify-center">
            <div className="w-24">
              <CardBack variant="amber" />
            </div>
            {!reducedMotion &&
              [0, 1, 2, 3, 4, 5].map((i) => {
                const toYou = i % 2 === 0;
                return (
                  <motion.div
                    key={i}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 0.9 }}
                    animate={{
                      x: toYou ? -180 : 180,
                      y: toYou ? 58 : -58,
                      opacity: 0,
                      scale: 0.65,
                    }}
                    transition={{
                      duration: 0.55 / speed,
                      delay: i * (0.14 / speed),
                      repeat: 2,
                    }}
                    className="absolute w-16"
                  >
                    <CardBack variant={toYou ? 'mint' : 'amber'} />
                  </motion.div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * #5 SHOWDOWN 5-STAGE TIMELINE
 * ========================================================================= */
const STAGES = ['1. Reveal', '2. Class Adv', '3. Relic', '4. Math', '5. Knockout'];

export function ShowdownTimelinePreview({
  controls,
  speed,
  reducedMotion,
  replayEpoch,
}: {
  controls: StudioControlsState;
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}) {
  const [stageIdx, setStageIdx] = useState(0);
  const myCard = GOD_CARDS[1];
  const oppCard = GOD_CARDS[4];
  const activeRelic = RELIC_CARDS.find((r) => r.id === controls.selectedRelicId) ?? RELIC_CARDS[0];
  const myClassBonus = controls.classAdv ? 8 : 0;
  const relicBonus = 12;
  const myFinal = myCard.def + myClassBonus + relicBonus;
  const oppFinal = controls.outcome === 'win' ? myFinal - 6 : controls.outcome === 'loss' ? myFinal + 8 : myFinal;

  useEffect(() => {
    setStageIdx(0);
    const t1 = window.setTimeout(() => setStageIdx(1), Math.round(controls.revealHoldMs / speed));
    const t2 = window.setTimeout(() => setStageIdx(2), Math.round((controls.revealHoldMs + 1400) / speed));
    const t3 = window.setTimeout(() => setStageIdx(3), Math.round((controls.revealHoldMs + controls.relicHoldMs + 1400) / speed));
    const t4 = window.setTimeout(() => {
      soundEngine.cardClashImpact();
      setStageIdx(4);
    }, Math.round((controls.revealHoldMs + controls.relicHoldMs + 3000) / speed));

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [replayEpoch, controls.revealHoldMs, controls.relicHoldMs, speed]);

  const myWon = controls.outcome === 'win';
  const oppWon = controls.outcome === 'loss';

  return (
    <div className="w-full max-w-3xl rounded-2xl bg-[#121817] border border-white/10 p-5 space-y-5">
      {/* Stage Stepper Pills */}
      <div className="flex flex-wrap justify-center gap-1.5">
        {STAGES.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStageIdx(idx)}
            className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition-colors ${
              stageIdx === idx
                ? 'bg-[#32E6C5] border-[#32E6C5] text-[#081311]'
                : 'bg-[#0B100F] border-white/10 text-[#8C9895] hover:text-[#F3F6F5]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Stage Canvas */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* Left Card */}
        <motion.div
          animate={
            reducedMotion
              ? undefined
              : stageIdx === 4 && oppWon
                ? { scale: 0.92, opacity: 0.5, rotate: -4 }
                : stageIdx === 4 && myWon
                  ? { scale: 1.06, x: 10 }
                  : { scale: 1, x: 0 }
          }
          transition={{ type: 'spring', stiffness: controls.springStiffness, damping: controls.springDamping }}
          className="flex flex-col items-center gap-2"
        >
          <div className={`relative w-32 sm:w-36 rounded-xl ${stageIdx === 4 && oppWon ? 'grayscale' : ''}`}>
            <GodArt card={myCard} />
            {stageIdx >= 2 && (
              <div className="w-14 absolute -right-4 -bottom-2 rotate-6 shadow-xl">
                <RelicArt relic={activeRelic} />
              </div>
            )}
          </div>
          <div className="px-3 py-1 rounded-lg bg-[#102320] border border-[#32E6C5]/60 font-mono text-sm font-black text-[#32E6C5]">
            <OdometerNumber value={stageIdx >= 3 ? myFinal : stageIdx >= 1 ? myCard.def + myClassBonus : myCard.def} />
          </div>
        </motion.div>

        {/* Center Narrative */}
        <div className="text-center space-y-2 max-w-[200px]">
          <div className="w-12 h-12 rounded-full border-2 border-[#E8A838] bg-[#141918] flex items-center justify-center font-grotesk font-black text-sm text-[#E8A838] mx-auto">
            VS
          </div>
          {controls.potCount > 0 && (
            <div className="inline-block px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/50 text-[10px] font-mono font-bold text-[#E8A838]">
              Pot +{controls.potCount}
            </div>
          )}
          <div className="text-xs font-bold text-[#F3F6F5]">
            {stageIdx === 0 && 'Flip Reveal · Inspect Base Stats'}
            {stageIdx === 1 && (controls.classAdv ? '+8 Class Advantage Active!' : 'Class Advantage Neutral')}
            {stageIdx === 2 && `${activeRelic.name} (${activeRelic.shortTag})`}
            {stageIdx === 3 && 'Tug-of-War Breakdown'}
            {stageIdx === 4 && (myWon ? '💥 KNOCKOUT! YOU WIN!' : oppWon ? 'AtlasBot Knockouts' : '⚔️ Tied -> Pot +1')}
          </div>
        </div>

        {/* Right Card */}
        <motion.div
          animate={
            reducedMotion
              ? undefined
              : stageIdx === 4 && myWon
                ? { scale: 0.92, opacity: 0.5, rotate: 4 }
                : stageIdx === 4 && oppWon
                  ? { scale: 1.06, x: -10 }
                  : { scale: 1, x: 0 }
          }
          transition={{ type: 'spring', stiffness: controls.springStiffness, damping: controls.springDamping }}
          className="flex flex-col items-center gap-2"
        >
          <div className={`relative w-32 sm:w-36 rounded-xl ${stageIdx === 4 && myWon ? 'grayscale' : ''}`}>
            <GodArt card={oppCard} />
          </div>
          <div className="px-3 py-1 rounded-lg bg-[#241C0E] border border-[#E8A838]/60 font-mono text-sm font-black text-[#E8A838]">
            <OdometerNumber value={stageIdx >= 3 ? oppFinal : oppCard.def} />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #6 14 RELIC VFX GALLERY
 * ========================================================================= */
export function RelicVfxGalleryPreview({
  controls,
  onSelectRelic,
  replayEpoch,
}: {
  controls: StudioControlsState;
  onSelectRelic: (id: StudioControlsState['selectedRelicId']) => void;
  replayEpoch: number;
}) {
  const activeRelic = RELIC_CARDS.find((r) => r.id === controls.selectedRelicId) ?? RELIC_CARDS[0];
  const [burstKey, setBurstKey] = useState(0);

  useEffect(() => {
    setBurstKey((k) => k + 1);
  }, [controls.selectedRelicId, replayEpoch]);

  return (
    <div className="w-full max-w-3xl space-y-5">
      {/* Cut-in Spotlight Banner */}
      <motion.div
        key={`${activeRelic.id}-${burstKey}`}
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: controls.springStiffness, damping: controls.springDamping }}
        className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1A150B] via-[#141918] to-[#102320] border-2 border-[#E8A838]/75 p-5 flex items-center gap-5"
      >
        <DitherExplosion trigger={burstKey} color="#E8A838" className="absolute right-0 top-0 opacity-70" />
        <div className="w-20 shrink-0 z-10">
          <RelicArt relic={activeRelic} />
        </div>
        <div className="space-y-1.5 z-10">
          <span className="px-2.5 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/60 text-[10px] font-mono font-bold text-[#E8A838]">
            {activeRelic.shortTag}
          </span>
          <h3 className="font-grotesk text-2xl font-black text-amber-300">{activeRelic.name}</h3>
          <p className="text-sm font-bold text-white">{activeRelic.description}</p>
        </div>
      </motion.div>

      {/* All 14 Relics Grid */}
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
        {RELIC_CARDS.map((r) => {
          const isSel = r.id === activeRelic.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                soundEngine.relicActivate();
                onSelectRelic(r.id);
              }}
              className={`rounded-xl border p-1.5 text-center cursor-pointer transition-transform hover:scale-105 ${
                isSel
                  ? 'bg-[#241C0E] border-[#E8A838] ring-2 ring-[#E8A838]/50'
                  : 'bg-[#121817] border-white/10 hover:border-white/30'
              }`}
            >
              <RelicArt relic={r} />
              <div className="mt-1 text-[9px] font-bold text-[#DCE5E2] truncate">{r.name}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
 * #7 CLASS HELP (+8) WHEEL
 * ========================================================================= */
const CLASS_WHEEL = [
  { id: 'cosmic' as const, beats: 'mystic' as const, weakTo: 'elemental' as const },
  { id: 'mystic' as const, beats: 'villain' as const, weakTo: 'cosmic' as const },
  { id: 'villain' as const, beats: 'warrior' as const, weakTo: 'mystic' as const },
  { id: 'warrior' as const, beats: 'beast' as const, weakTo: 'villain' as const },
  { id: 'beast' as const, beats: 'elemental' as const, weakTo: 'warrior' as const },
  { id: 'elemental' as const, beats: 'cosmic' as const, weakTo: 'beast' as const },
];

export function ClassWheelPreview() {
  const [active, setActive] = useState<(typeof CLASS_WHEEL)[number]['id'] | null>('cosmic');
  const cx = 180;
  const cy = 180;
  const radius = 132;
  const info = CLASS_WHEEL.find((c) => c.id === active) ?? null;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-[360px] h-[360px] relative mx-auto rounded-2xl bg-[#121817] border border-white/10">
        <svg viewBox="0 0 360 360" className="absolute inset-0 w-full h-full pointer-events-none">
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 6" />
        </svg>

        {/* Outer wrapper strictly positions; Inner button scales safely with ZERO node drift */}
        {CLASS_WHEEL.map((item, idx) => {
          const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / 6;
          const x = cx + radius * Math.cos(ang);
          const y = cy + radius * Math.sin(ang);
          const meta = CLASS_META[item.id];
          const isSel = active === item.id;
          return (
            <div
              key={item.id}
              style={{ position: 'absolute', left: `${x}px`, top: `${y}px`, transform: 'translate(-50%, -50%)' }}
            >
              <button
                type="button"
                onMouseEnter={() => setActive(item.id)}
                onClick={() => setActive(item.id)}
                style={{ borderColor: meta.accent, color: meta.accent }}
                className={`px-3 py-1.5 rounded-full bg-[#141918] border-2 text-xs font-extrabold transition-transform duration-150 hover:scale-105 cursor-pointer ${
                  isSel ? 'ring-2 ring-white/40' : ''
                }`}
              >
                {meta.label}
              </button>
            </div>
          );
        })}

        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-36 text-center space-y-1">
          {info ? (
            <>
              <div className="font-grotesk text-sm font-black uppercase" style={{ color: CLASS_META[info.id].accent }}>
                {CLASS_META[info.id].label}
              </div>
              <div className="text-[11px] font-bold text-[#32E6C5]">
                ⚡ Beats {CLASS_META[info.beats].label} (+8)
              </div>
              <div className="text-[10px] font-bold text-[#F26457]">
                ⚠ Weak to {CLASS_META[info.weakTo].label}
              </div>
            </>
          ) : (
            <div className="text-xs text-[#8C9895]">Hover or tap any class</div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #8 POT & JACKPOT SURGE
 * ========================================================================= */
export function PotJackpotPreview({
  controls,
  replayEpoch,
}: {
  controls: StudioControlsState;
  replayEpoch: number;
}) {
  const [claimedScore, setClaimedScore] = useState(5);
  useEffect(() => {
    setClaimedScore(controls.outcome === 'win' ? 5 + controls.potCount + 1 : 5);
  }, [controls.potCount, controls.outcome, replayEpoch]);

  return (
    <div className="w-full max-w-xl rounded-2xl bg-[#121817] border border-white/10 p-6 flex flex-col items-center gap-5 text-center">
      {controls.potCount === 0 ? (
        <div className="px-4 py-2 rounded-xl bg-[#0B100F] border border-white/10 text-xs text-[#8C9895]">
          Pot is 0 — Jackpot badge stays cleanly hidden on normal rounds.
        </div>
      ) : (
        <motion.div
          key={`pot-${controls.potCount}-${replayEpoch}`}
          initial={{ scale: 0.9, y: -8 }}
          animate={{ scale: 1, y: 0 }}
          className="rounded-xl bg-gradient-to-r from-[#2A1D0A] via-[#3D290C] to-[#2A1D0A] border-2 border-[#F5A623] px-5 py-2 shadow-[0_0_24px_rgba(245,166,35,0.4)]"
        >
          <span className="font-grotesk text-base font-black text-amber-200">
            🏆 JACKPOT POT: +{controls.potCount} · WINNER TAKES {controls.potCount + 1} PTS!
          </span>
        </motion.div>
      )}

      <div className="flex items-center gap-8">
        <div>
          <div className="text-[10px] font-mono text-[#32E6C5]">YOU SCORE</div>
          <div className="font-grotesk text-5xl font-black text-[#32E6C5]">
            <OdometerNumber value={claimedScore} />
          </div>
        </div>
        <span className="text-xs font-mono text-[#8C9895]">VS</span>
        <div>
          <div className="text-[10px] font-mono text-[#E8A838]">ATLASBOT</div>
          <div className="font-grotesk text-5xl font-black text-[#E8A838]">5</div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #9 FINAL DEATH (SUDDEN DEATH)
 * ========================================================================= */
export function FinalDeathPreview({
  speed,
  replayEpoch,
}: {
  speed: number;
  replayEpoch: number;
}) {
  const [phase, setPhase] = useState<'splash' | 'deal' | 'trait'>('splash');

  useEffect(() => {
    setPhase('splash');
    const t1 = window.setTimeout(() => setPhase('deal'), Math.round(1300 / speed));
    const t2 = window.setTimeout(() => setPhase('trait'), Math.round(2500 / speed));
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [replayEpoch, speed]);

  return (
    <div className="w-full max-w-2xl rounded-2xl bg-[#121817] border border-[#F26457]/45 p-6 text-center space-y-5">
      <div className="flex justify-center gap-2">
        {(['splash', 'deal', 'trait'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPhase(p)}
            className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase cursor-pointer ${
              phase === p ? 'bg-[#F26457] text-white' : 'bg-[#0B100F] text-[#8C9895]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {phase === 'splash' && (
          <motion.div
            key="sd-splash"
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="py-8 space-y-2"
          >
            <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#E8A838]">
              14 – 14 TIEBREAKER
            </div>
            <div className="font-grotesk text-4xl sm:text-5xl font-black text-[#F26457]">
              ⚡ FINAL DEATH
            </div>
          </motion.div>
        )}

        {phase === 'deal' && (
          <motion.div
            key="sd-deal"
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="py-3 flex flex-col items-center gap-3"
          >
            <div className="text-xs font-bold text-[#32E6C5]">1 Fresh Card Dealt Per Player</div>
            <div className="w-28">
              <GodArt card={GOD_CARDS[5]} />
            </div>
          </motion.div>
        )}

        {phase === 'trait' && (
          <motion.div
            key="sd-trait"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="py-8 space-y-2"
          >
            <div className="text-xs font-mono text-[#8C9895]">SUDDEN DEATH TRAIT CALLED</div>
            <div className="font-grotesk text-3xl font-black text-[#32E6C5]">
              ⚡ POWER CLASH · WINNER TAKES MATCH!
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* =========================================================================
 * #10 VICTORY & DEFEAT PORTALS
 * ========================================================================= */
export function VictoryPortalsPreview({
  controls,
  reducedMotion,
}: {
  controls: StudioControlsState;
  reducedMotion: boolean;
}) {
  const isWin = controls.outcome === 'win';
  const isDraw = controls.outcome === 'tie';
  const cards = GOD_CARDS.slice(0, 6);

  return (
    <div className="relative w-full max-w-3xl h-[370px] rounded-2xl overflow-hidden bg-[#0A0E0D] border border-white/15 flex flex-col items-center justify-center p-6 text-center">
      {/* Falling Cards Flanks */}
      {!reducedMotion &&
        cards.map((c, idx) => {
          const leftSide = idx % 2 === 0;
          return (
            <motion.div
              key={c.id}
              initial={{ y: -110, opacity: 0.8 }}
              animate={{ y: 400, opacity: 0.9 }}
              transition={{
                duration: 4.5 / controls.cardFallSpeed,
                delay: idx * 0.65,
                repeat: Infinity,
                ease: 'linear',
              }}
              style={{ left: leftSide ? `${4 + idx * 4}%` : undefined, right: !leftSide ? `${4 + idx * 4}%` : undefined }}
              className="pointer-events-none absolute top-0 w-16 opacity-60"
            >
              <GodArt card={c} />
            </motion.div>
          );
        })}

      <div className="relative z-10 space-y-4">
        {isWin && <CheckmateDrawSvg className="w-12 h-12 mx-auto" color="#32E6C5" />}
        <h2
          className={`font-grotesk text-5xl font-black uppercase bg-clip-text text-transparent ${
            isWin
              ? 'bg-gradient-to-b from-[#FFF7D6] via-[#F5C55B] to-[#32E6C5]'
              : isDraw
                ? 'bg-gradient-to-b from-[#F3F6F5] to-[#E8A838]'
                : 'bg-gradient-to-b from-[#FFD7D2] to-[#F26457]'
          }`}
        >
          {isWin ? 'YOU WIN!' : isDraw ? 'MATCH DRAW' : 'DEFEAT'}
        </h2>
        <div className="font-mono text-lg font-black text-[#F3F6F5]">
          YOU {isWin ? '15 — 10' : isDraw ? '14 — 14' : '10 — 15'} ATLASBOT
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-[11px] font-bold">
          <span className="px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5]">
            Best Streak: 5×
          </span>
          <span className="px-3 py-1 rounded-full bg-[#241C0E] border border-[#E8A838]/50 text-[#E8A838]">
            Biggest Win: Karna vs Hecate (+19)
          </span>
        </div>
        <div className="flex justify-center gap-3 pt-1">
          <span className="px-5 py-2.5 rounded-xl bg-[#32E6C5] text-[#081311] text-xs font-extrabold">
            {controls.seriesMode === 'draft' ? 'NEXT GAME →' : 'PLAY AGAIN'}
          </span>
          <span className="px-5 py-2.5 rounded-xl bg-[#141918] border border-white/15 text-[#F3F6F5] text-xs font-bold">
            BACK TO LOBBY
          </span>
        </div>
      </div>
    </div>
  );
}
