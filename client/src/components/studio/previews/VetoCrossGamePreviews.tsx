import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { ALL_GAME_IDS, GAME_METADATA } from '@tworivals/shared';
import { GameSvgIcon } from '../../GameSvgIcon';
import { ChessPieceSvg } from '../../games/ChessPieces';
import { sound } from '../../../lib/sound';
import { soundEngine } from '../../../lib/soundEngine';
import { draftAudio } from '../../../lib/draftAudio';

interface BasePreviewProps {
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}

/* =========================================================================
 * #11 VETO BAN SLASH & SHATTER
 * ========================================================================= */
const VETO_CARDS = ALL_GAME_IDS.slice(0, 4);

export function BanSlashPreview({ speed, reducedMotion, replayEpoch }: BasePreviewProps) {
  const [scanIdx, setScanIdx] = useState<number>(0);
  const [phase, setPhase] = useState<'scanning' | 'locked' | 'banned'>('scanning');
  const targetIdx = 2; // Gods Trump Clash / Clash of Pantheons

  useEffect(() => {
    setPhase('scanning');
    setScanIdx(0);

    if (reducedMotion) {
      setScanIdx(targetIdx);
      setPhase('banned');
      return;
    }

    const timers: number[] = [];
    const hopTimes = [160, 340, 560, 820, 1140]; // decelerating scan
    hopTimes.forEach((ms, i) => {
      timers.push(
        window.setTimeout(() => {
          const next = i === hopTimes.length - 1 ? targetIdx : i % VETO_CARDS.length;
          setScanIdx(next);
          draftAudio.botScanBlip();
        }, Math.round(ms / speed))
      );
    });

    timers.push(
      window.setTimeout(() => {
        setPhase('locked');
        sound.tick();
      }, Math.round(1450 / speed))
    );

    timers.push(
      window.setTimeout(() => {
        setPhase('banned');
        draftAudio.banLock();
      }, Math.round(1880 / speed))
    );

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [speed, reducedMotion, replayEpoch]);

  return (
    <div className="w-full max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#121817] border border-white/10">
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-[#F5A623] animate-pulse" />
          <span className="text-[#F5A623] uppercase tracking-wider">AtlasBot Veto Turn</span>
        </div>
        <span className="text-[11px] font-mono text-[#8C9895]">
          {phase === 'scanning' ? 'Scanning pool...' : phase === 'locked' ? 'Target acquired' : 'Banned from series'}
        </span>
      </div>

      <motion.div
        animate={
          phase === 'banned' && !reducedMotion
            ? { x: [0, -5, 5, -3, 2, 0] }
            : { x: 0 }
        }
        transition={{ duration: 0.28 }}
        className="grid grid-cols-2 sm:grid-cols-4 gap-3"
      >
        {VETO_CARDS.map((gid, idx) => {
          const meta = GAME_METADATA[gid];
          const isScanning = phase === 'scanning' && scanIdx === idx;
          const isTarget = idx === targetIdx && phase !== 'scanning';
          const isBanned = idx === targetIdx && phase === 'banned';

          return (
            <div
              key={gid}
              className={`relative overflow-hidden rounded-xl border p-3.5 transition-colors ${
                isBanned
                  ? 'bg-[#170E0E] border-[#F26457]/60 opacity-65'
                  : isTarget
                    ? 'bg-[#201212] border-[#F26457]'
                    : isScanning
                      ? 'bg-[#1E1A11] border-[#F5A623]'
                      : 'bg-[#121817] border-white/10'
              }`}
            >
              {/* Diagonal hatch on ban */}
              {isBanned && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(-45deg, #F26457 0px, #F26457 4px, transparent 4px, transparent 12px)',
                  }}
                />
              )}

              {/* Corner lock brackets */}
              {(isScanning || isTarget) && !isBanned && (
                <div className="pointer-events-none absolute inset-1.5">
                  <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#F5A623]" />
                  <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#F5A623]" />
                  <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-[#F5A623]" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-[#F5A623]" />
                </div>
              )}

              {/* Diagonal laser slash + 14 shards */}
              <AnimatePresence>
                {isBanned && !reducedMotion && (
                  <>
                    <motion.div
                      initial={{ scaleX: 0, opacity: 1 }}
                      animate={{ scaleX: 1.4, opacity: 0 }}
                      transition={{ duration: 0.36 / speed, ease: [0.22, 1, 0.36, 1] }}
                      className="pointer-events-none absolute left-[-20%] top-1/2 w-[140%] h-1 bg-gradient-to-r from-transparent via-[#FF4757] to-white -rotate-35 origin-left z-20"
                    />
                    {Array.from({ length: 14 }).map((_, sIdx) => {
                      const angle = (sIdx / 14) * Math.PI * 2;
                      const dist = 28 + (sIdx % 3) * 14;
                      return (
                        <motion.span
                          key={sIdx}
                          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                          animate={{
                            x: Math.cos(angle) * dist,
                            y: Math.sin(angle) * dist,
                            opacity: 0,
                            scale: 0.2,
                            rotate: sIdx * 42,
                          }}
                          transition={{ duration: 0.55 / speed, ease: 'easeOut' }}
                          className="pointer-events-none absolute left-1/2 top-1/2 w-1.5 h-1.5 bg-[#F26457] z-20"
                        />
                      );
                    })}
                  </>
                )}
              </AnimatePresence>

              <div className="relative z-10 flex flex-col items-center text-center gap-2 py-2">
                <div className="w-10 h-10 rounded-lg bg-[#0D1211] border border-white/10 flex items-center justify-center text-[#DCE5E2]">
                  <GameSvgIcon gameId={gid} className="w-5 h-5" />
                </div>
                <p
                  className={`text-xs font-extrabold truncate max-w-full ${
                    isBanned ? 'line-through text-[#F26457]' : 'text-[#F3F6F5]'
                  }`}
                >
                  {meta.name}
                </p>
              </div>

              {isBanned && (
                <motion.div
                  initial={reducedMotion ? false : { scale: 1.8, opacity: 0, rotate: -14 }}
                  animate={{ scale: 1, opacity: 1, rotate: -8 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="absolute inset-x-3 bottom-2 z-20 py-0.5 rounded bg-[#F26457] text-[#0A0E0D] text-[10px] font-black uppercase tracking-widest text-center shadow-lg"
                >
                  BANNED
                </motion.div>
              )}
            </div>
          );
        })}
      </motion.div>
    </div>
  );
}

/* =========================================================================
 * #12 COUNTRY INTRO & VS BADGES
 * ========================================================================= */
export function CountryIntroPreview({ reducedMotion, replayEpoch }: BasePreviewProps) {
  const [botIsHuman, setBotIsHuman] = useState(true);

  return (
    <div key={replayEpoch} className="w-full max-w-xl space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            sound.click();
            setBotIsHuman((v) => !v);
          }}
          className="px-3 py-1 rounded-lg bg-[#121817] border border-white/10 hover:border-[#32E6C5]/40 text-[11px] font-bold text-[#DCE5E2] cursor-pointer"
        >
          Rival Type: {botIsHuman ? 'Human (🇺🇸 US)' : 'AI (🤖 AtlasBot)'}
        </button>
      </div>

      {/* Pre-match VS card */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl bg-[#121817] border border-white/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#102320] border border-[#32E6C5]/50 flex items-center justify-center text-2xl shrink-0">
            🇮🇳
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black text-[#F3F6F5] truncate">You</p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#102320] border border-[#246E61] text-[10px] font-bold text-[#32E6C5]">
              🇮🇳 India
            </span>
          </div>
        </div>

        <div className="px-3 py-1 rounded-full bg-[#0A0E0D] border border-white/10 text-xs font-black text-[#8C9895] shrink-0">
          VS
        </div>

        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0 text-right">
            <p className="text-sm font-black text-[#F3F6F5] truncate">
              {botIsHuman ? 'Skywalker_99' : 'AtlasBot'}
            </p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/40 text-[10px] font-bold text-[#E8A838]">
              {botIsHuman ? '🇺🇸 United States' : '🤖 Atlas AI'}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#241C0E] border border-[#E8A838]/50 flex items-center justify-center text-2xl shrink-0">
            {botIsHuman ? '🇺🇸' : '🤖'}
          </div>
        </div>
      </motion.div>

      {/* Rival Chat System Welcome Banner */}
      <div className="rounded-xl bg-[#0D1211] border border-white/10 p-3 space-y-2">
        <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C9895]">
          Rival Chat · System Welcome
        </p>
        <div className="px-3 py-2 rounded-lg bg-[#121817] border border-[#246E61]/50 text-xs text-[#DCE5E2] flex flex-wrap items-center gap-1.5">
          <span className="text-[#32E6C5] font-bold">🇮🇳 India</span>
          <span className="text-[#8C9895]">vs</span>
          <span className="text-[#E8A838] font-bold">
            {botIsHuman ? '🇺🇸 United States' : '🤖 Atlas AI'}
          </span>
          <span className="text-[#8C9895]">· Match locked. Raw IPs never shared.</span>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #13 CHESS PIECE GLIDE, CHECK & CAPTURED TRAY
 * ========================================================================= */
const CHESS_PLIES = [
  { label: 'Start', notation: 'Initial position', qSquare: { row: 3, col: 3 }, check: false, matLead: '+5', capturedWhite: ['wp', 'wp'], capturedBlack: ['bp', 'bn', 'br'] },
  { label: '1. Qh5+', notation: 'Qh5+ (Check!)', qSquare: { row: 0, col: 5 }, check: true, matLead: '+9', capturedWhite: ['wp', 'wp'], capturedBlack: ['bp', 'bn', 'br', 'bq'] },
  { label: '2. Qxf7#', notation: 'Qxf7# Mate', qSquare: { row: 1, col: 5 }, check: true, matLead: '+9', capturedWhite: ['wp', 'wp'], capturedBlack: ['bp', 'bp', 'bn', 'br', 'bq'] },
];

export function ChessGlidePreview({ speed, reducedMotion, replayEpoch }: BasePreviewProps) {
  const [plyIdx, setPlyIdx] = useState(1);

  useEffect(() => {
    setPlyIdx(0);
    const t = window.setTimeout(() => {
      setPlyIdx(1);
      sound.chessCheck();
    }, Math.round(450 / speed));
    return () => window.clearTimeout(t);
  }, [speed, replayEpoch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPlyIdx((p) => Math.max(0, p - 1));
      if (e.key === 'ArrowRight') setPlyIdx((p) => Math.min(CHESS_PLIES.length - 1, p + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const current = CHESS_PLIES[plyIdx];

  return (
    <div className="w-full max-w-xl space-y-4">
      {/* Mini 6x4 interactive tactical slice */}
      <div className="relative mx-auto w-[min(100%,336px)] aspect-[6/4] rounded-xl overflow-hidden border border-white/15 shadow-2xl grid grid-cols-6 grid-rows-4">
        {Array.from({ length: 24 }).map((_, idx) => {
          const row = Math.floor(idx / 6);
          const col = idx % 6;
          const isLight = (row + col) % 2 === 0;
          const isBlackKing = row === 0 && col === 4;
          const isBlackRook = row === 0 && col === 0;
          const isBlackPawn = row === 1 && (col === 3 || col === 4);
          const isWhiteBishop = row === 3 && col === 2;

          return (
            <div
              key={idx}
              className={`relative flex items-center justify-center ${
                isLight ? 'bg-[#DCE3DF]' : 'bg-[#4D6879]'
              }`}
            >
              {isBlackKing && current.check && (
                <motion.div
                  animate={reducedMotion ? undefined : { opacity: [0.45, 0.9, 0.45] }}
                  transition={{ duration: 0.9, repeat: Infinity }}
                  className="absolute inset-0 bg-radial from-[#F26457]/80 to-[#F26457]/20"
                />
              )}
              {isBlackKing && <ChessPieceSvg code="bk" className="w-[78%] h-[78%] relative z-10" />}
              {isBlackRook && <ChessPieceSvg code="br" className="w-[78%] h-[78%] relative z-10" />}
              {isBlackPawn && <ChessPieceSvg code="bp" className="w-[74%] h-[74%] relative z-10" />}
              {isWhiteBishop && <ChessPieceSvg code="wb" className="w-[78%] h-[78%] relative z-10" />}
            </div>
          );
        })}

        {/* Gliding White Queen */}
        <motion.div
          animate={{
            left: `${(current.qSquare.col / 6) * 100}%`,
            top: `${(current.qSquare.row / 4) * 100}%`,
          }}
          transition={
            reducedMotion ? { duration: 0 } : { duration: 0.15 / speed, ease: [0.22, 1, 0.36, 1] }
          }
          className="absolute w-[16.6667%] h-[25%] flex items-center justify-center pointer-events-none z-20"
        >
          <ChessPieceSvg code="wq" className="w-[82%] h-[82%]" />
        </motion.div>
      </div>

      {/* Captured SVG Tray + Dedicated +9 Material Column */}
      <div className="bg-[#121817] border border-white/10 rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 min-h-[52px]">
        <div className="flex-1 flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center -space-x-2">
            {current.capturedBlack.map((code, i) => (
              <ChessPieceSvg key={i} code={code} variant="tray" className="w-7 h-7" />
            ))}
          </div>
          <div className="flex items-center -space-x-2 opacity-65">
            {current.capturedWhite.map((code, i) => (
              <ChessPieceSvg key={i} code={code} variant="tray" className="w-6 h-6" />
            ))}
          </div>
        </div>
        <div className="shrink-0 pl-3 border-l border-white/10 flex items-center justify-center min-w-[52px]">
          <span className="px-2 py-0.5 rounded-md bg-[#102320] border border-[#246E61] text-xs font-mono font-black text-[#32E6C5] tabular-nums">
            {current.matLead}
          </span>
        </div>
      </div>

      {/* Scrubber Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#121817] border border-white/10 rounded-xl px-3 py-2">
        <span className="text-xs font-mono font-bold text-[#32E6C5]">{current.notation}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => { sound.click(); setPlyIdx(0); }}
            disabled={plyIdx === 0}
            className="p-1.5 rounded-lg bg-[#0D1211] border border-white/10 text-[#DCE5E2] disabled:opacity-35 cursor-pointer"
            aria-label="First ply"
          >
            <ChevronFirst className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { sound.click(); setPlyIdx((p) => Math.max(0, p - 1)); }}
            disabled={plyIdx === 0}
            className="p-1.5 rounded-lg bg-[#0D1211] border border-white/10 text-[#DCE5E2] disabled:opacity-35 cursor-pointer"
            aria-label="Previous ply"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { sound.chessMove(); setPlyIdx((p) => Math.min(CHESS_PLIES.length - 1, p + 1)); }}
            disabled={plyIdx === CHESS_PLIES.length - 1}
            className="p-1.5 rounded-lg bg-[#0D1211] border border-white/10 text-[#DCE5E2] disabled:opacity-35 cursor-pointer"
            aria-label="Next ply"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => { sound.chessCheck(); setPlyIdx(CHESS_PLIES.length - 1); }}
            disabled={plyIdx === CHESS_PLIES.length - 1}
            className="p-1.5 rounded-lg bg-[#0D1211] border border-white/10 text-[#DCE5E2] disabled:opacity-35 cursor-pointer"
            aria-label="Latest ply"
          >
            <ChevronLast className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #14 WORDLE TILE 3D FLIP & KEYBOARD
 * ========================================================================= */
const WORDLE_ROW = [
  { letter: 'C', state: 'correct' as const },
  { letter: 'L', state: 'present' as const },
  { letter: 'A', state: 'absent' as const },
  { letter: 'S', state: 'present' as const },
  { letter: 'H', state: 'correct' as const },
];

export function WordleFlipPreview({ speed, reducedMotion, replayEpoch }: BasePreviewProps) {
  const [revealedCount, setRevealedCount] = useState(0);
  const [botPulseCol, setBotPulseCol] = useState(0);
  const [pressedKey, setPressedKey] = useState<string | null>(null);

  useEffect(() => {
    setRevealedCount(0);
    if (reducedMotion) {
      setRevealedCount(5);
      return;
    }

    const timers: number[] = [];
    WORDLE_ROW.forEach((cell, i) => {
      timers.push(
        window.setTimeout(() => {
          setRevealedCount(i + 1);
          sound.wordleTile(cell.state, i);
        }, Math.round((240 + i * 210) / speed))
      );
    });

    const botInterval = window.setInterval(() => {
      setBotPulseCol((c) => (c + 1) % 6);
    }, Math.round(420 / speed));

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(botInterval);
    };
  }, [speed, reducedMotion, replayEpoch]);

  return (
    <div className="w-full max-w-md space-y-5 flex flex-col items-center">
      {/* 5-tile 3D flip row */}
      <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
        {WORDLE_ROW.map((cell, i) => {
          const flipped = i < revealedCount;
          const colors =
            cell.state === 'correct'
              ? 'bg-[#102E29] border-[#32E6C5] text-[#32E6C5]'
              : cell.state === 'present'
                ? 'bg-[#291E0B] border-[#F5A623] text-[#F5A623]'
                : 'bg-[#181E1D] border-white/15 text-[#8C9895]';

          return (
            <motion.div
              key={i}
              initial={false}
              animate={
                flipped
                  ? { rotateX: [0, 90, 0], scale: [1, 1.06, 1] }
                  : { rotateX: 0, scale: 1 }
              }
              transition={{ duration: reducedMotion ? 0 : 0.42 / speed }}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl border-2 flex items-center justify-center text-2xl font-black transition-colors ${
                flipped ? colors : 'bg-[#121817] border-white/20 text-[#F3F6F5]'
              }`}
            >
              {cell.letter}
            </motion.div>
          );
        })}
      </div>

      {/* AtlasBot color-only radar */}
      <div className="w-full rounded-xl bg-[#121817] border border-white/10 p-3 flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold text-[#F5A623]">AtlasBot · Guess 2/6</span>
        <div className="flex items-center gap-1.5">
          {['correct', 'absent', 'present', 'absent', 'correct'].map((kind, i) => {
            const lit = i < botPulseCol || revealedCount === 5;
            return (
              <span
                key={i}
                className={`w-4 h-4 rounded transition-colors ${
                  !lit
                    ? 'bg-white/10'
                    : kind === 'correct'
                      ? 'bg-[#32E6C5]'
                      : kind === 'present'
                        ? 'bg-[#F5A623]'
                        : 'bg-[#34403D]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Interactive Keyboard Strip */}
      <div className="flex flex-wrap justify-center gap-1.5">
        {['Q', 'W', 'C', 'L', 'A', 'S', 'H', 'R', 'E'].map((k) => {
          const match = WORDLE_ROW.find((w) => w.letter === k);
          const tone =
            revealedCount === 5 && match
              ? match.state === 'correct'
                ? 'bg-[#32E6C5] text-[#0A0E0D] border-[#32E6C5]'
                : match.state === 'present'
                  ? 'bg-[#F5A623] text-[#0A0E0D] border-[#F5A623]'
                  : 'bg-[#1B2220] text-[#7D8A87] border-white/10'
              : 'bg-[#141918] text-[#F3F6F5] border-white/15';
          return (
            <motion.button
              key={k}
              type="button"
              whileTap={reducedMotion ? undefined : { scale: 0.9 }}
              onClick={() => {
                setPressedKey(k);
                sound.click();
                window.setTimeout(() => setPressedKey(null), 150);
              }}
              className={`w-9 h-10 rounded-lg border text-xs font-black cursor-pointer transition-colors ${tone} ${
                pressedKey === k ? 'ring-2 ring-[#32E6C5]' : ''
              }`}
            >
              {k}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
 * #15 RPS 3-2-1 SINGLE-FIRE REVEAL
 * ========================================================================= */
export function RpsRevealPreview({ speed, reducedMotion, replayEpoch }: BasePreviewProps) {
  const [roundNum, setRoundNum] = useState(1);
  const [step, setStep] = useState<'3' | '2' | '1' | 'shoot'>('3');
  const [updateCount, setUpdateCount] = useState(0);
  const fireCountMapRef = useRef<Record<string, number>>({});
  const lastKeyRef = useRef<string>('');

  const revealKey = `${replayEpoch}-r${roundNum}`;

  const runSequence = useCallback(() => {
    if (lastKeyRef.current === revealKey) return;
    lastKeyRef.current = revealKey;
    fireCountMapRef.current[revealKey] = (fireCountMapRef.current[revealKey] ?? 0) + 1;

    if (reducedMotion) {
      setStep('shoot');
      return;
    }

    setStep('3');
    sound.tick();
    const t2 = window.setTimeout(() => {
      setStep('2');
      sound.tick();
    }, Math.round(450 / speed));
    const t1 = window.setTimeout(() => {
      setStep('1');
      sound.tick();
    }, Math.round(900 / speed));
    const ts = window.setTimeout(() => {
      setStep('shoot');
      soundEngine.clashImpact();
    }, Math.round(1350 / speed));

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t1);
      window.clearTimeout(ts);
    };
  }, [revealKey, speed, reducedMotion]);

  useEffect(() => {
    return runSequence();
  }, [runSequence]);

  const firesForKey = fireCountMapRef.current[revealKey] ?? 1;

  return (
    <div className="w-full max-w-lg space-y-5">
      {/* Single-fire Telemetry Guard */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#121817] border border-white/10 text-xs">
        <span className="font-mono text-[#8C9895]">
          revealKey: <strong className="text-[#32E6C5]">{revealKey}</strong>
        </span>
        <span className="inline-flex items-center gap-1 font-mono font-bold text-[#32E6C5]">
          <Lock className="w-3 h-3" /> Fires: {firesForKey} (no double-countdown)
        </span>
      </div>

      {/* Clash Arena */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="rounded-2xl bg-[#102320] border border-[#32E6C5]/50 p-4 text-center space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[#32E6C5]">You</p>
          <motion.div
            key={`${revealKey}-${step === 'shoot' ? 'open' : 'shut'}`}
            initial={reducedMotion ? false : { rotateY: 90, scale: 0.9 }}
            animate={{ rotateY: 0, scale: 1 }}
            className="text-4xl py-2"
          >
            {step === 'shoot' ? '🪨' : '✊'}
          </motion.div>
          <p className="text-xs font-black text-[#F3F6F5]">{step === 'shoot' ? 'ROCK' : 'LOCKED'}</p>
        </div>

        <div className="w-16 h-16 rounded-full bg-[#121817] border-2 border-[#32E6C5]/50 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.span
              key={step}
              initial={reducedMotion ? false : { scale: 1.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={reducedMotion ? undefined : { scale: 0.7, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className={`font-black tabular-nums ${
                step === 'shoot' ? 'text-xs text-[#32E6C5]' : 'text-2xl text-[#F5A623]'
              }`}
            >
              {step === 'shoot' ? 'WIN!' : step}
            </motion.span>
          </AnimatePresence>
        </div>

        <div className="rounded-2xl bg-[#241C0E] border border-[#E8A838]/40 p-4 text-center space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[#E8A838]">AtlasBot</p>
          <motion.div
            key={`bot-${revealKey}-${step === 'shoot' ? 'open' : 'shut'}`}
            initial={reducedMotion ? false : { rotateY: -90, scale: 0.9 }}
            animate={{ rotateY: 0, scale: 1 }}
            className="text-4xl py-2"
          >
            {step === 'shoot' ? '✂️' : '❔'}
          </motion.div>
          <p className="text-xs font-black text-[#F3F6F5]">{step === 'shoot' ? 'SCISSORS' : 'HIDDEN'}</p>
        </div>
      </div>

      {/* Verification Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            sound.click();
            setRoundNum((r) => r + 1);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#32E6C5] text-[#0A0E0D] text-xs font-black cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> New Round Key
        </button>
        <button
          type="button"
          onClick={() => {
            sound.click();
            setUpdateCount((c) => c + 1);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121817] border border-white/15 hover:border-[#F5A623] text-xs font-bold text-[#DCE5E2] cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-[#F5A623]" />
          Simulate Packet Rerender ({updateCount})
        </button>
      </div>
    </div>
  );
}
