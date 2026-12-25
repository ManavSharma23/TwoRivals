import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Link2, Menu, Search, Sparkles, Trash2, Zap } from 'lucide-react';
import { AvatarFanOut, HoldForShortcutButton, SwipeActionCard } from '../../MotionPrimitives';
import { StudioControlsState } from '../studioConfig';
import { sound } from '../../../lib/sound';
import { useToast } from '../../ToastStack';
import { CountryIntroPreview } from './VetoCrossGamePreviews';
import {
  ConnectionBannersPreview,
  FloatingEmotesPreview,
  RematchDisconnectPreview,
} from './SocialAudioQaPreviews';

interface PreviewProps {
  controls: StudioControlsState;
  onPatchControls: (patch: Partial<StudioControlsState>) => void;
  speed: number;
  reducedMotion: boolean;
  replayEpoch: number;
}

/* =========================================================================
 * #16 APP NAVIGATION CHOREOGRAPHY
 * ========================================================================= */
export function NavChoreographyPreview({ replayEpoch }: PreviewProps) {
  const [navTab, setNavTab] = useState<'lobby' | 'games' | 'match' | 'studio'>('lobby');
  const [miniScroll, setMiniScroll] = useState(false);
  const [growsOpen, setGrowsOpen] = useState(false);
  const [holdMenuOpen, setHoldMenuOpen] = useState(false);

  return (
    <div key={replayEpoch} className="w-full max-w-3xl space-y-4">
      {/* Floating Pill + Grows Into Menu */}
      <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-full bg-[#0A0E0D] border border-white/10 gap-1">
          {(['lobby', 'games', 'match', 'studio'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                sound.click();
                setNavTab(tab);
              }}
              className="relative px-3 py-1.5 rounded-full text-xs font-bold capitalize cursor-pointer text-white"
            >
              {navTab === tab && (
                <motion.span
                  layoutId="studio-float-pill"
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="absolute inset-0 rounded-full bg-[#32E6C5]"
                />
              )}
              <span className={`relative z-10 ${navTab === tab ? 'text-[#081311] font-black' : ''}`}>
                {tab}
              </span>
            </button>
          ))}
        </div>

        {/* Grows Into Menu */}
        <motion.div layout className="inline-flex items-center p-1 rounded-xl bg-[#0A0E0D] border border-white/15 gap-1">
          <button
            type="button"
            onClick={() => {
              sound.click();
              setGrowsOpen((o) => !o);
            }}
            className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#32E6C5] inline-flex items-center gap-1 cursor-pointer"
          >
            <Menu className="w-3.5 h-3.5" /> {growsOpen ? 'Close Menu' : 'Grows Into Menu'}
          </button>
          <AnimatePresence>
            {growsOpen && (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                className="flex items-center gap-1 overflow-hidden"
              >
                <span className="px-2 py-1 rounded bg-[#102320] text-[#32E6C5] text-[10px] font-bold whitespace-nowrap">
                  Blitz Chess
                </span>
                <span className="px-2 py-1 rounded bg-[#102518] text-[#4ADE80] text-[10px] font-bold whitespace-nowrap">
                  Wordle Race
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Shrinks on Scroll + Collapsing Title vs Hold-for-Shortcut */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-white">Shrinks on Scroll + Collapsing Title</span>
            <button
              type="button"
              onClick={() => {
                sound.click();
                setMiniScroll((s) => !s);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#0A0E0D] border border-white/15 text-[10px] font-mono font-bold text-[#32E6C5] cursor-pointer"
            >
              {miniScroll ? 'Expand Top' : 'Simulate Scroll'}
            </button>
          </div>
          <motion.div
            animate={{ height: miniScroll ? 42 : 62 }}
            className="rounded-xl bg-[#0A0E0D] border border-white/10 px-3 flex items-center justify-between overflow-hidden"
          >
            <span className="font-grotesk font-black text-white text-sm">TwoRivals</span>
            <span className="text-[11px] font-mono text-[#32E6C5]">
              {miniScroll ? 'Compact Bar · 10 Live Duels' : 'Full Header'}
            </span>
          </motion.div>
          <div className="rounded-full bg-[#0A0E0D] border border-white/15 px-3 py-1.5 flex items-center gap-2 text-xs text-[#8C9895]">
            <Search className="w-3.5 h-3.5 text-[#32E6C5]" />
            <span>Bottom-anchored jump search...</span>
            <kbd className="ml-auto px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-white">⌘K</kbd>
          </div>
        </div>

        <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 space-y-3">
          <p className="text-xs font-black text-white">Hold-for-Shortcut (400ms Press)</p>
          <HoldForShortcutButton
            onTap={() => setHoldMenuOpen((v) => !v)}
            onHold={() => setHoldMenuOpen(true)}
            className="w-full py-2.5 px-3 rounded-xl bg-[#102320] border border-[#32E6C5]/50 text-xs font-bold text-[#32E6C5] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Hold 0.4s or Tap Shortcut Card
          </HoldForShortcutButton>
          {holdMenuOpen && (
            <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
              <span className="py-1.5 px-2 rounded-lg bg-[#32E6C5] text-[#081311] text-center inline-flex items-center justify-center gap-1">
                <Zap className="w-3 h-3" /> Quick
              </span>
              <span className="py-1.5 px-2 rounded-lg bg-[#241C0E] text-[#E8A838] text-center inline-flex items-center justify-center gap-1">
                <Bot className="w-3 h-3" /> AtlasBot
              </span>
              <span className="py-1.5 px-2 rounded-lg bg-[#0A0E0D] border border-white/15 text-white text-center inline-flex items-center justify-center gap-1">
                <Link2 className="w-3 h-3" /> Friend
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * #17 SWIPE ACTIONS, DELETE COLLAPSE & AVATAR FAN-OUT
 * ========================================================================= */
export function SwipeFanOutPreview({ replayEpoch }: PreviewProps) {
  const { pushToast } = useToast();
  const [rows, setRows] = useState([
    { id: '1', title: 'Blitz Chess (2+1) · Knight Fork', detail: 'Swipe horizontally or tap Trash for Delete Collapse' },
    { id: '2', title: 'Mini Battleship · Sonar Ping', detail: 'Swipe horizontally or tap Trash for Delete Collapse' },
    { id: '3', title: 'Dots & Boxes · 4th-Side Chain', detail: 'Swipe horizontally or tap Trash for Delete Collapse' },
  ]);

  return (
    <div key={replayEpoch} className="w-full max-w-2xl space-y-5">
      <div className="rounded-2xl bg-[#121817] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-black text-white">Hover-Expand Avatar Fan-Out</span>
        <AvatarFanOut
          items={[
            { id: 'chess', label: 'Blitz Chess', badge: '♞', tone: 'mint' },
            { id: 'wordle', label: 'Wordle Race', badge: 'W', tone: 'amber' },
            { id: 'ship', label: 'Battleship', badge: '⚓', tone: 'sky' },
            { id: 'dots', label: 'Dots & Boxes', badge: '□', tone: 'violet' },
          ]}
        />
      </div>

      <SwipeActionCard
        onSwipeAction={(decision) =>
          pushToast({
            tone: decision === 'accept' ? 'mint' : 'danger',
            title: decision === 'accept' ? 'Match Accepted via Swipe!' : 'Game Banned via Swipe!',
          })
        }
      />

      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {rows.map((r) => (
            <motion.div
              key={r.id}
              drag="x"
              dragConstraints={{ left: -120, right: 120 }}
              dragElastic={0.35}
              onDragEnd={(_, info) => {
                if (Math.abs(info.offset.x) > 70) {
                  setRows((prev) => prev.filter((item) => item.id !== r.id));
                }
              }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0, overflow: 'hidden' }}
              className="rounded-xl bg-[#121817] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing"
            >
              <div className="min-w-0">
                <p className="text-xs font-black text-white truncate">{r.title}</p>
                <p className="text-[11px] text-[#8C9895] truncate">{r.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => setRows((prev) => prev.filter((item) => item.id !== r.id))}
                aria-label={`Remove ${r.title}`}
                className="p-1.5 rounded-lg bg-[#251312] border border-[#F26457]/40 text-[#F26457] cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {rows.length === 0 && (
          <button
            type="button"
            onClick={() =>
              setRows([
                { id: '1', title: 'Blitz Chess (2+1) · Knight Fork', detail: 'Swipe horizontally or tap Trash for Delete Collapse' },
                { id: '2', title: 'Mini Battleship · Sonar Ping', detail: 'Swipe horizontally or tap Trash for Delete Collapse' },
              ])
            }
            className="w-full py-2.5 rounded-xl bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5] cursor-pointer"
          >
            Restore Collapse Demo Rows
          </button>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * #18 SOCIAL EMOTES, COUNTRY VS & CONNECTION BANNERS
 * ========================================================================= */
export function SocialCountryBannersPreview(props: PreviewProps) {
  const [sub, setSub] = useState<'emotes' | 'country' | 'rematch' | 'banners'>('emotes');

  return (
    <div className="w-full max-w-2xl space-y-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {(
          [
            { id: 'emotes', label: 'Floating Emotes' },
            { id: 'country', label: 'Country VS Badges' },
            { id: 'rematch', label: 'Rematch / Forfeit' },
            { id: 'banners', label: 'Wake-Up Banners' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              sound.click();
              setSub(t.id);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              sub === t.id
                ? 'bg-[#32E6C5] border-[#32E6C5] text-[#081311]'
                : 'bg-[#121817] border-white/10 text-[#9BA8A4] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {sub === 'emotes' && <FloatingEmotesPreview {...props} />}
      {sub === 'country' && <CountryIntroPreview {...props} />}
      {sub === 'rematch' && <RematchDisconnectPreview {...props} />}
      {sub === 'banners' && <ConnectionBannersPreview {...props} />}
    </div>
  );
}
