import { useEffect, useMemo, useRef, useState } from 'react';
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
  Swords,
  Timer,
  Gamepad2,
  Play,
  Palette,
  Menu,
  Search,
  ArrowUp,
  Layers,
  LayoutGrid,
  Keyboard,
  Info,
  Trash2,
  Hand,
  Sparkles,
} from 'lucide-react';
import { GameSvgIcon } from './GameSvgIcon';
import { GameBackdropArt } from './GameBackdropArt';
import { sound } from '../lib/sound';
import { PlayerProfile } from '../lib/playerProfile';
import { useToast } from './ToastStack';
import {
  AvatarFanOut,
  CheckmateDrawSvg,
  EmptyStateTeach,
  HoldForShortcutButton,
  ImageAccordion,
  LiquidDistortionBox,
  OdometerNumber,
  SpiralGallery,
  TextDecode,
  TiltParallaxCard,
  VenomButton,
} from './MotionPrimitives';
import { GAME_ORDER, GAME_THEMES } from '../lib/gameThemes';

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
  onOpenDesignSystem: () => void;
  onOpenMotionStudio?: () => void;
  onSaveNickname: (name: string) => void;
  onResetProfile?: () => void;
  errorMsg: string | null;
}

type GameCategory = 'all' | 'strategy' | 'word_cards' | 'arcade';

interface GameCardConfig {
  id: GameId;
  name: string;
  tag: string;
  category: Exclude<GameCategory, 'all'>;
  description: string;
  hex: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  playable: boolean;
}

const CATEGORIES: { id: GameCategory; label: string }[] = [
  { id: 'all', label: 'All (10)' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'word_cards', label: 'Cards & Word' },
  { id: 'arcade', label: 'Fast Arcade' },
];

