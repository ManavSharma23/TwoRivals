import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GameId, MatchFormat, PlayerCountry } from '@tworivals/shared';
import {
  Zap,
  Link2,
  Copy,
  Check,
  X,
  Users,
  Bot,
  Sparkles,
  Swords,
  Timer,
  Gamepad2,
  Play,
} from 'lucide-react';
import { GameSvgIcon } from './GameSvgIcon';
import { sound } from '../lib/sound';
import { PlayerProfile } from '../lib/playerProfile';

interface LobbyPageProps {
  guestName: string;
  onlineCount: number;
  activeMatches?: number;
  playerCountry?: PlayerCountry | null;
  profile: PlayerProfile;
  createdRoomCode: string | null;
  onJoinQueue: (preferBot: boolean, gameId?: GameId, format?: MatchFormat) => void;
  onStartBotDraft: () => void;
  onCreateRoom: (format: MatchFormat) => void;
  onJoinRoom: (code: string) => void;
  errorMsg: string | null;
}

interface GameCardConfig {
  id: GameId;
  name: string;
  tag: string;
  description: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  playable: boolean;
}

const GAME_CARDS: GameCardConfig[] = [
  {
    id: 'gods_trump_clash',
    name: 'Clash of Pantheons',
    tag: 'Card Duel',
    description: 'Clash mythic deities, class matchups, and 1× power relics.',
    accentText: 'text-[#E8A838]',
    accentBg: 'bg-[#241C0E]',
    accentBorder: 'border-[#E8A838]/35',
    playable: true,
  },
  {
    id: 'chess',
    name: 'Chess',
    tag: 'Blitz 2+1',
    description: 'Outthink your rival on a fast blitz clock with increment.',
    accentText: 'text-[#32E6C5]',
    accentBg: 'bg-[#102320]',
    accentBorder: 'border-[#246E61]',
    playable: true,
  },
  {
    id: 'wordle_race',
    name: 'Wordle Race',
    tag: 'Speed Word',
    description: 'Race head-to-head to crack the hidden 5-letter word.',
    accentText: 'text-[#32E6C5]',
    accentBg: 'bg-[#102320]',
    accentBorder: 'border-[#246E61]',
    playable: true,
  },
  {
    id: 'mini_battleship',
    name: 'Mini Battleship',
    tag: 'Tactics',
    description: 'Deploy your fleet and hunt rivals with Sonar & Salvo.',
    accentText: 'text-[#38BDF8]',
    accentBg: 'bg-[#0F202B]',
    accentBorder: 'border-[#38BDF8]/35',
    playable: true,
  },
  {
    id: 'connect_4',
    name: 'Connect 4',
    tag: 'Strategy',
    description: 'Drop discs, block threats, and line up four in a row.',
    accentText: 'text-[#F26457]',
    accentBg: 'bg-[#251312]',
    accentBorder: 'border-[#F26457]/35',
    playable: true,
  },
  {
    id: 'dots_and_boxes',
    name: 'Dots & Boxes',
    tag: 'Territory',
    description: 'Chain bonus turns by closing squares across the grid.',
    accentText: 'text-[#38BDF8]',
    accentBg: 'bg-[#0F202B]',
    accentBorder: 'border-[#38BDF8]/35',
    playable: true,
  },
  {
    id: 'greed_dice',
    name: 'Greed Dice',
    tag: 'Push Luck',
    description: 'Roll for streaks and bank before the bust number hits.',
    accentText: 'text-[#C084FC]',
    accentBg: 'bg-[#1F142D]',
    accentBorder: 'border-[#C084FC]/35',
    playable: true,
  },
  {
    id: 'matching_fruit',
    name: 'Matching Fruit',
    tag: 'Memory',
    description: 'Use 1s Peek wisely and sweep matching pairs to win.',
    accentText: 'text-[#F26457]',
    accentBg: 'bg-[#251312]',
    accentBorder: 'border-[#F26457]/35',
    playable: true,
  },
  {
    id: 'rps',
    name: 'Rock Paper Scissors',
    tag: 'Mind Game',
    description: 'Fast 3-2-1 simultaneous throws with instant tiebreaks.',
    accentText: 'text-[#E8A838]',
    accentBg: 'bg-[#241C0E]',
    accentBorder: 'border-[#E8A838]/35',
    playable: true,
  },
  {
    id: 'tic_tac_toe',
    name: 'Tic-Tac-Toe',
    tag: 'Arcade',
    description: 'Classic 3×3 or Fading Marks where draws never stall.',
    accentText: 'text-[#32E6C5]',
    accentBg: 'bg-[#102320]',
    accentBorder: 'border-[#246E61]',
    playable: true,
  },
];

