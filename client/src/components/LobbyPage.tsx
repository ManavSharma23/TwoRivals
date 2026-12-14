import { useState } from 'react';
import { GameId, MatchFormat } from '@tworivals/shared';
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

interface LobbyPageProps {
  guestName: string;
  onlineCount: number;
  createdRoomCode: string | null;
  onJoinQueue: (preferBot: boolean, gameId?: GameId, format?: MatchFormat) => void;
  onCreateRoom: (format: MatchFormat) => void;
  onJoinRoom: (code: string) => void;
  errorMsg: string | null;
}

interface GameCardConfig {
  id: GameId;
  emoji: string;
  name: string;
  description: string;
  accentBg: string;
  playable: boolean;
}

const GAME_CARDS: GameCardConfig[] = [
  {
    id: 'chess',
    emoji: '♟️',
    name: 'Chess',
    description: 'Take turns and try to checkmate the other player.',
    accentBg: 'bg-[#E8EEF7]',
    playable: true,
  },
  {
    id: 'connect_4',
    emoji: '🔴',
    name: 'Connect 4',
    description: 'Drop discs and connect four in a row.',
    accentBg: 'bg-[#FDE8E8]',
    playable: true,
  },
  {
    id: 'dots_and_boxes',
    emoji: '🔵',
    name: 'Dots & Boxes',
    description: 'Draw lines, complete boxes, and score points.',
    accentBg: 'bg-[#E6F0FD]',
    playable: true,
  },
  {
    id: 'gods_trump_clash',
    emoji: '⚡',
    name: 'Gods Trump Clash',
    description: 'Play powerful god cards and compare their stats.',
    accentBg: 'bg-[#FEF3C7]',
    playable: true,
  },
  {
    id: 'greed_dice',
    emoji: '🎲',
    name: 'Greed Dice',
    description: 'Roll for points and decide when to bank them.',
    accentBg: 'bg-[#F3E8FF]',
    playable: true,
  },
  {
    id: 'matching_fruit',
    emoji: '🍓',
    name: 'Matching Fruit',
    description: 'Find matching fruit pairs.',
    accentBg: 'bg-[#FCE7F3]',
    playable: true,
  },
  {
    id: 'mini_battleship',
    emoji: '🚢',
    name: 'Mini Battleship',
    description: 'Find and sink the other player’s hidden fleet.',
    accentBg: 'bg-[#E0F2FE]',
    playable: true,
  },
  {
    id: 'rps',
    emoji: '✊',
    name: 'Rock Paper Scissors',
    description: 'Pick rock, paper, or scissors and beat the other player’s throw.',
    accentBg: 'bg-[#FFEDD5]',
    playable: true,
  },
  {
    id: 'tic_tac_toe',
    emoji: '⭕',
    name: 'Tic-Tac-Toe',
    description: 'Get three marks in a row.',
    accentBg: 'bg-[#F5E6E8]',
    playable: true,
  },
  {
    id: 'wordle_race',
    emoji: '🟩',
    name: 'Wordle Race',
    description: 'Race to guess the hidden word.',
    accentBg: 'bg-[#DCFCE7]',
    playable: true,
  },
];