const GAME_CARDS: GameCardConfig[] = GAME_ORDER.map((id) => {
  const t = GAME_THEMES[id];
  return {
    id,
    name: t.name,
    tag: t.modeBadge,
    category: t.category,
    description: t.tagline,
    hex: t.hex,
    accentText: t.accentText,
    accentBg: t.accentBg,
    accentBorder: t.accentBorder,
    playable: true,
  };
});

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
  onOpenDesignSystem,
  onOpenMotionStudio,
  onSaveNickname,
  onResetProfile,
  errorMsg,
}: LobbyPageProps) {
  const { pushToast } = useToast();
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

  // Scroll, Navigation Drawer, Morphing Menu & Game Filtering
  const [scrolled, setScrolled] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickPillOpen, setQuickPillOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<GameCategory>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'accordion' | 'spiral' | 'carousel' | 'swipe'>('grid');
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [swipeDeckIdx, setSwipeDeckIdx] = useState(0);
  const [floatNav, setFloatNav] = useState<'lobby' | 'games' | 'match' | 'studio'>('lobby');
  const [holdCardId, setHoldCardId] = useState<GameId | null>(null);
  const cardHoldTimerRef = useRef<number | null>(null);

  const [nickInput, setNickInput] = useState(profile.nickname || '');
  const [resetConfirm, setResetConfirm] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const touchTabStartRef = useRef<{ x: number; y: number } | null>(null);

  const showFriendModal = friendModalOpen || Boolean(createdRoomCode);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 32);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(100, Math.round((y / maxScroll) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
          setDrawerOpen(false);
        }
        return;
      }
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setDrawerOpen(false);
        setFriendModalOpen(false);
        setQuickPillOpen(false);
        setHoldCardId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_CARDS.filter((g) => {
      const matchesCat = activeCategory === 'all' || g.category === activeCategory;
      const matchesQuery =
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.tag.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [activeCategory, searchQuery]);

  const sanitizedJoin = joinCode.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '');
  const joinErrorHint =
    joinCode.length === 0
      ? null
      : sanitizedJoin.length !== joinCode.length
        ? 'Characters 0, 1, O, and I are excluded — recheck the code.'
        : sanitizedJoin.length < 6
          ? `Enter ${6 - sanitizedJoin.length} more character${6 - sanitizedJoin.length === 1 ? '' : 's'} (6 total) to unlock Join.`
          : null;
  const canJoin = sanitizedJoin.length === 6;

  const nickClean = nickInput.replace(/\s+/g, ' ').trim();
  const nickError =
    nickInput.length > 0 && nickClean.length < 2
      ? 'Use at least 2 visible characters for your nickname.'
      : null;

  const copyCode = () => {
    if (!createdRoomCode) return;
    navigator.clipboard?.writeText(createdRoomCode);
    sound.click();
    setCopied(true);
    pushToast({
      tone: 'mint',
      title: `Copied code ${createdRoomCode}`,
      fixHint: 'Your friend can paste this in Play with a Friend.',
    });
    setTimeout(() => setCopied(false), 1500);
  };

  const copyInviteLink = () => {
    if (!createdRoomCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?room=${createdRoomCode}`;
    navigator.clipboard?.writeText(url);
    sound.click();
    setCopiedLink(true);
    pushToast({
      tone: 'mint',
      title: 'Challenge link copied!',
      fixHint: 'Anyone opening this link auto-joins your room.',
    });
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const scrollToSection = (id: string) => {
    setDrawerOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const cycleCategory = (dir: -1 | 1) => {
    const cur = CATEGORIES.findIndex((c) => c.id === activeCategory);
    const next = Math.max(0, Math.min(CATEGORIES.length - 1, cur + dir));
    if (next !== cur) {
      setActiveCategory(CATEGORIES[next].id);
      setCarouselIdx(0);
      setSwipeDeckIdx(0);
    }
  };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32E6C5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D1110]';

  const currentSwipeGame = filteredGames[swipeDeckIdx % Math.max(1, filteredGames.length)];

  return (
    <div
      className="min-h-[100dvh] overflow-x-hidden flex flex-col text-[#F3F6F5] bg-[#0D1110] font-inter"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 0%, rgba(50, 230, 197, 0.09), transparent 40%), radial-gradient(circle at 86% 12%, rgba(232, 168, 56, 0.07), transparent 38%), radial-gradient(rgba(243, 246, 245, 0.04) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 24px 24px',
      }}
    >
      {/* Top Navbar — Shrinks on Scroll + Collapsing Title + Grows into Quick Menu */}
      <header
        className={`sticky top-0 z-30 w-full bg-[#0D1110]/88 backdrop-blur-md border-b border-[#222A28] transition-all duration-200 ${
          scrolled ? 'sm:h-12 py-1.5 sm:py-0' : 'min-h-16 py-2 sm:py-0 sm:h-16'
        }`}
      >
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <motion.span
              animate={{ scale: scrolled ? 0.86 : 1, rotate: scrolled ? -4 : 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="inline-flex items-center justify-center w-9 h-9 rounded-[11px] bg-[#102320] border border-[#246E61] text-[#32E6C5] shadow-[0_0_18px_-4px_rgba(50,230,197,0.45)]"
            >
              <Swords className="w-4 h-4" aria-hidden="true" />
            </motion.span>
            <div className="flex items-center gap-2">
              <span className="font-grotesk text-xl sm:text-2xl font-extrabold tracking-tight text-[#F3F6F5]">
                Two<span className="text-[#32E6C5]">Rivals</span>
              </span>
              {scrolled && (
                <motion.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="hidden md:inline-block px-2 py-0.5 rounded-full bg-[#141918] border border-[#252D2B] text-[10px] font-bold uppercase tracking-wider text-[#8C9895]"
                >
                  10 Live Duels
                </motion.span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-[#102320]/90 backdrop-blur-md border border-[#246E61] text-[10px] sm:text-xs font-bold text-[#32E6C5] whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#32E6C5] animate-pulse shrink-0" aria-hidden="true" />
              <span className="tabular-nums inline-flex items-center gap-1">
                <OdometerNumber value={onlineCount} /> Online · <OdometerNumber value={activeMatches} />{' '}
                {activeMatches === 1 ? 'Match' : 'Matches'}
              </span>
            </div>

            {profile.matches > 0 && (
              <div
                title={`Best Streak: ${profile.bestStreak} · ${profile.wins}W ${profile.losses}L`}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#241C0E]/90 border border-[#E8A838]/45 text-[10px] sm:text-xs font-bold text-[#E8A838] whitespace-nowrap tabular-nums"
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

            {/* Grows Into Menu Morphing Quick Pill */}
            <motion.div
              layout
              className="hidden md:inline-flex items-center p-1 rounded-[12px] bg-[#101413] border border-[#222A28] gap-1"
            >
              <button
                type="button"
                onClick={() => setQuickPillOpen((q) => !q)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#32E6C5] hover:bg-[#32E6C5]/10 cursor-pointer"
              >
                {quickPillOpen ? 'Quick ×' : '+ Quick'}
              </button>
              <AnimatePresence>
                {quickPillOpen && (
                  <motion.div
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    className="flex items-center gap-1 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuickPillOpen(false);
                        onJoinQueue(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#32E6C5] text-[#0B1210] text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Random Match
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickPillOpen(false);
                        setFriendModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#241C0E] text-[#E8A838] text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      Friend Room
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            <button
              type="button"
              onClick={() => {
                sound.click();
                onOpenDesignSystem();
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#141918] hover:bg-[#1B2220] border border-[#252D2B] hover:border-[#32E6C5]/50 text-xs font-bold text-[#DCE5E2] transition cursor-pointer ${focusRing}`}
              title="Open UI Lab & Component Showcase"
            >
              <Palette className="w-3.5 h-3.5 text-[#32E6C5]" />
              <span>UI Lab</span>
            </button>

            <motion.button
              type="button"
              layout
              onClick={() => {
                sound.click();
                setDrawerOpen((o) => !o);
              }}
              aria-expanded={drawerOpen}
              aria-label="Toggle arena navigation drawer"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border text-xs font-bold tracking-wide transition cursor-pointer ${
                drawerOpen
                  ? 'bg-[#32E6C5] border-[#32E6C5] text-[#0B1210]'
                  : 'bg-[#141918] hover:bg-[#1B2220] border-[#252D2B] hover:border-[#32E6C5]/50 text-[#F3F6F5]'
              } ${focusRing}`}
            >
              {drawerOpen ? <X className="w-3.5 h-3.5" /> : <Menu className="w-3.5 h-3.5" />}
              <span>{drawerOpen ? 'Close' : 'Menu'}</span>
            </motion.button>
          </div>
        </div>
      </header>

      {/* PUSH-OVER NAVIGATION & PROFILE DRAWER */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs"
          >
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              drag="x"
              dragConstraints={{ left: -260, right: 0 }}
              onDragEnd={(_, info) => {
                if (info.offset.x < -70) setDrawerOpen(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-[min(86vw,320px)] h-full bg-[#101413] text-[#F3F6F5] border-r border-[#252D2B] p-5 flex flex-col justify-between gap-6 overflow-y-auto shadow-2xl"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-grotesk font-extrabold text-base">
                    <Swords className="w-4 h-4 text-[#32E6C5]" />
                    <span>Arena Navigation</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="p-1.5 rounded-lg bg-[#141918] border border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => scrollToSection('games-grid')}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#141918] hover:bg-[#19211F] border border-[#252D2B] text-xs font-bold flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Gamepad2 className="w-4 h-4 text-[#32E6C5]" /> All 10 Arcade Duels
                    </span>
                    <span className="text-[10px] font-mono text-[#8C9895]">#games</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('how-it-works')}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#141918] hover:bg-[#19211F] border border-[#252D2B] text-xs font-bold flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Timer className="w-4 h-4 text-[#E8A838]" /> How It Works
                    </span>
                    <span className="text-[10px] font-mono text-[#8C9895]">3 Steps</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenDesignSystem();
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#102320] hover:bg-[#15302B] border border-[#246E61] text-xs font-extrabold text-[#32E6C5] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Palette className="w-4 h-4" /> UI Lab &amp; Tokens
                    </span>
                    <span className="text-[10px] font-mono">#design →</span>
                  </button>
                  {onOpenMotionStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenMotionStudio();
                      }}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#241C0E] hover:bg-[#312613] border border-[#E8A838]/45 text-xs font-extrabold text-[#E8A838] flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4" /> Motion &amp; UX Studio
                      </span>
                      <span className="text-[10px] font-mono">#lab →</span>
                    </button>
                  )}
                </nav>

                {/* Player Nickname Form (Label Above Input + Fixable Error) */}
                <div className="rounded-[16px] bg-[#141918] border border-[#252D2B] p-4 space-y-2.5">
                  <label htmlFor="drawer-nick-input" className="block text-xs font-bold text-[#F3F6F5]">
                    Display Nickname
                  </label>
                  <input
                    id="drawer-nick-input"
                    type="text"
                    maxLength={20}
                    value={nickInput}
                    onChange={(e) => setNickInput(e.target.value)}
                    placeholder="e.g. Strategist"
                    className="w-full rounded-xl bg-[#101413] border border-[#252D2B] focus:border-[#32E6C5] px-3 py-2 text-xs text-[#F3F6F5] outline-none"
                  />
                  {nickError && <p className="text-[11px] text-[#F26457]">{nickError}</p>}
                  <button
                    type="button"
                    disabled={Boolean(nickError) || nickClean.length === 0}
                    onClick={() => {
                      onSaveNickname(nickClean);
                      pushToast({
                        tone: 'mint',
                        title: `Nickname set to ${nickClean}`,
                        fixHint: 'Applied to your live matchmaking badge.',
                      });
                    }}
                    className="w-full py-2 rounded-xl bg-[#32E6C5] hover:bg-[#49ebd0] disabled:opacity-45 text-[#0B1210] text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed"
                  >
                    Save Nickname
                  </button>
                  {(!nickClean || nickError) && (
                    <p className="text-[10px] text-[#8C9895]">
                      Enter 2–20 characters to update your live name.
                    </p>
                  )}
                </div>

                {/* Keyboard & Gesture Shortcuts */}
                <div className="rounded-[16px] bg-[#141918] border border-[#252D2B] p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#DCE5E2]">
                    <Keyboard className="w-3.5 h-3.5 text-[#E8A838]" /> Shortcuts &amp; Gestures
                  </div>
                  <div className="space-y-1 text-[11px] text-[#8C9895]">
                    <div>`/` · Focus bottom game search</div>
                    <div>Hold Bot CTA · Instant Quick Match vs Bot</div>
                    <div>Swipe Tabs · Switch game categories</div>
                    <div>Quick Swipe · Swipe cards right to Play!</div>
                  </div>
                </div>
              </div>

              {/* Separated Destructive Action */}
              {onResetProfile && profile.matches > 0 && (
                <div className="pt-4 border-t border-[#222A28]">
                  {resetConfirm ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setResetConfirm(false)}
                        className="flex-1 py-2 rounded-xl bg-[#141918] border border-[#252D2B] text-xs font-bold text-[#DCE5E2] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetConfirm(false);
                          onResetProfile();
                          pushToast({ tone: 'amber', title: 'Local stats cleared' });
                        }}
                        className="flex-1 py-2 rounded-xl bg-[#F26457] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Confirm Reset
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setResetConfirm(true)}
                      className="w-full py-2 rounded-xl bg-[#251312] border border-[#F26457]/45 text-[#F26457] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Reset Local W/L Stats
                    </button>
                  )}
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content (Shifts smoothly right when Drawer opens — Push-Over effect) */}
      <motion.main
        animate={{ x: drawerOpen ? 120 : 0, scale: drawerOpen ? 0.985 : 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10 flex flex-col gap-10 pb-28"
      >
        {errorMsg && (
          <div
            role="alert"
            className="bg-[#251312] border border-[#F26457]/60 text-[#F26457] px-4 py-3 rounded-[14px] text-xs sm:text-sm font-semibold text-center"
          >
            {errorMsg}
          </div>
        )}

        {/* Hero Section (Pure Game Matchmaking — Venom CTA + TextDecode + Checkmate Badge + Hold Shortcut + Avatar Fan-Out) */}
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
            <CheckmateDrawSvg className="w-4 h-4" color="#32E6C5" />
            <span>Zero Login · Instant 1v1 Arcade</span>
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="font-grotesk text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] text-[#F3F6F5]">
              Play a Stranger.{' '}
              <span className="bg-gradient-to-r from-[#32E6C5] via-[#6FF5DC] to-[#E8A838] bg-clip-text text-transparent">
                <TextDecode text="Draft Your Series." hoverScramble />
              </span>
            </h1>

            <p className="text-sm sm:text-base text-[#8C9895] leading-relaxed">
              Jump straight into a Bo1, Bo3, or Bo5 ban-and-pick showdown across 10 fast-paced
              duels, challenge a friend with a 6-letter room code, or test your skills against
              AtlasBot.
            </p>
          </div>

          {/* Primary Matchmaking CTAs (Main CTA Anchored First, Consistent Position) */}
          <div className="flex flex-wrap items-center gap-3 pt-1 w-full sm:w-auto">
            <VenomButton
              onClick={() => {
                sound.click();
                onJoinQueue(false);
              }}
              className={`max-lg:w-full max-lg:justify-center min-h-[44px] px-6 py-3.5 rounded-[14px] bg-[#32E6C5] hover:bg-[#49ebd0] text-[#0B1210] font-extrabold text-sm tracking-wide flex items-center gap-2 shadow-[0_8px_24px_-6px_rgba(50,230,197,0.5)] transition-colors cursor-pointer ${focusRing}`}
            >
              <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
              PLAY RANDOM STRANGER
            </VenomButton>

            <HoldForShortcutButton
              onTap={onStartBotDraft}
              onHold={() => {
                sound.click();
                pushToast({
                  tone: 'amber',
                  title: 'Hold Shortcut: Quick Match vs AtlasBot',
                });
                onJoinQueue(true);
              }}
              title="Tap for Draft vs AtlasBot, or Hold 0.55s for instant Bot match"
              className={`max-lg:w-full max-lg:justify-center min-h-[44px] px-5 py-3.5 rounded-[14px] bg-[#241C0E] hover:bg-[#2F2412] border border-[#E8A838]/60 text-[#E8A838] font-extrabold text-sm tracking-wide flex items-center gap-2 transition-colors cursor-pointer ${focusRing}`}
            >
              <Bot className="w-4 h-4" aria-hidden="true" />
              <span>DRAFT VS ATLASBOT</span>
              <span className="text-[10px] font-mono opacity-75">(Hold)</span>
            </HoldForShortcutButton>

            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                sound.click();
                setFriendModalOpen(true);
              }}
              className={`max-lg:w-full max-lg:justify-center min-h-[44px] px-5 py-3.5 rounded-[14px] bg-[#101413] hover:bg-[#1A211F] border border-[#2A3532] hover:border-[#3A4743] text-[#F3F6F5] font-bold text-sm tracking-wide flex items-center gap-2 transition-colors cursor-pointer ${focusRing}`}
            >
              <Link2 className="w-4 h-4 text-[#32E6C5]" aria-hidden="true" />
              PLAY WITH A FRIEND
            </motion.button>
          </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 w-full">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#8C9895]">
                <AvatarFanOut
                  items={GAME_ORDER.slice(0, 4).map((gid) => ({
                    id: gid,
                    label: GAME_THEMES[gid].name,
                    badge: GAME_THEMES[gid].name[0],
                    tone: gid === 'chess' ? 'mint' : gid === 'connect_4' ? 'sky' : gid === 'dots_and_boxes' ? 'violet' : 'amber',
                  }))}
                />
                <span>
                  Playing as <strong className="text-[#F3F6F5]">{guestName}</strong> · Hold any game card 0.4s for shortcuts.
                </span>
              </div>

              {/* Floating Pill Navigation */}
              <nav aria-label="Floating arena quick switcher" className="inline-flex p-1 rounded-full bg-[#101413] border border-[#252D2B] gap-1">
                {(
                  [
                    { id: 'lobby', label: 'Lobby', onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
                    { id: 'games', label: '10 Games', onClick: () => scrollToSection('games-grid') },
                    { id: 'match', label: 'Quick Match', onClick: () => onJoinQueue(false) },
                    ...(onOpenMotionStudio ? [{ id: 'studio' as const, label: 'Studio', onClick: onOpenMotionStudio }] : []),
                  ] as const
                ).map((item) => {
                  const active = floatNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        sound.click();
                        setFloatNav(item.id);
                        item.onClick();
                      }}
                      className="relative px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer text-[#DCE5E2]"
                    >
                      {active && (
                        <motion.span
                          layoutId="lobby-float-nav"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute inset-0 rounded-full bg-[#32E6C5]"
                        />
                      )}
                      <span className={`relative z-10 ${active ? 'text-[#0B1210] font-black' : ''}`}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
        </motion.section>

        {/* All 10 Games Grid / 3D Carousel / Quick Swipe Deck + Swipeable Category Tabs */}
        <section
          id="games-grid"
          aria-labelledby="games-heading"
          className="space-y-4"
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              touchTabStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
          }}
          onTouchEnd={(e) => {
            if (!touchTabStartRef.current) return;
            const dx = e.changedTouches[0].clientX - touchTabStartRef.current.x;
            const dy = Math.abs(e.changedTouches[0].clientY - touchTabStartRef.current.y);
            if (Math.abs(dx) > 75 && dy < 45) {
              cycleCategory(dx < 0 ? 1 : -1);
            }
            touchTabStartRef.current = null;
          }}
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#32E6C5]">
                Direct Queue
              </span>
              <h2 id="games-heading" className="font-grotesk text-2xl sm:text-3xl font-extrabold text-[#F3F6F5]">
                All 10 Arcade Duels
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Swipeable Category Tabs */}
              <div className="inline-flex p-1 rounded-xl bg-[#101413] border border-[#222A28] gap-1">
                {CATEGORIES.map((cat) => {
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        sound.click();
                        setActiveCategory(cat.id);
                        setCarouselIdx(0);
                        setSwipeDeckIdx(0);
                      }}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        active ? 'text-[#0B1210]' : 'text-[#8C9895] hover:text-[#F3F6F5]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="lobby-cat-pill"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute inset-0 rounded-lg bg-[#32E6C5]"
                        />
                      )}
                      <span className="relative z-10">{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Grid vs Image Accordion vs Spiral vs 3D Carousel vs Quick Swipe Deck */}
              <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#101413] border border-[#222A28] gap-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid view (3D Parallax & Drag-Lift)"
                  aria-label="Grid view"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'grid' ? 'bg-[#32E6C5] text-[#0B1210]' : 'text-[#8C9895]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('accordion')}
                  title="Image Accordion showcase"
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    viewMode === 'accordion' ? 'bg-[#32E6C5] text-[#0B1210]' : 'text-[#8C9895]'
                  }`}
                >
                  Accordion
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('spiral')}
                  title="Spiral Gallery showcase"
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    viewMode === 'spiral' ? 'bg-[#32E6C5] text-[#0B1210]' : 'text-[#8C9895]'
                  }`}
                >
                  Spiral
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('carousel')}
                  title="3D Depth Carousel view"
                  aria-label="3D Depth Carousel view"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'carousel' ? 'bg-[#32E6C5] text-[#0B1210]' : 'text-[#8C9895]'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('swipe')}
                  title="Quick Swipe Deck (Swipe Right to Play, Left to Skip)"
                  aria-label="Swipe deck view"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'swipe' ? 'bg-[#32E6C5] text-[#0B1210]' : 'text-[#8C9895]'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {filteredGames.length === 0 ? (
            <EmptyStateTeach
              icon={<Search className="w-5 h-5" />}
              title={`No duels match "${searchQuery}"`}
              hint="Try searching for a title or mechanic like Chess, Card, Word, or Dice, or reset your filters."
              actionLabel="Clear Search & Show All 10"
              onAction={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
            />
          ) : viewMode === 'accordion' ? (
            <ImageAccordion
              onSelectGame={(gid) => {
                sound.click();
                onJoinQueue(false, gid);
              }}
            />
          ) : viewMode === 'spiral' ? (
            <SpiralGallery
              onSelectGame={(gid) => {
                sound.click();
                onJoinQueue(false, gid);
              }}
            />
          ) : viewMode === 'swipe' && currentSwipeGame ? (
            <div className="rounded-[24px] bg-[#101413] border border-[#252D2B] p-6 text-center space-y-4">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#F26457] font-bold">← SWIPE LEFT TO SKIP</span>
                <span className="text-[#8C9895]">
                  Game {(swipeDeckIdx % filteredGames.length) + 1} / {filteredGames.length}
                </span>
                <span className="text-[#32E6C5] font-bold">SWIPE RIGHT TO PLAY →</span>
              </div>

              <div className="flex justify-center py-2">
                <motion.div
                  key={currentSwipeGame.id}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.55}
                  whileDrag={{ scale: 1.04, rotate: 2 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 85) {
                      sound.click();
                      onJoinQueue(false, currentSwipeGame.id);
                    } else if (info.offset.x < -85) {
                      sound.click();
                      setSwipeDeckIdx((i) => i + 1);
                    }
                  }}
                  className="w-72 rounded-[22px] bg-[#141918] border-2 border-[#32E6C5]/55 p-6 space-y-4 cursor-grab active:cursor-grabbing shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-12 h-12 rounded-[14px] ${currentSwipeGame.accentBg} border ${currentSwipeGame.accentBorder} ${currentSwipeGame.accentText} flex items-center justify-center`}
                    >
                      <GameSvgIcon gameId={currentSwipeGame.id} className="w-6 h-6" />
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#102320] border border-[#246E61] text-[10px] font-bold text-[#32E6C5] uppercase">
                      {currentSwipeGame.tag}
                    </span>
                  </div>
                  <div className="text-left">
                    <h3 className="font-grotesk text-xl md:text-2xl font-black tracking-tight text-white">
                      {currentSwipeGame.name}
                    </h3>
                    <p className="text-xs text-[#8C9895] mt-1 leading-relaxed">
                      {currentSwipeGame.description}
                    </p>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSwipeDeckIdx((i) => i + 1)}
                      className="flex-1 py-2 rounded-xl bg-[#101413] border border-[#252D2B] text-xs font-bold text-[#DCE5E2] cursor-pointer"
                    >
                      Skip →
                    </button>
                    <button
                      type="button"
                      onClick={() => onJoinQueue(false, currentSwipeGame.id)}
                      className="flex-1 py-2 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer"
                    >
                      Play Now
                    </button>
                  </div>
                </motion.div>
              </div>
            </div>
          ) : viewMode === 'carousel' ? (
            <div className="rounded-[24px] bg-[#101413] border border-[#252D2B] p-6 space-y-4">
              <div className="flex items-center justify-between text-xs text-[#8C9895]">
                <span>3D Depth Carousel · Click a side card or use arrows</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCarouselIdx((i) => (i - 1 + filteredGames.length) % filteredGames.length)
                    }
                    className="px-3 py-1 rounded-lg bg-[#141918] border border-[#252D2B] text-[#F3F6F5] font-bold cursor-pointer"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setCarouselIdx((i) => (i + 1) % filteredGames.length)}
                    className="px-3 py-1 rounded-lg bg-[#141918] border border-[#252D2B] text-[#F3F6F5] font-bold cursor-pointer"
                  >
                    Next →
                  </button>
                </div>
              </div>

              <div className="relative h-64 flex items-center justify-center overflow-hidden">
                {[-1, 0, 1].map((offset) => {
                  const idx = (carouselIdx + offset + filteredGames.length) % filteredGames.length;
                  const game = filteredGames[idx];
                  const isCenter = offset === 0;
                  return (
                    <motion.div
                      key={`${game.id}-${offset}`}
                      animate={{
                        x: offset * 210,
                        scale: isCenter ? 1.02 : 0.82,
                        opacity: isCenter ? 1 : 0.55,
                        rotateY: offset * -14,
                        zIndex: isCenter ? 10 : 2,
                      }}
                      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                      onClick={() => {
                        if (!isCenter) {
                          setCarouselIdx(idx);
                        } else {
                          sound.click();
                          onJoinQueue(false, game.id);
                        }
                      }}
                      className="relative overflow-hidden absolute w-64 rounded-[20px] bg-[#141918] border border-[#32E6C5]/45 p-5 space-y-3 cursor-pointer shadow-2xl"
                    >
                      <GameBackdropArt gameId={game.id} className="absolute inset-0 opacity-45" />
                      <div className="relative z-10 flex items-center justify-between">
                        <span
                          className={`w-11 h-11 rounded-[12px] ${game.accentBg} border ${game.accentBorder} ${game.accentText} flex items-center justify-center`}
                        >
                          <GameSvgIcon gameId={game.id} className="w-6 h-6" />
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#101413] border border-[#222A28] text-[10px] font-bold uppercase text-[#8C9895]">
                          {game.tag}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-grotesk text-xl font-black tracking-tight text-white">
                          {game.name}
                        </h3>
                        <p className="text-xs text-[#8C9895] mt-1">{game.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.click();
                          onJoinQueue(false, game.id);
                        }}
                        className="relative z-10 w-full py-2 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer"
                      >
                        Play {game.name}
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
              {filteredGames.map((game, idx) => (
                <TiltParallaxCard key={game.id} draggable className="h-full">
                  <motion.article
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: idx * 0.025 }}
                    onPointerDown={() => {
                      if (cardHoldTimerRef.current) window.clearTimeout(cardHoldTimerRef.current);
                      cardHoldTimerRef.current = window.setTimeout(() => {
                        sound.click();
                        setHoldCardId(game.id);
                      }, 400);
                    }}
                    onPointerUp={() => {
                      if (cardHoldTimerRef.current) window.clearTimeout(cardHoldTimerRef.current);
                    }}
                    onPointerCancel={() => {
                      if (cardHoldTimerRef.current) window.clearTimeout(cardHoldTimerRef.current);
                    }}
                    className="relative overflow-hidden h-full group bg-[#141918] hover:bg-[#171E1C] border border-[#252D2B] hover:border-[#32E6C5]/45 rounded-[18px] p-4 flex flex-col justify-between gap-4 transition-colors shadow-sm hover:shadow-[0_12px_28px_-12px_rgba(50,230,197,0.28)]"
                  >
                    <GameBackdropArt
                      gameId={game.id}
                      className="absolute inset-x-0 top-0 h-28 opacity-40 group-hover:opacity-65 transition-opacity"
                    />
                    <AnimatePresence>
                      {holdCardId === game.id && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.94 }}
                          className="absolute inset-0 z-20 rounded-[18px] bg-[#0B1110]/95 backdrop-blur-md border-2 border-[#32E6C5] p-3.5 flex flex-col justify-between"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-black text-white truncate">{game.name}</span>
                            <button
                              type="button"
                              onClick={() => setHoldCardId(null)}
                              aria-label="Close card shortcuts"
                              className="p-1 rounded bg-white/10 text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setHoldCardId(null);
                                onJoinQueue(false, game.id);
                              }}
                              className="w-full py-2 rounded-lg bg-[#32E6C5] text-[#0B1210] text-xs font-black cursor-pointer"
                            >
                              ⚡ Quick Match
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHoldCardId(null);
                                onJoinQueue(true, game.id);
                              }}
                              className="w-full py-2 rounded-lg bg-[#241C0E] border border-[#E8A838]/50 text-[#E8A838] text-xs font-bold cursor-pointer"
                            >
                              🤖 Play AtlasBot
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHoldCardId(null);
                                setFriendModalOpen(true);
                              }}
                              className="w-full py-2 rounded-lg bg-[#141918] border border-white/15 text-white text-xs font-bold cursor-pointer"
                            >
                              🔗 Private Room
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="relative z-10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <LiquidDistortionBox intensity={7}>
                          <span
                            className={`w-11 h-11 rounded-[12px] ${game.accentBg} border ${game.accentBorder} ${game.accentText} flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}
                            aria-hidden="true"
                          >
                            <GameSvgIcon gameId={game.id} animated className="w-6 h-6" />
                          </span>
                        </LiquidDistortionBox>
                        <span className="px-2 py-0.5 rounded-full bg-[#101413] border border-[#222A28] text-[10px] font-bold uppercase tracking-wider text-[#8C9895]">
                          {game.tag}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-grotesk text-xl md:text-2xl font-black tracking-tight text-white leading-tight">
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
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        sound.click();
                        onJoinQueue(false, game.id);
                      }}
                      className={`relative z-10 w-full py-2.5 px-3 rounded-[11px] border font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        game.playable
                          ? 'bg-[#101413] group-hover:bg-[#32E6C5] border-[#252D2B] group-hover:border-[#32E6C5] text-[#F3F6F5] group-hover:text-[#0B1210]'
                          : 'bg-[#101413] border-[#222A28] text-[#8C9895] opacity-50 cursor-not-allowed'
                      } ${focusRing}`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      {game.playable ? 'Play Now' : 'Unavailable'}
                    </button>
                  </motion.article>
                </TiltParallaxCard>
              ))}
            </div>
          )}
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
        <footer className="flex flex-wrap items-center justify-center gap-3 text-center text-xs text-[#8C9895] pb-2">
          <span>TwoRivals Arcade © 2026 · Built for fast rivalries.</span>
          <button
            type="button"
            onClick={() => {
              sound.click();
              onOpenDesignSystem();
            }}
            className="text-[#32E6C5] hover:underline font-bold cursor-pointer"
          >
            UI Lab &amp; Tokens →
          </button>
          {onOpenMotionStudio && (
            <button
              type="button"
              onClick={() => {
                sound.click();
                onOpenMotionStudio();
              }}
              title="Open Motion Studio (Shift+Alt+S)"
              className="text-[#8C9895] hover:text-[#32E6C5] hover:underline font-medium cursor-pointer transition-colors"
            >
              Motion Studio
            </button>
          )}
        </footer>
      </motion.main>

      {/* FLOATING BOTTOM SEARCH + HOLD SHORTCUT + SCROLL PROGRESS PILL */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,520px)]">
        <div className="rounded-full bg-[#141918]/92 backdrop-blur-md border border-[#2A3532] px-3.5 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.65)] flex items-center gap-2">
          <Search className="w-4 h-4 text-[#32E6C5] shrink-0" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Search games"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search 10 duels (⌘K or /)"
            className="flex-1 bg-transparent text-xs text-[#F3F6F5] placeholder:text-[#8C9895] outline-none min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[11px] font-bold text-[#8C9895] hover:text-[#F3F6F5] cursor-pointer"
            >
              Clear
            </button>
          )}
          <HoldForShortcutButton
            onTap={() => onJoinQueue(false)}
            onHold={() => {
              pushToast({ tone: 'amber', title: 'Shortcut Hold: Instant Bot Duel!' });
              onJoinQueue(true);
            }}
            title="Tap for Random Match · Hold 0.55s for AtlasBot"
            className="px-2.5 py-1 rounded-full bg-[#32E6C5] text-[#0B1210] text-[10px] font-extrabold cursor-pointer shrink-0"
          >
            <Zap className="w-3 h-3 fill-current" /> Match
          </HoldForShortcutButton>
          <span
            title="Scroll progress"
            className="px-2 py-0.5 rounded-full bg-[#102320] border border-[#246E61] text-[10px] font-mono font-bold text-[#32E6C5] tabular-nums shrink-0"
          >
            {scrollPct}%
          </span>
          {scrolled && (
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Scroll to top"
              title="Back to top"
              className="p-1.5 rounded-full bg-[#101413] border border-[#252D2B] text-[#32E6C5] hover:border-[#32E6C5] cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Play with a Friend Modal (Labels Above Input + Explain Disabled + Swipe Back) */}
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
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.2}
              onDragEnd={(_, info) => {
                if (info.offset.x > 90) setFriendModalOpen(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-md w-full bg-[#141918] text-[#F3F6F5] border border-[#2A3532] rounded-[22px] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div
                  id="friend-modal-title"
                  className="flex items-center gap-2 font-grotesk font-extrabold text-lg"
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
                <div className="space-y-1.5">
                  <label htmlFor="friend-format-select" className="block text-xs font-bold text-[#DCE5E2]">
                    Series Format
                  </label>
                  <div className="flex gap-2">
                    <select
                      id="friend-format-select"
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
                </div>
              )}

              <div className="space-y-1.5 pt-3 border-t border-[#222A28]">
                <label htmlFor="friend-room-code-input" className="block text-xs font-bold text-[#DCE5E2]">
                  6-Character Invite Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="friend-room-code-input"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ENTER CODE"
                    className={`flex-1 bg-[#101413] border focus:border-[#32E6C5] rounded-[12px] px-3 py-2.5 text-sm font-mono font-bold uppercase tracking-widest text-[#F3F6F5] placeholder:text-[#8C9895]/60 ${
                      joinErrorHint ? 'border-[#E8A838]' : 'border-[#252D2B]'
                    } ${focusRing}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      sound.click();
                      onJoinRoom(sanitizedJoin);
                    }}
                    disabled={!canJoin}
                    title={!canJoin ? 'Enter a 6-character code first' : 'Join room'}
                    className={`px-5 py-2.5 rounded-[12px] bg-[#102320] hover:bg-[#193832] border border-[#246E61] disabled:opacity-40 font-extrabold text-[#32E6C5] text-sm transition cursor-pointer disabled:cursor-not-allowed ${focusRing}`}
                  >
                    Join
                  </button>
                </div>
                {joinErrorHint ? (
                  <p className="text-[11px] text-[#E8A838] flex items-center gap-1">
                    <Info className="w-3 h-3 shrink-0" /> {joinErrorHint}
                  </p>
                ) : !canJoin ? (
                  <p className="text-[11px] text-[#8C9895]">
                    Paste or type all 6 characters to enable Join.
                  </p>
                ) : (
                  <p className="text-[11px] text-[#32E6C5]">✓ Ready to join {sanitizedJoin}.</p>
                )}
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