export function LobbyPage({
  guestName,
  onlineCount,
  activeMatches = 0,
  playerCountry = null,
  profile,
  createdRoomCode,
  onJoinQueue,
  onStartBotDraft,
  onCreateRoom,
  onJoinRoom,
  errorMsg,
}: LobbyPageProps) {
  const [format, setFormat] = useState<MatchFormat>('bo3');
  const [joinCode, setJoinCode] = useState(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('room') ?? '';
      return code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    } catch {
      return '';
    }
  });
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [friendModalOpen, setFriendModalOpen] = useState(() => {
    try {
      return Boolean(new URLSearchParams(window.location.search).get('room'));
    } catch {
      return false;
    }
  });

  const showFriendModal = friendModalOpen || Boolean(createdRoomCode);

  const copyCode = () => {
    if (!createdRoomCode) return;
    navigator.clipboard.writeText(createdRoomCode);
    sound.click();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const copyInviteLink = () => {
    if (!createdRoomCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?room=${createdRoomCode}`;
    navigator.clipboard.writeText(url);
    sound.click();
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1110]';

  return (
    <div
      className="min-h-[100dvh] overflow-x-hidden flex flex-col text-[#F3F6F5] bg-[#0D1110] font-inter"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 0%, rgba(50, 230, 197, 0.09), transparent 40%), radial-gradient(circle at 86% 12%, rgba(232, 168, 56, 0.07), transparent 38%), radial-gradient(rgba(243, 246, 245, 0.04) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 24px 24px',
      }}
    >
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 w-full bg-[#0D1110]/85 backdrop-blur-md border-b border-[#222A28]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 min-h-16 py-2 sm:py-0 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-[11px] bg-[#102320] border border-[#246E61] text-[#32E6C5] shadow-[0_0_18px_-4px_rgba(50,230,197,0.45)]">
              <Swords className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-grotesk text-xl sm:text-2xl font-extrabold tracking-tight text-[#F3F6F5]">
              Two<span className="text-[#32E6C5]">Rivals</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 flex-wrap justify-end min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-[#102320]/90 backdrop-blur-md border border-[#246E61] text-[10px] sm:text-xs font-bold text-[#32E6C5] whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#32E6C5] animate-pulse shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                {onlineCount} Online · {activeMatches} Live {activeMatches === 1 ? 'Match' : 'Matches'}
              </span>
            </div>

            {profile.matches > 0 && (
              <div
                title={`Best Streak: ${profile.bestStreak} · ${profile.wins}W ${profile.losses}L`}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-[#241C0E]/90 border border-[#E8A838]/45 text-[10px] sm:text-xs font-bold text-[#E8A838] whitespace-nowrap tabular-nums"
              >
                <span>
                  {profile.currentStreak > 0 ? `🔥 ${profile.currentStreak} Streak · ` : ''}
                  {profile.wins}W / {profile.matches}G
                </span>
              </div>
            )}

            {playerCountry && (
              <div
                title={playerCountry.countryName}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141918] border border-[#252D2B] text-xs font-semibold text-[#DCE5E2] whitespace-nowrap"
              >
                <span>{playerCountry.countryFlag}</span>
                <span className="hidden lg:inline">{playerCountry.countryName}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className={`hidden sm:inline-block text-xs font-semibold text-[#8C9895] hover:text-[#F3F6F5] transition cursor-pointer ${focusRing}`}
            >
              How it works
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('games-grid')}
              className={`px-3.5 py-1.5 rounded-[10px] bg-[#141918] hover:bg-[#1B2220] border border-[#252D2B] hover:border-[#32E6C5]/50 text-xs font-bold tracking-wide text-[#F3F6F5] transition cursor-pointer ${focusRing}`}
            >
              10 GAMES
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10 flex flex-col gap-10">
        {errorMsg && (
          <div
            role="alert"
            className="bg-[#251312] border border-[#F26457]/60 text-[#F26457] px-4 py-2.5 rounded-[14px] text-sm font-semibold text-center"
          >
            {errorMsg}
          </div>
        )}

        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden bg-[#141918] border border-[#252D2B] rounded-[24px] p-6 sm:p-9 flex flex-col items-start gap-6 shadow-2xl"
          style={{
            backgroundImage:
              'radial-gradient(circle at 88% 18%, rgba(50, 230, 197, 0.14), transparent 44%), radial-gradient(circle at 65% 100%, rgba(232, 168, 56, 0.1), transparent 42%)',
          }}
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Zero Login · Instant 1v1 Arcade</span>
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="font-grotesk text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] text-[#F3F6F5]">
              Play a Stranger.{' '}
              <span className="bg-gradient-to-r from-[#32E6C5] via-[#6FF5DC] to-[#E8A838] bg-clip-text text-transparent">
                Draft Your Series.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[#8C9895] leading-relaxed">
              Jump straight into a Bo1, Bo3, or Bo5 ban-and-pick showdown across 10 fast-paced
              duels, challenge a friend with a 6-letter room code, or test your skills against
              AtlasBot.
            </p>
          </div>

          {/* Primary Matchmaking CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                sound.click();
                onJoinQueue(false);
              }}
              className={`max-lg:w-full max-lg:justify-center min-h-[44px] px-6 py-3.5 rounded-[14px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-extrabold text-sm tracking-wide flex items-center gap-2 shadow-[0_8px_24px_-6px_rgba(50,230,197,0.5)] transition-colors cursor-pointer ${focusRing}`}
            >
              <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
              PLAY RANDOM STRANGER
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={onStartBotDraft}
              className={`max-lg:w-full max-lg:justify-center min-h-[44px] px-5 py-3.5 rounded-[14px] bg-[#241C0E] hover:bg-[#2F2412] border border-[#E8A838]/60 text-[#E8A838] font-extrabold text-sm tracking-wide flex items-center gap-2 transition-colors cursor-pointer ${focusRing}`}
            >
              <Bot className="w-4 h-4" aria-hidden="true" />
              DRAFT VS ATLASBOT
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                sound.click();
                setFriendModalOpen(true);
              }}
              className={`px-5 py-3.5 rounded-[14px] bg-[#101413] hover:bg-[#1A211F] border border-[#2A3532] hover:border-[#3A4743] text-[#F3F6F5] font-bold text-sm tracking-wide flex items-center gap-2 transition-colors cursor-pointer ${focusRing}`}
            >
              <Link2 className="w-4 h-4 text-[#32E6C5]" aria-hidden="true" />
              PLAY WITH A FRIEND
            </motion.button>
          </div>

          <p className="text-xs text-[#8C9895] flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E8A838]" aria-hidden="true" />
            Playing as <strong className="text-[#F3F6F5]">{guestName}</strong> · No downloads required.
          </p>
        </motion.section>

        {/* All 10 Games Grid */}
        <section id="games-grid" aria-labelledby="games-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#32E6C5]">
                Direct Queue
              </span>
              <h2 id="games-heading" className="font-grotesk text-2xl sm:text-3xl font-extrabold text-[#F3F6F5]">
                All 10 Arcade Duels
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#8C9895]">
              Pick any game to jump straight into a 1v1 match.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {GAME_CARDS.map((game, idx) => (
              <motion.article
                key={game.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.03 }}
                whileHover={{ y: -4 }}
                className="group bg-[#141918] hover:bg-[#171E1C] border border-[#252D2B] hover:border-[#32E6C5]/45 rounded-[18px] p-4 flex flex-col justify-between gap-4 transition-colors shadow-sm hover:shadow-[0_12px_28px_-12px_rgba(50,230,197,0.28)]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-11 h-11 rounded-[12px] ${game.accentBg} border ${game.accentBorder} ${game.accentText} flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}
                      aria-hidden="true"
                    >
                      <GameSvgIcon gameId={game.id} className="w-6 h-6" />
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#101413] border border-[#222A28] text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                      {game.tag}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-grotesk text-sm font-extrabold text-[#F3F6F5] leading-snug">
                      {game.name}
                    </h3>
                    <p className="text-xs text-[#8C9895] mt-1 leading-relaxed">
                      {game.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!game.playable}
                  onClick={() => {
                    sound.click();
                    onJoinQueue(false, game.id);
                  }}
                  className={`w-full py-2.5 px-3 rounded-[11px] border font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    game.playable
                      ? 'bg-[#101413] group-hover:bg-[#32E6C5] border-[#252D2B] group-hover:border-[#32E6C5] text-[#F3F6F5] group-hover:text-[#0B1210]'
                      : 'bg-[#101413] border-[#222A28] text-[#8C9895] opacity-50 cursor-not-allowed'
                  } ${focusRing}`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  {game.playable ? 'Play Now' : 'Unavailable'}
                </button>
              </motion.article>
            ))}
          </div>
        </section>

        {/* Bottom 3-Step Feature Bar */}
        <section
          id="how-it-works"
          className="bg-[#141918] border border-[#252D2B] rounded-[20px] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#222A28]"
        >
          <div className="p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#102320] border border-[#246E61] text-[#32E6C5] flex items-center justify-center shrink-0">
              <Timer className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-grotesk text-sm font-extrabold text-[#F3F6F5]">1. Instant Match</h3>
              <p className="text-xs text-[#8C9895] mt-0.5 leading-relaxed">
                No accounts or waiting rooms. Pair with a live rival or AtlasBot in seconds.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#241C0E] border border-[#E8A838]/40 text-[#E8A838] flex items-center justify-center shrink-0">
              <Swords className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-grotesk text-sm font-extrabold text-[#F3F6F5]">
                2. Ban &amp; Pick Draft
              </h3>
              <p className="text-xs text-[#8C9895] mt-0.5 leading-relaxed">
                7 games roll into the pool—ban your weak spots and lock your winning series.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#251312] border border-[#F26457]/40 text-[#F26457] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-grotesk text-sm font-extrabold text-[#F3F6F5]">3. 10 Fast Duels</h3>
              <p className="text-xs text-[#8C9895] mt-0.5 leading-relaxed">
                Clash of Pantheons, Blitz Chess, Wordle Race, Mini Battleship &amp; more.
              </p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="text-center text-xs text-[#8C9895] pb-2">
          TwoRivals Arcade © 2026 · Built for fast rivalries.
        </footer>
      </main>

      {/* Play with a Friend Modal */}
      <AnimatePresence>
        {showFriendModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="friend-modal-title"
            onClick={() => setFriendModalOpen(false)}
            className="fixed inset-0 bg-[#0D1110]/80 backdrop-blur-sm flex items-center justify-center p-5 z-50"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-md w-full bg-[#141918] border border-[#2A3532] rounded-[22px] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div
                  id="friend-modal-title"
                  className="flex items-center gap-2 font-grotesk font-extrabold text-lg text-[#F3F6F5]"
                >
                  <Users className="w-5 h-5 text-[#32E6C5]" aria-hidden="true" />
                  Play with a Friend
                </div>
                <button
                  type="button"
                  aria-label="Close friend room modal"
                  onClick={() => setFriendModalOpen(false)}
                  className={`p-1.5 rounded-[10px] bg-[#101413] border border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5] hover:border-[#3A4743] cursor-pointer ${focusRing}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {createdRoomCode ? (
                <div className="bg-[#101413] border border-[#246E61] rounded-[16px] p-4 text-center space-y-2">
                  <p className="text-[11px] text-[#8C9895] uppercase tracking-wider font-bold">
                    Share Room Code
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <span className="text-2xl font-mono font-extrabold tracking-widest text-[#32E6C5]">
                      {createdRoomCode}
                    </span>
                    <button
                      type="button"
                      onClick={copyCode}
                      className={`p-2 rounded-[10px] bg-[#102320] border border-[#246E61] hover:border-[#32E6C5] text-[#32E6C5] cursor-pointer ${focusRing}`}
                      aria-label="Copy room code"
                      title="Copy room code"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-[#8C9895]">Waiting for your friend to join…</p>
                  <button
                    type="button"
                    onClick={copyInviteLink}
                    className={`mt-1 w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#102320] border border-[#246E61] hover:border-[#32E6C5] text-xs font-bold text-[#32E6C5] cursor-pointer ${focusRing}`}
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? '✓ Link Copied!' : '📋 Copy Challenge Link'}</span>
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <select
                    aria-label="Match format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as MatchFormat)}
                    className={`bg-[#101413] border border-[#252D2B] rounded-[12px] px-3 py-2.5 text-sm font-bold text-[#F3F6F5] ${focusRing}`}
                  >
                    <option value="bo1">Bo1</option>
                    <option value="bo3">Bo3</option>
                    <option value="bo5">Bo5</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      sound.click();
                      onCreateRoom(format);
                    }}
                    className={`flex-1 py-2.5 px-4 rounded-[12px] bg-[#32E6C5] hover:bg-[#49ebd0] font-extrabold text-[#0B1210] text-sm transition cursor-pointer ${focusRing}`}
                  >
                    Create Friend Room
                  </button>
                </div>
              )}

              <div className="flex gap-2 pt-3 border-t border-[#222A28]">
                <input
                  type="text"
                  aria-label="Room code"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ENTER CODE"
                  className={`flex-1 bg-[#101413] border border-[#252D2B] focus:border-[#32E6C5] rounded-[12px] px-3 py-2.5 text-sm font-mono font-bold uppercase tracking-widest text-[#F3F6F5] placeholder:text-[#8C9895]/60 ${focusRing}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    onJoinRoom(joinCode);
                  }}
                  disabled={joinCode.trim().length !== 6}
                  className={`px-5 py-2.5 rounded-[12px] bg-[#102320] hover:bg-[#193832] border border-[#246E61] disabled:opacity-40 font-extrabold text-[#32E6C5] text-sm transition cursor-pointer disabled:cursor-default ${focusRing}`}
                >
                  Join
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFriendModalOpen(false);
                  onStartBotDraft();
                }}
                className={`w-full py-2.5 px-4 rounded-[12px] bg-[#241C0E] hover:bg-[#2F2412] border border-[#E8A838]/40 font-bold text-xs text-[#E8A838] flex items-center justify-center gap-2 transition cursor-pointer ${focusRing}`}
              >
                <Bot className="w-4 h-4" aria-hidden="true" />
                Or Start a Draft Series vs AtlasBot
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