export function LobbyPage({
  guestName,
  onlineCount,
  createdRoomCode,
  onJoinQueue,
  onCreateRoom,
  onJoinRoom,
  errorMsg,
}: LobbyPageProps) {
  const [format, setFormat] = useState<MatchFormat>('bo3');
  const [botDraftFormat, setBotDraftFormat] = useState<MatchFormat>('bo3');
  const [botDraftOpen, setBotDraftOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [friendModalOpen, setFriendModalOpen] = useState(false);

  const showFriendModal = friendModalOpen || Boolean(createdRoomCode);

  const copyCode = () => {
    if (!createdRoomCode) return;
    navigator.clipboard.writeText(createdRoomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E2B36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F2]';

  return (
    <div
      className="min-h-screen flex flex-col text-[#141414] bg-[#FAF8F2]"
      style={{
        backgroundImage: 'radial-gradient(rgba(20, 20, 20, 0.06) 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
    >
      {/* Muted Maroon Top Stripe */}
      <div className="w-full h-2.5 bg-[#6E2B36] border-b-2 border-[#141414]" />

      {/* Top Navbar */}
      <header className="w-full bg-[#FAF8F2]/95 border-b-[3px] border-[#141414]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className="text-2xl sm:text-3xl font-black tracking-tight text-[#F6BE38]"
              style={{
                WebkitTextStroke: '1.5px #141414',
                textShadow: '2px 2px 0px #141414',
              }}
            >
              TwoRivals
            </span>
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#FDF3D7] border-2 border-[#141414] shadow-[2px_2px_0px_#141414]">
              <Swords className="w-4 h-4 text-[#141414]" aria-hidden="true" />
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E1F7E7] border border-[#86EFAC] text-xs font-bold text-[#15803D]">
              <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" aria-hidden="true" />
              <span>{onlineCount} online</span>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className={`hidden sm:inline-block text-sm font-semibold text-[#141414] underline underline-offset-4 decoration-2 hover:text-[#6E2B36] transition ${focusRing}`}
            >
              How it works
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('games-grid')}
              className={`px-3.5 py-1.5 rounded-lg bg-white border-2 border-[#141414] shadow-[3px_3px_0px_#141414] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0px_#141414] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none text-xs font-black tracking-wider uppercase transition ${focusRing}`}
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
            className="bg-[#FEE2E2] border-2 border-[#141414] shadow-[4px_4px_0px_#141414] text-[#991B1B] px-4 py-2.5 rounded-xl text-sm font-bold text-center"
          >
            {errorMsg}
          </div>
        )}

        {/* Hero Section — No playable board on home page */}
        <section className="bg-white border-2 border-[#141414] rounded-2xl p-6 sm:p-8 shadow-[6px_6px_0px_#141414] flex flex-col items-start gap-5">
          <div className="inline-flex items-center relative">
            <span className="px-4 py-1.5 rounded-full bg-[#FDF6E2] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] text-xs sm:text-sm font-extrabold text-[#141414]">
              No Sign-Up · No ID Required
            </span>
            <Sparkles
              className="w-5 h-5 text-[#F59E0B] -ml-2 -mt-5 fill-[#FBBF24]"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.06] text-[#141414]">
              Play a Stranger.{' '}
              <span className="relative inline-block">
                Pick Your Game.
                <svg
                  viewBox="0 0 220 14"
                  className="absolute left-0 -bottom-2 w-full h-3 text-[#6E2B36]"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 10C60 3 155 2 217 8"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#374151] font-medium">
              1v1 instant multiplayer arcade. Jump into random matchmaking with a ban-and-pick
              draft, or choose any game below to queue directly for a match.
            </p>
          </div>

          {/* Primary Matchmaking CTAs */}
          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <button
              type="button"
              onClick={() => onJoinQueue(false)}
              className={`px-6 py-3.5 rounded-xl bg-[#F6BE38] hover:bg-[#F4B41A] border-2 border-[#141414] shadow-[4px_4px_0px_#141414] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_#141414] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none font-black text-sm tracking-wide uppercase text-[#141414] flex items-center gap-2 transition ${focusRing}`}
            >
              <Zap className="w-4 h-4 fill-[#141414]" aria-hidden="true" />
              PLAY RANDOM STRANGER
            </button>

            <button
              type="button"
              onClick={() => setFriendModalOpen(true)}
              className={`px-6 py-3.5 rounded-xl bg-white hover:bg-[#FAF8F2] border-2 border-[#141414] shadow-[4px_4px_0px_#141414] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_#141414] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none font-black text-sm tracking-wide uppercase text-[#141414] flex items-center gap-2 transition ${focusRing}`}
            >
              <Link2 className="w-4 h-4" aria-hidden="true" />
              PLAY WITH A FRIEND
            </button>

            <button
              type="button"
              onClick={() => setBotDraftOpen((v) => !v)}
              className={`px-5 py-3.5 rounded-xl border-2 border-[#141414] shadow-[4px_4px_0px_#141414] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0px_#141414] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none font-black text-sm tracking-wide uppercase text-[#141414] flex items-center gap-2 transition ${
                botDraftOpen ? 'bg-[#FDE68A]' : 'bg-[#FDF6E2] hover:bg-[#FCEFC7]'
              } ${focusRing}`}
            >
              <Bot className="w-4 h-4 text-[#6E2B36]" aria-hidden="true" />
              DRAFT BATTLE VS ATLASBOT
            </button>
          </div>

          {botDraftOpen && (
            <div className="w-full rounded-2xl bg-[#FAF8F2] border-2 border-[#141414] shadow-[4px_4px_0px_#141414] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="text-xs font-black uppercase tracking-wider text-[#6E2B36]">
                  Bot Draft Series · Pick Format (10 → 7 Pool → Veto)
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'bo1', label: 'Bo1', desc: 'First to 1 win' },
                      { id: 'bo3', label: 'Bo3', desc: 'First to 2 wins' },
                      { id: 'bo5', label: 'Bo5', desc: 'First to 3 wins' },
                    ] as { id: MatchFormat; label: string; desc: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBotDraftFormat(f.id)}
                      className={`px-3.5 py-2 rounded-xl border-2 border-[#141414] text-left transition cursor-pointer ${
                        botDraftFormat === f.id
                          ? 'bg-[#F6BE38] text-[#141414] shadow-[2px_2px_0px_#141414]'
                          : 'bg-white text-[#141414] hover:bg-[#FDF6E2]'
                      }`}
                    >
                      <div className="font-black text-xs uppercase">{f.label}</div>
                      <div className="text-[11px] font-medium text-[#374151]">{f.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onJoinQueue(true, undefined, botDraftFormat)}
                className={`px-6 py-3 rounded-xl bg-[#F6BE38] hover:bg-[#F4B41A] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] font-black text-xs uppercase tracking-wider text-[#141414] shrink-0 flex items-center justify-center gap-2 transition cursor-pointer ${focusRing}`}
              >
                <Play className="w-3.5 h-3.5 fill-[#141414]" aria-hidden="true" />
                Start Draft ({botDraftFormat.toUpperCase()})
              </button>
            </div>
          )}

          <p className="text-xs sm:text-sm text-[#4B5563] font-medium flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" aria-hidden="true" />
            No downloads. Plays in your browser in 3 seconds.
          </p>
        </section>

        {/* All 10 Games Grid */}
        <section id="games-grid" aria-labelledby="games-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="inline-block text-xs font-black uppercase tracking-wider text-[#6E2B36]">
                Choose a Game
              </span>
              <h2 id="games-heading" className="text-2xl sm:text-3xl font-black text-[#141414]">
                All 10 Arcade Games
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#4B5563] font-medium">
              Select a game to queue for a 1v1 match on its dedicated board.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {GAME_CARDS.map((game) => (
              <article
                key={game.id}
                className="bg-white border-2 border-[#141414] rounded-2xl p-4 shadow-[4px_4px_0px_#141414] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-11 h-11 rounded-xl ${game.accentBg} border-2 border-[#141414] flex items-center justify-center text-2xl shrink-0`}
                      aria-hidden="true"
                    >
                      {game.emoji}
                    </span>
                    {!game.playable && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#141414] text-[10px] font-black uppercase text-[#4B5563]">
                        Coming Soon
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-black text-[#141414] leading-snug">
                      {game.name}
                    </h3>
                    <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">
                      {game.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!game.playable}
                  onClick={() => onJoinQueue(false, game.id)}
                  className={`w-full py-2.5 px-3 rounded-xl border-2 border-[#141414] font-black text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 transition ${
                    game.playable
                      ? 'bg-[#FDF6E2] hover:bg-[#F6BE38] text-[#141414] shadow-[2px_2px_0px_#141414] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                      : 'bg-[#F3F4F6] text-[#6B7280] opacity-60 cursor-not-allowed'
                  } ${focusRing}`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  {game.playable ? `Play ${game.name}` : 'Unavailable'}
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Bottom 3-Step Feature Bar */}
        <section
          id="how-it-works"
          className="bg-white border-2 border-[#141414] rounded-2xl shadow-[5px_5px_0px_#141414] grid grid-cols-1 md:grid-cols-3 divide-y-2 md:divide-y-0 md:divide-x-2 divide-[#141414]"
        >
          <div className="p-4 sm:p-5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#FDF6E2] border-2 border-[#141414] flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5 text-[#141414]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#141414]">1. Instant Match</h3>
              <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
                No lobby waiting. Pair with an active opponent instantly.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#FDF6E2] border-2 border-[#141414] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5 text-[#141414]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#141414]">
                2. Ban &amp; Pick or Direct Queue
              </h3>
              <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
                Draft in random matchmaking or jump straight into your chosen game.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#FDF6E2] border-2 border-[#141414] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5 text-[#141414]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#141414]">3. 10 Fast Games</h3>
              <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
                Chess, Connect 4, Gods Trump Clash, Wordle Race &amp; more.
              </p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="text-center text-xs text-[#6B7280] font-medium pb-1">
          TwoRivals Arcade © 2026 · Built for quick rivalries.{' '}
          <span className="text-[#9CA3AF]">({guestName})</span>
        </footer>
      </main>

      {/* Play with a Friend Modal */}
      {showFriendModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="friend-modal-title"
          className="fixed inset-0 bg-[#141414]/60 backdrop-blur-sm flex items-center justify-center p-5 z-50"
        >
          <div className="max-w-md w-full bg-[#FAF8F2] border-[3px] border-[#141414] rounded-2xl p-6 space-y-5 shadow-[7px_7px_0px_#141414]">
            <div className="flex items-center justify-between">
              <div id="friend-modal-title" className="flex items-center gap-2 font-black text-lg text-[#141414]">
                <Users className="w-5 h-5" aria-hidden="true" />
                Play with a Friend
              </div>
              <button
                type="button"
                aria-label="Close friend room modal"
                onClick={() => setFriendModalOpen(false)}
                className={`p-1.5 rounded-lg bg-white border-2 border-[#141414] hover:bg-[#FEE2E2] ${focusRing}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdRoomCode ? (
              <div className="bg-white border-2 border-[#141414] rounded-xl p-4 text-center space-y-2 shadow-[3px_3px_0px_#141414]">
                <p className="text-xs text-[#4B5563] uppercase tracking-wider font-bold">
                  Share Room Code
                </p>
                <div className="flex items-center justify-center gap-3">
                  <span className="text-2xl font-mono font-black tracking-widest text-[#141414]">
                    {createdRoomCode}
                  </span>
                  <button
                    type="button"
                    onClick={copyCode}
                    className={`p-2 rounded-lg bg-[#FDF6E2] border-2 border-[#141414] hover:bg-[#F6BE38] ${focusRing}`}
                    aria-label="Copy room code"
                    title="Copy room code"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-[#4B5563]">Waiting for friend to join...</p>
              </div>
            ) : (
              <div className="flex gap-2">
                <select
                  aria-label="Match format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as MatchFormat)}
                  className={`bg-white border-2 border-[#141414] rounded-xl px-3 py-2.5 text-sm font-bold text-[#141414] ${focusRing}`}
                >
                  <option value="bo1">Bo1</option>
                  <option value="bo3">Bo3</option>
                  <option value="bo5">Bo5</option>
                </select>
                <button
                  type="button"
                  onClick={() => onCreateRoom(format)}
                  className={`flex-1 py-2.5 px-4 rounded-xl bg-[#F6BE38] hover:bg-[#F4B41A] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] font-black text-[#141414] text-sm transition ${focusRing}`}
                >
                  Create Friend Room
                </button>
              </div>
            )}

            <div className="flex gap-2 pt-3 border-t-2 border-[#141414]/15">
              <input
                type="text"
                aria-label="Room code"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ENTER CODE"
                className={`flex-1 bg-white border-2 border-[#141414] rounded-xl px-3 py-2.5 text-sm font-mono font-bold uppercase tracking-widest text-[#141414] ${focusRing}`}
              />
              <button
                type="button"
                onClick={() => onJoinRoom(joinCode)}
                disabled={joinCode.trim().length !== 6}
                className={`px-5 py-2.5 rounded-xl bg-white hover:bg-[#FDF6E2] border-2 border-[#141414] shadow-[3px_3px_0px_#141414] disabled:opacity-40 font-black text-[#141414] text-sm transition ${focusRing}`}
              >
                Join
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setFriendModalOpen(false);
                onJoinQueue(true);
              }}
              className={`w-full py-2.5 px-4 rounded-xl bg-[#FDF6E2] hover:bg-[#FDE68A] border-2 border-[#141414] font-bold text-xs text-[#141414] flex items-center justify-center gap-2 transition ${focusRing}`}
            >
              <Bot className="w-4 h-4" aria-hidden="true" />
              Or Practice vs Smart Bot
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
