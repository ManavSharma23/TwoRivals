import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Flame, RefreshCw, Trophy, Volume2, Wifi, XCircle } from 'lucide-react';
import { GOD_CARDS, RELIC_CARDS } from '@tworivals/shared';
import { StudioControlsState } from '../studioConfig';
import { sound } from '../../../lib/sound';
import { soundEngine } from '../../../lib/soundEngine';
import { draftAudio } from '../../../lib/draftAudio';

interface BasePreviewProps {
  controls: StudioControlsState;
  onPatchControls: (patch: Partial<StudioControlsState>) => void;
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}

/* =========================================================================
 * #16 FLOATING REACTION BUBBLES
 * ========================================================================= */
const EMOTES = ['GG', 'Nice!', 'Close!', 'Wow!', '🔥', '👀'] as const;

interface FloatingBubble {
  id: number;
  label: string;
  xOffset: number;
}

export function FloatingEmotesPreview({ speed, reducedMotion, replayEpoch }: BasePreviewProps) {
  const [bubbles, setBubbles] = useState<FloatingBubble[]>([]);

  const fireBubble = useCallback(
    (label: string) => {
      soundEngine.emoteSparkle();
      const id = Date.now() + Math.random();
      const xOffset = (Math.random() - 0.5) * 140;
      setBubbles((prev) => [...prev.slice(-10), { id, label, xOffset }]);
      window.setTimeout(() => {
        setBubbles((prev) => prev.filter((b) => b.id !== id));
      }, Math.round(1600 / speed));
    },
    [speed]
  );

  useEffect(() => {
    fireBubble('🔥');
  }, [replayEpoch, fireBubble]);

  return (
    <div className="w-full max-w-md space-y-5">
      <div className="relative h-56 rounded-2xl bg-[#121817] border border-white/10 overflow-hidden flex items-center justify-center">
        <span className="text-[11px] font-mono uppercase tracking-widest text-[#566360]">
          GPU Float Stage · Click any reaction below
        </span>

        <AnimatePresence>
          {bubbles.map((b) => (
            <motion.div
              key={b.id}
              initial={
                reducedMotion
                  ? { opacity: 1, y: 0, x: b.xOffset }
                  : { opacity: 0, y: 76, scale: 0.7, x: b.xOffset }
              }
              animate={
                reducedMotion
                  ? { opacity: 0, y: -24, x: b.xOffset }
                  : { opacity: [0, 1, 1, 0], y: -90, scale: [0.7, 1.08, 1], x: b.xOffset }
              }
              exit={{ opacity: 0 }}
              transition={{ duration: 1.5 / speed, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute bottom-6 px-3.5 py-1.5 rounded-full bg-[#102320]/90 backdrop-blur-md border border-[#32E6C5]/50 text-xs font-extrabold text-[#F3F6F5] shadow-lg"
            >
              {b.label}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {EMOTES.map((em) => (
          <motion.button
            key={em}
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.9 }}
            onClick={() => fireBubble(em)}
            className="px-3.5 py-2 rounded-full bg-[#121817] border border-white/15 hover:border-[#32E6C5] text-xs font-bold text-[#F3F6F5] cursor-pointer transition-colors"
          >
            {em}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/* =========================================================================
 * #17 REMATCH HANDSHAKE & FORFEIT
 * ========================================================================= */
export function RematchDisconnectPreview({
  controls,
  onPatchControls,
  reducedMotion,
  replayEpoch,
}: BasePreviewProps) {
  const isRematch = controls.disconnectMode === 'rematch';

  return (
    <div key={replayEpoch} className="w-full max-w-md space-y-4">
      <div className="flex justify-center gap-2">
        {(['rematch', 'forfeit'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => {
              sound.click();
              onPatchControls({ disconnectMode: mode });
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
              controls.disconnectMode === mode
                ? 'bg-[#32E6C5] border-[#32E6C5] text-[#0A0E0D]'
                : 'bg-[#121817] border-white/10 text-[#DCE5E2]'
            }`}
          >
            {mode === 'rematch' ? '🔥 Rematch Request' : '🏆 Disconnect Forfeit'}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {isRematch ? (
          <motion.div
            key="rematch"
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -10 }}
            className="rounded-2xl bg-gradient-to-br from-[#241C0E] to-[#121817] border border-[#E8A838]/60 p-5 text-center space-y-3"
          >
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8A838]/20 text-[#E8A838] text-xs font-black">
              <Flame className="w-3.5 h-3.5" /> REMATCH REQUESTED
            </div>
            <p className="text-base font-black text-[#F3F6F5]">🔥 AtlasBot wants a Rematch!</p>
            <p className="text-xs text-[#8C9895]">
              Both players keep their session rivalry score when accepted.
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => soundEngine.formatLock()}
                className="px-4 py-2 rounded-xl bg-[#32E6C5] text-[#0A0E0D] text-xs font-black cursor-pointer"
              >
                Accept Rematch
              </button>
              <button
                type="button"
                onClick={() => sound.click()}
                className="px-4 py-2 rounded-xl bg-[#0D1211] border border-white/15 text-xs font-bold text-[#DCE5E2] cursor-pointer"
              >
                Back to Lobby
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="forfeit"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
            className="rounded-2xl bg-gradient-to-br from-[#102320] to-[#121817] border border-[#32E6C5]/60 p-5 text-center space-y-3"
          >
            <div className="w-11 h-11 mx-auto rounded-full bg-[#32E6C5]/15 border border-[#32E6C5] flex items-center justify-center text-[#32E6C5]">
              <Trophy className="w-5 h-5" />
            </div>
            <p className="text-2xl font-black text-[#32E6C5]">🏆 YOU WIN!</p>
            <p className="text-xs font-bold text-[#F3F6F5] bg-[#0D1211] border border-white/10 rounded-lg py-1.5 px-3">
              Opponent disconnected — Victory by forfeit
            </p>
            <p className="text-[11px] font-mono text-[#8C9895]">
              3-second disconnect grace window elapsed cleanly.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* =========================================================================
 * #18 CONNECTION & WAKE-UP BANNERS
 * ========================================================================= */
const BANNER_COPY = {
  connecting: {
    text: 'Connecting to TwoRivals server...',
    sub: 'Initial Socket.IO handshake over WSS',
    ring: 'border-t-[#32E6C5]',
    border: 'border-[#246E61]/80',
  },
  waking: {
    text: 'Waking up free game server (~30s)...',
    sub: 'Render free-tier cold start detection banner',
    ring: 'border-t-[#F5A623]',
    border: 'border-[#F5A623]/60',
  },
  reconnecting: {
    text: 'Reconnecting...',
    sub: 'Restoring guest HMAC session & active room state',
    ring: 'border-t-[#F26457]',
    border: 'border-[#F26457]/60',
  },
} as const;

export function ConnectionBannersPreview({ controls, onPatchControls }: BasePreviewProps) {
  const cfg = BANNER_COPY[controls.bannerState];

  return (
    <div className="w-full max-w-md space-y-5 flex flex-col items-center">
      <div className="flex flex-wrap justify-center gap-2">
        {(['connecting', 'waking', 'reconnecting'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              sound.click();
              onPatchControls({ bannerState: st });
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
              controls.bannerState === st
                ? 'bg-[#32E6C5] border-[#32E6C5] text-[#0A0E0D]'
                : 'bg-[#121817] border-white/10 text-[#DCE5E2]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <motion.div
        key={controls.bannerState}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`px-4 py-2.5 rounded-full bg-[#101816]/95 border ${cfg.border} shadow-xl flex items-center gap-2.5 text-xs font-semibold text-[#F3F6F5] max-w-full`}
      >
        <span
          className={`w-3.5 h-3.5 rounded-full border-2 border-white/20 ${cfg.ring} animate-spin shrink-0`}
        />
        <span className="truncate">{cfg.text}</span>
      </motion.div>

      <div className="flex items-center gap-2 text-[11px] font-mono text-[#8C9895]">
        <Wifi className="w-3.5 h-3.5 text-[#32E6C5]" />
        <span>{cfg.sub}</span>
      </div>
    </div>
  );
}

/* =========================================================================
 * #19 FULL GAME SOUND BOARD
 * ========================================================================= */
interface SoundPad {
  id: string;
  label: string;
  module: 'sound' | 'soundEngine' | 'draftAudio';
  play: () => void;
}

const SOUND_PADS: SoundPad[] = [
  { id: 'click', label: 'UI Click', module: 'sound', play: () => sound.click() },
  { id: 'flip', label: 'Card Flip', module: 'sound', play: () => sound.flip() },
  { id: 'drop', label: 'Connect4 Drop', module: 'sound', play: () => sound.connect4Drop() },
  { id: 'chess_move', label: 'Chess Move', module: 'sound', play: () => sound.chessMove() },
  { id: 'chess_check', label: 'Chess Check', module: 'sound', play: () => sound.chessCheck() },
  { id: 'wordle_tile', label: 'Wordle Mint', module: 'sound', play: () => sound.wordleTile('correct', 4) },
  { id: 'win', label: 'Victory Chime', module: 'sound', play: () => sound.win() },
  { id: 'lose', label: 'Defeat Tone', module: 'sound', play: () => sound.lose() },
  { id: 'whoosh', label: 'Whoosh Transition', module: 'soundEngine', play: () => soundEngine.whoosh() },
  { id: 'roulette', label: 'Shuffle Tick', module: 'soundEngine', play: () => soundEngine.rouletteTick() },
  { id: 'clash_impact', label: 'Clash Impact', module: 'soundEngine', play: () => soundEngine.cardClashImpact() },
  { id: 'relic_act', label: 'Relic Activate', module: 'soundEngine', play: () => soundEngine.relicActivate() },
  { id: 'low_alert', label: 'Red Timer Alert', module: 'soundEngine', play: () => soundEngine.lowTimeAlert(2) },
  { id: 'series_win', label: 'Series Victory', module: 'soundEngine', play: () => soundEngine.seriesVictory() },
  { id: 'ban_lock', label: 'Veto Ban Slam', module: 'draftAudio', play: () => draftAudio.banLock() },
  { id: 'pick_lock', label: 'Veto Pick Lock', module: 'draftAudio', play: () => draftAudio.pickLock() },
];

export function SoundBoardPreview({ reducedMotion }: BasePreviewProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pulseCount, setPulseCount] = useState(0);

  return (
    <div className="w-full max-w-2xl space-y-4">
      {/* Live Waveform Header */}
      <div className="rounded-xl bg-[#121817] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#DCE5E2]">
          <Volume2 className="w-4 h-4 text-[#32E6C5]" />
          <span>{sound.muted ? 'Muted (toggle Sound On in top bar)' : activeId ? `Triggered: ${activeId}` : 'Click any pad to synthesize Web Audio SFX'}</span>
        </div>
        <div className="flex items-end gap-1 h-5">
          {[0.4, 0.9, 0.6, 1, 0.7, 0.5, 0.85].map((h, i) => (
            <motion.span
              key={`${pulseCount}-${i}`}
              initial={reducedMotion ? false : { scaleY: h }}
              animate={{ scaleY: 0.2 }}
              transition={{ duration: 0.45, delay: i * 0.03 }}
              className="w-1 h-5 rounded-full bg-[#32E6C5] origin-bottom"
            />
          ))}
        </div>
      </div>

      {/* 16 Pads */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {SOUND_PADS.map((pad) => {
          const isActive = activeId === pad.id;
          return (
            <button
              key={pad.id}
              type="button"
              onClick={() => {
                pad.play();
                setActiveId(pad.id);
                setPulseCount((c) => c + 1);
              }}
              className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#102320] border-[#32E6C5]'
                  : 'bg-[#121817] border-white/10 hover:border-[#32E6C5]/50'
              }`}
            >
              <p className="text-xs font-extrabold text-[#F3F6F5] truncate">{pad.label}</p>
              <p className="text-[10px] font-mono text-[#8C9895] mt-0.5">{pad.module}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
 * #20 54-DEITY + 14-RELIC ASSET AUDIT
 * ========================================================================= */
export function AssetAuditPreview({ replayEpoch }: BasePreviewProps) {
  const [loadedUrls, setLoadedUrls] = useState<string[]>([]);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  const allAssets = [
    ...GOD_CARDS.map((g) => ({ label: g.name, url: g.imageUrl })),
    ...RELIC_CARDS.map((r) => ({ label: r.name, url: r.imageUrl })),
  ];
  const totalCount = allAssets.length; // 68

  const runAudit = useCallback(() => {
    let cancelled = false;
    setRunning(true);
    setLoadedUrls([]);
    setFailedUrls([]);

    const cleanupImages: HTMLImageElement[] = [];

    allAssets.forEach((asset) => {
      const img = new Image();
      cleanupImages.push(img);
      img.onload = () => {
        if (cancelled) return;
        setLoadedUrls((prev) => [...prev, asset.url]);
      };
      img.onerror = () => {
        if (cancelled) return;
        setFailedUrls((prev) => [...prev, `${asset.label} (${asset.url})`]);
      };
      img.src = asset.url;
    });

    const doneTimer = window.setTimeout(() => {
      if (!cancelled) setRunning(false);
    }, 1400);

    return () => {
      cancelled = true;
      window.clearTimeout(doneTimer);
      cleanupImages.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return runAudit();
  }, [runAudit, replayEpoch]);

  const doneCount = loadedUrls.length + failedUrls.length;
  const pct = Math.round((doneCount / totalCount) * 100);

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="rounded-xl bg-[#121817] border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-black text-[#F3F6F5]">
              {loadedUrls.length}/{totalCount} Loaded
              {failedUrls.length > 0 && (
                <span className="ml-2 text-[#F26457]">· {failedUrls.length} Failed</span>
              )}
            </p>
            <p className="text-[11px] font-mono text-[#8C9895]">
              {GOD_CARDS.length} Deities + {RELIC_CARDS.length} Relics (`/cards/*.webp`)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.click();
              runAudit();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
            Re-run Audit
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 rounded-full bg-[#0A0E0D] overflow-hidden border border-white/10">
          <div
            className="h-full bg-[#32E6C5] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>

        {failedUrls.length > 0 ? (
          <div className="rounded-lg bg-[#251312] border border-[#F26457]/50 p-3 space-y-1">
            <p className="text-xs font-black text-[#F26457] flex items-center gap-1.5">
              <XCircle className="w-4 h-4" /> Failed Asset Paths
            </p>
            {failedUrls.map((item) => (
              <p key={item} className="text-[11px] font-mono text-[#DCE5E2]">
                {item}
              </p>
            ))}
          </div>
        ) : (
          doneCount === totalCount && (
            <p className="text-xs font-bold text-[#32E6C5] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> All 68 card illustrations loaded cleanly!
            </p>
          )
        )}
      </div>

      {/* Live Miniature Verification Wall (first 18 thumbnails) */}
      <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
        {allAssets.slice(0, 18).map((a) => (
          <div
            key={a.url}
            className="aspect-[3/4] rounded-md overflow-hidden border border-white/10 bg-[#0D1211]"
            title={a.label}
          >
            <img src={a.url} alt={a.label} className="w-full h-full object-cover" loading="lazy" />
          </div>
        ))}
      </div>
    </div>
  );
}
