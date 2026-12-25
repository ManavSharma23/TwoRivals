import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ALL_GAME_IDS, GAME_METADATA, GOD_CARDS } from '@tworivals/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Flame,
  Gamepad2,
  HelpCircle,
  Info,
  Loader2,
  Menu,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  Trophy,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { GameSvgIcon } from './GameSvgIcon';
import { GodArt } from './games/CardArt';
import { useToast } from './ToastStack';
import {
  AsciiArenaBanner,
  AvatarFanOut,
  BeforeAfterCompare,
  CheckmateDrawSvg,
  EmptyStateTeach,
  ExplodedDeityCard,
  HoldForShortcutButton,
  ImageAccordion,
  InteractiveDitherCanvas,
  LiquidDistortionBox,
  OdometerNumber,
  ParticlePortrait,
  SkeletonCard,
  SpiralGallery,
  SwipeActionCard,
  TextDecode,
  TiltParallaxCard,
  VenomButton,
} from './MotionPrimitives';
import { sound } from '../lib/sound';
import { soundEngine } from '../lib/soundEngine';

/* =========================================================================
 * WCAG CONTRAST HELPER
 * ========================================================================= */
function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (v: number) =>
    v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getContrastInfo(fgHex: string, bgHex: string): { ratio: string; grade: string } {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const ratioNum = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const ratio = `${ratioNum.toFixed(1)}:1`;
  const grade = ratioNum >= 7 ? 'AAA' : ratioNum >= 4.5 ? 'AA' : ratioNum >= 3 ? 'AA Large' : 'Fail';
  return { ratio, grade };
}

const COLOR_PAIRS = [
  { token: '--you', name: 'Challenger Mint / Obsidian', fg: '#32E6C5', bg: '#0D1110', lightFg: '#0F6E5C', lightBg: '#F4F7F6' },
  { token: '--you-cta', name: 'Primary CTA Text / Mint', fg: '#0B1210', bg: '#32E6C5', lightFg: '#FFFFFF', lightBg: '#0F9D83' },
  { token: '--bot', name: 'Rival Amber / Surface', fg: '#E8A838', bg: '#141918', lightFg: '#9A5B06', lightBg: '#FFFFFF' },
  { token: '--text', name: 'Primary Copy / Surface', fg: '#F3F6F5', bg: '#141918', lightFg: '#0D1110', lightBg: '#FFFFFF' },
  { token: '--text-muted', name: 'Secondary Copy / Canvas', fg: '#8C9895', bg: '#0D1110', lightFg: '#4B5B57', lightBg: '#F4F7F6' },
  { token: '--danger', name: 'Forfeit / Critical Alert', fg: '#F26457', bg: '#211212', lightFg: '#B91C1C', lightBg: '#FEF2F2' },
];

const SECTIONS = [
  { id: 'ds-overview', label: 'Overview & Theme Split' },
  { id: 'ds-roles', label: 'Role Theme Previews' },
  { id: 'ds-colors', label: 'Colors & Contrast' },
  { id: 'ds-scales', label: 'Type, Spacing & Radius' },
  { id: 'ds-buttons', label: 'Buttons & Venom CTA' },
  { id: 'ds-forms', label: 'Forms & Validation' },
  { id: 'ds-components', label: 'Badges, Tabs, Tables & Modals' },
  { id: 'ds-feedback', label: 'Toasts, Skeleton & Empty' },
  { id: 'ds-nav-sandbox', label: 'UI/UX & Navigation Sandbox' },
  { id: 'ds-motion', label: 'Motion & 20-Animation Lab' },
  { id: 'ds-icons-dos', label: 'Icon Set & Do / Don’t' },
];

const CODE_SNIPPETS: Record<string, string> = {
  roles: `<RoleThemeCard
  role="Challenger (You)"
  accent="#32E6C5"
  badge="YOUR TURN"
  surface="bg-[#102320] border-[#32E6C5]/60"
/>`,
  colors: `:root {
  --bg: #0D1110;      /* Obsidian Arena */
  --surface: #141918; /* Elevated Panel */
  --you: #32E6C5;     /* Challenger Mint */
  --bot: #E8A838;     /* Rival Amber */
  --danger: #F26457;  /* Forfeit Crimson */
}`,
  button: `<VenomButton
  onClick={handleMatch}
  className="px-5 py-3 rounded-[14px] bg-[#32E6C5] text-[#0B1210] font-extrabold"
>
  <Zap className="w-4 h-4" /> PLAY RANDOM STRANGER
</VenomButton>`,
  input: `<label htmlFor="room-code" className="block text-xs font-bold mb-1.5">
  6-Character Invite Code
</label>
<input id="room-code" value={code} onChange={...} />
{error && <p className="text-xs text-[#F26457] mt-1">{error}</p>}`,
  components: `<div className="inline-flex p-1 rounded-xl bg-[#101413]">
  {tabs.map((tab, i) => (
    <button key={tab} onClick={() => setTab(i)}>
      {active === i && <motion.span layoutId="pill" />}
      {tab}
    </button>
  ))}
</div>`,
  feedback: `pushToast({
  tone: 'mint',
  title: 'Copied hex token #32E6C5',
  fixHint: 'Swipe notification sideways or click × to collapse.',
});`,
  motion: `<TiltParallaxCard draggable intensity={12}>
  <ExplodedDeityCard />
</TiltParallaxCard>`,
};

const ICON_ITEMS = [
  { name: 'Swords', Comp: Swords },
  { name: 'Zap', Comp: Zap },
  { name: 'Bot', Comp: Bot },
  { name: 'Users', Comp: Users },
  { name: 'Shield', Comp: Shield },
  { name: 'Trophy', Comp: Trophy },
  { name: 'Flame', Comp: Flame },
  { name: 'Clock', Comp: Clock },
  { name: 'WifiOff', Comp: WifiOff },
  { name: 'Palette', Comp: Palette },
  { name: 'Sparkles', Comp: Sparkles },
  { name: 'Gamepad2', Comp: Gamepad2 },
];

function CodeSnippetBox({
  snippetKey,
  openKey,
  onToggle,
  onCopy,
}: {
  snippetKey: string;
  openKey: string | null;
  onToggle: (k: string) => void;
  onCopy: (label: string, code: string) => void;
}) {
  const isOpen = openKey === snippetKey;
  const code = CODE_SNIPPETS[snippetKey];
  if (!code) return null;

  return (
    <div className="pt-1">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onToggle(snippetKey)}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#32E6C5] hover:underline cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>{isOpen ? 'Hide TSX' : 'View Code Snippet'}</span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="relative mt-2 rounded-xl bg-[#0B100F] border border-[#222A28] p-3 font-mono text-xs text-[#DCE5E2] overflow-x-auto">
              <button
                type="button"
                onClick={() => onCopy(`${snippetKey} TSX`, code)}
                className="absolute top-2 right-2 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-[#F3F6F5] cursor-pointer"
              >
                Copy
              </button>
              <pre>{code}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function DesignSystemPage({ onBack }: { onBack: () => void }) {
  const { pushToast } = useToast();
  const reducedMotion = useReducedMotion();

  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [wipeActive, setWipeActive] = useState(false);
  const [activeSection, setActiveSection] = useState(SECTIONS[0].id);
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openCodeKey, setOpenCodeKey] = useState<string | null>('button');

  // Role theme preset mode: TwoRivals Arena Matchup Seats OR Pantheon Classes
  const [rolePreset, setRolePreset] = useState<'arena' | 'pantheon'>('arena');
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(0);

  // Interactive component playground state
  const [loadingBtn, setLoadingBtn] = useState(false);
  const [destructiveConfirm, setDestructiveConfirm] = useState(false);
  const [roomInput, setRoomInput] = useState('A4K9');
  const [nickInput, setNickInput] = useState('Player_7X');
  const [dropdownVal, setDropdownVal] = useState<'bo1' | 'bo3' | 'bo5'>('bo3');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [swipeRows, setSwipeRows] = useState([
    { id: 'r1', title: 'Clash of Pantheons · R14 Clinch', detail: 'Swipe left/right or click trash to test Delete Collapse' },
    { id: 'r2', title: 'Blitz Chess 2+1 · Alpha-Beta 0x88', detail: 'Swipe to dismiss item with smooth height collapse' },
    { id: 'r3', title: 'Wordle Race · 4/6 Guesses', detail: 'Interactive Toast + Swipe row telemetry' },
  ]);

  // UI/UX & Nav Sandbox states
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [menuMorphOpen, setMenuMorphOpen] = useState(false);
  const [sandboxDrawerOpen, setSandboxDrawerOpen] = useState(false);
  const [miniScrollTop, setMiniScrollTop] = useState(0);
  const [navStack, setNavStack] = useState<{ label: string; scroll: number }[]>([
    { label: 'Lobby', scroll: 420 },
    { label: 'Clash #R4', scroll: 180 },
    { label: 'Relic Inspector', scroll: 64 },
  ]);

  // 20-Animation Lab interactive states
  const [odometerScore, setOdometerScore] = useState(14);
  const [decodeInput, setDecodeInput] = useState('CLASH OF PANTHEONS');
  const [decodeTick, setDecodeTick] = useState(0);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [motionReplayKey, setMotionReplayKey] = useState(0);
  const [liquidStrength, setLiquidStrength] = useState<6 | 14 | 24>(14);
  const [particleShape, setParticleShape] = useState<'swords' | 'crown' | 'shield'>('swords');
  const [particleBurst, setParticleBurst] = useState(0);
  const [asciiMode, setAsciiMode] = useState<'clash' | 'chess' | 'matrix'>('clash');
  const [altarDropped, setAltarDropped] = useState<string>('Zeus (Drag any card below)');

  // Swipe-back gesture tracking
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
      for (let i = SECTIONS.length - 1; i >= 0; i--) {
        const el = document.getElementById(SECTIONS[i].id);
        if (el && el.getBoundingClientRect().top <= 140) {
          setActiveSection(SECTIONS[i].id);
          break;
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const toggleThemeWithSwipe = () => {
    sound.click();
    if (!reducedMotion) {
      setWipeActive(true);
      window.setTimeout(() => setWipeActive(false), 550);
    }
    setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'));
  };

  const copyValue = (label: string, val: string) => {
    navigator.clipboard?.writeText(val);
    sound.click();
    pushToast({
      tone: 'mint',
      title: `Copied ${label}`,
      fixHint: val.length > 48 ? `${val.slice(0, 48)}…` : val,
      durationMs: 2600,
    });
  };

  const jumpTo = (id: string) => {
    setDrawerOpen(false);
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleCode = (k: string) => setOpenCodeKey((cur) => (cur === k ? null : k));

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter((s) => s.label.toLowerCase().includes(q));
  }, [searchQuery]);

  const isLight = themeMode === 'light';
  const pageBg = isLight ? 'bg-[#F4F7F6] text-[#0D1110]' : 'bg-[#0D1110] text-[#F3F6F5]';
  const cardCls = isLight
    ? 'bg-white border-[#CBD5E1] text-[#0D1110] shadow-sm'
    : 'bg-[#141918] border-[#252D2B] text-[#F3F6F5]';
  const recessedCls = isLight
    ? 'bg-[#EEF2F1] border-[#CBD5E1] text-[#0D1110]'
    : 'bg-[#101413] border-[#222A28] text-[#F3F6F5]';
  const mutedText = isLight ? 'text-[#4B5B57]' : 'text-[#8C9895]';

  const cleanRoomCode = roomInput.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '');
  const roomError =
    roomInput.length === 0
      ? 'Enter a 6-character code (A–Z, 2–9) shared by your friend.'
      : cleanRoomCode.length !== roomInput.length
        ? 'Removed invalid characters (0, 1, O, I are excluded). Use A–Z and 2–9.'
        : cleanRoomCode.length < 6
          ? `Add ${6 - cleanRoomCode.length} more character${6 - cleanRoomCode.length === 1 ? '' : 's'} to enable Join.`
          : null;

  const TAB_PANELS = [
    {
      title: 'Matchmaking Queue',
      body: 'Pairs two online players within 15s or backfills with AtlasBot cleanly without stale state.',
      badge: '15s Window',
    },
    {
      title: '3s Disconnect Guard',
      body: 'Emits live 3s countdown to the remaining player, halts timers, and awards forfeit victory.',
      badge: '0ms on Leave',
    },
    {
      title: 'Hidden View Projection',
      body: 'Server getPlayerView strips hidden cards, ships, and Wordle targets before socket emit.',
      badge: 'Authoritative',
    },
  ];

  const ROLE_SETS = {
    arena: [
      {
        role: 'Challenger (You)',
        sub: 'Player A Primary Seat · Lock & Attack cues',
        accent: '#32E6C5',
        badge: 'YOUR TURN',
        cardStyle: isLight
          ? 'bg-[#E6FAF5] border-[#0F9D83]/60 text-[#0D1110]'
          : 'bg-[#102320] border-[#32E6C5]/60 text-[#F3F6F5]',
        btnStyle: 'bg-[#32E6C5] text-[#0B1210]',
        Icon: Swords,
      },
      {
        role: 'Rival (Opponent)',
        sub: 'Player B / AtlasBot · Threat & Hidden picks',
        accent: '#E8A838',
        badge: 'READY',
        cardStyle: isLight
          ? 'bg-[#FEF7E6] border-[#D97706]/50 text-[#0D1110]'
          : 'bg-[#241C0E] border-[#E8A838]/60 text-[#F3F6F5]',
        btnStyle: 'bg-[#E8A838] text-[#141008]',
        Icon: Bot,
      },
      {
        role: 'Referee / Alert',
        sub: 'Ban Phase · < 5s Low Clock · Forfeit Win',
        accent: '#F26457',
        badge: 'BAN / URGENT',
        cardStyle: isLight
          ? 'bg-[#FEE2E2] border-[#DC2626]/50 text-[#0D1110]'
          : 'bg-[#251312] border-[#F26457]/60 text-[#F3F6F5]',
        btnStyle: 'bg-[#F26457] text-white',
        Icon: AlertTriangle,
      },
    ],
    pantheon: [
      {
        role: 'Cosmic Vanguard',
        sub: 'Beats Mystic (+8) · Weak to Elemental',
        accent: '#8B7AE8',
        badge: 'COSMIC +8',
        cardStyle: isLight
          ? 'bg-[#EDE9FE] border-[#7C3AED]/50 text-[#0D1110]'
          : 'bg-[#17132B] border-[#8B7AE8]/60 text-[#F3F6F5]',
        btnStyle: 'bg-[#8B7AE8] text-white',
        Icon: Sparkles,
      },
      {
        role: 'Mystic Oracle',
        sub: 'Beats Villain (+8) · Weak to Cosmic',
        accent: '#32E6C5',
        badge: 'MYSTIC +8',
        cardStyle: isLight
          ? 'bg-[#E6FAF5] border-[#0F9D83]/60 text-[#0D1110]'
          : 'bg-[#102320] border-[#32E6C5]/60 text-[#F3F6F5]',
        btnStyle: 'bg-[#32E6C5] text-[#0B1210]',
        Icon: Shield,
      },
      {
        role: 'Warrior Titan',
        sub: 'Beats Beast (+8) · Weak to Villain',
        accent: '#F26457',
        badge: 'WARRIOR +8',
        cardStyle: isLight
          ? 'bg-[#FEE2E2] border-[#DC2626]/50 text-[#0D1110]'
          : 'bg-[#251312] border-[#F26457]/60 text-[#F3F6F5]',
        btnStyle: 'bg-[#F26457] text-white',
        Icon: Flame,
      },
    ],
  }[rolePreset];

  const carouselDeities = GOD_CARDS.slice(0, 6);

  return (
    <div
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      }}
      onTouchEnd={(e) => {
        if (!touchStartRef.current) return;
        const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
        const dy = Math.abs(e.changedTouches[0].clientY - touchStartRef.current.y);
        if (touchStartRef.current.x < 48 && dx > 95 && dy < 60) {
          onBack();
        }
        touchStartRef.current = null;
      }}
      className={`relative min-h-[100dvh] transition-colors duration-300 font-inter overflow-x-hidden ${pageBg}`}
    >
      {/* DARK-MODE SWIPE FULL-SCREEN WIPE */}
      <AnimatePresence>
        {wipeActive && (
          <motion.div
            key="theme-wipe"
            initial={{ clipPath: 'circle(0% at 92% 4%)' }}
            animate={{ clipPath: 'circle(155% at 92% 4%)' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            className={`pointer-events-none fixed inset-0 z-[9000] ${
              isLight ? 'bg-white/40' : 'bg-[#32E6C5]/20'
            }`}
          />
        )}
      </AnimatePresence>

      {/* STICKY SHRINKING HEADER WITH COLLAPSING TITLE */}
      <header
        className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-all duration-200 ${
          isLight ? 'bg-white/88 border-[#CBD5E1]' : 'bg-[#0D1110]/88 border-[#222A28]'
        } ${scrolled ? 'h-12' : 'h-16'}`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              aria-label="Toggle design sections drawer"
              className={`lg:hidden p-1.5 rounded-lg border cursor-pointer ${recessedCls}`}
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onBack}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold cursor-pointer transition-colors ${recessedCls}`}
              title="Back to Arena Lobby (or swipe right from left edge)"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#32E6C5]" />
              <span>Lobby</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <Palette className="w-4 h-4 text-[#32E6C5] shrink-0" />
              <motion.span
                animate={{ scale: scrolled ? 0.94 : 1 }}
                className="font-grotesk font-extrabold text-sm sm:text-base truncate"
              >
                {scrolled ? 'TwoRivals UI Tokens' : 'TwoRivals Design System & Motion Lab'}
              </motion.span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleThemeWithSwipe}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer transition-colors ${recessedCls}`}
            >
              {isLight ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#0F6E5C]" />
                  <span>Dark Wipe</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#E8A838]" />
                  <span>Light Wipe</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN LAYOUT WITH PUSH-OVER DRAWER / SIDEBAR */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex gap-6 relative">
        {/* Desktop Sidebar Jump Nav */}
        <aside className="hidden lg:block w-60 shrink-0">
          <div className={`sticky top-20 rounded-[20px] border p-4 space-y-2 ${cardCls}`}>
            <div className={`text-[11px] font-bold uppercase tracking-widest px-2 ${mutedText}`}>
              Jump to Section
            </div>
            <nav className="space-y-1">
              {SECTIONS.map((s) => {
                const active = activeSection === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => jumpTo(s.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-between ${
                      active
                        ? 'bg-[#32E6C5]/15 text-[#32E6C5] border border-[#32E6C5]/40'
                        : `hover:bg-[#32E6C5]/10 ${mutedText}`
                    }`}
                  >
                    <span className="truncate">{s.label}</span>
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-[#32E6C5]" />}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Mobile Push-Over Navigation Drawer */}
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs"
            >
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                className={`w-72 h-full border-r p-5 space-y-4 overflow-y-auto ${cardCls}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-grotesk font-extrabold text-base">Sections</span>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {SECTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => jumpTo(s.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        activeSection === s.id
                          ? 'bg-[#32E6C5]/15 text-[#32E6C5]'
                          : mutedText
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </nav>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content Column */}
        <motion.main
          animate={{ x: drawerOpen ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="flex-1 min-w-0 space-y-10 pb-24"
        >
          {/* 1. OVERVIEW + SIDE-BY-SIDE LIGHT/DARK & BEFORE/AFTER HERO */}
          <section id="ds-overview" className={`rounded-[24px] border p-6 sm:p-8 space-y-6 ${cardCls}`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold text-[#32E6C5]">
                  <Sparkles className="w-3.5 h-3.5" /> Interactive Tokens, UX Patterns &amp; 20 Animations
                </span>
                <h1 className="font-grotesk text-3xl sm:text-4xl font-black tracking-tight">
                  <TextDecode text="TwoRivals UI & Motion Lab" triggerKey={themeMode} hoverScramble />
                </h1>
                <p className={`text-sm leading-relaxed ${mutedText}`}>
                  Explore live Light &amp; Dark comparisons, WCAG contrast scores, role theme cards, navigation/UX patterns, copyable TSX snippets, and 20 playable animations.
                </p>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <ParticlePortrait
                  width={230}
                  height={124}
                  shape={particleShape}
                  burstSignal={particleBurst}
                  className="rounded-2xl border border-[#252D2B] bg-[#0B100F]"
                />
                <div className="flex gap-1">
                  {(['swords', 'crown', 'shield'] as const).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => setParticleShape(sh)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase cursor-pointer ${
                        particleShape === sh
                          ? 'bg-[#32E6C5] text-[#0B1210]'
                          : 'bg-[#101413] border border-[#252D2B] text-[#8C9895]'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setParticleBurst((b) => b + 1)}
                    className="px-2 py-0.5 rounded bg-[#241C0E] text-[#E8A838] text-[10px] font-bold cursor-pointer"
                  >
                    Burst
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#32E6C5]">
                Before / After Hero Split Compare (Drag Slider Left ↔ Right)
              </div>
              <BeforeAfterCompare />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Side-by-side Live Dark Card */}
              <div className="rounded-[18px] bg-[#0D1110] border border-[#252D2B] p-4 text-[#F3F6F5] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#32E6C5]">Side-by-Side · Obsidian Dark</span>
                  <Moon className="w-3.5 h-3.5 text-[#32E6C5]" />
                </div>
                <div className="text-xs text-[#8C9895]">
                  Surface `#141918` · Accent `#32E6C5` · Gold `#E8A838`
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => pushToast({ tone: 'mint', title: 'Dark mode action tested!' })}
                    className="px-3 py-1.5 rounded-lg bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer"
                  >
                    Lock Move
                  </button>
                  <span className="px-3 py-1.5 rounded-lg bg-[#241C0E] border border-[#E8A838]/50 text-[#E8A838] text-xs font-bold">
                    AtlasBot
                  </span>
                </div>
              </div>

              {/* Side-by-side Live Light Card */}
              <div className="rounded-[18px] bg-[#F4F7F6] border border-[#CBD5E1] p-4 text-[#0D1110] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#0F6E5C]">Side-by-Side · Daylight Light</span>
                  <Sun className="w-3.5 h-3.5 text-[#9A5B06]" />
                </div>
                <div className="text-xs text-[#4B5B57]">
                  Surface `#FFFFFF` · Accent `#0F9D83` · Gold `#9A5B06`
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => pushToast({ tone: 'amber', title: 'Light mode action tested!' })}
                    className="px-3 py-1.5 rounded-lg bg-[#0F9D83] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Lock Move
                  </button>
                  <span className="px-3 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#D97706]/40 text-[#9A5B06] text-xs font-bold">
                    AtlasBot
                  </span>
                </div>
              </div>
            </div>

            {/* Multi-mode ASCII Telemetry */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#E8A838]">
                  ASCII Live Telemetry Loop
                </span>
                <div className="flex gap-1">
                  {(['clash', 'chess', 'matrix'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAsciiMode(m)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase cursor-pointer ${
                        asciiMode === m ? 'bg-[#32E6C5] text-[#0B1210]' : recessedCls + ' border'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <AsciiArenaBanner mode={asciiMode} />
            </div>
          </section>

          {/* 2. ROLE THEME PREVIEWS (ARENA + PANTHEON SWITCHER) */}
          <section id="ds-roles" className={`rounded-[24px] border p-6 space-y-4 ${cardCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-grotesk text-xl font-extrabold">
                  Arena Role Theme Previews
                </h2>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Switch between TwoRivals Matchup Roles and Clash of Pantheons Class palettes. Click any card to mark selected state.
                </p>
              </div>
              <div className={`inline-flex p-1 rounded-xl border gap-1 ${recessedCls}`}>
                <button
                  type="button"
                  onClick={() => setRolePreset('arena')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    rolePreset === 'arena' ? 'bg-[#32E6C5] text-[#0B1210]' : mutedText
                  }`}
                >
                  Matchup (You · Rival · Referee)
                </button>
                <button
                  type="button"
                  onClick={() => setRolePreset('pantheon')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    rolePreset === 'pantheon' ? 'bg-[#32E6C5] text-[#0B1210]' : mutedText
                  }`}
                >
                  Pantheon (Cosmic · Mystic · Warrior)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ROLE_SETS.map((r, idx) => {
                const Icon = r.Icon;
                const isSel = selectedRoleIdx === idx;
                return (
                  <TiltParallaxCard
                    key={`${rolePreset}-${r.role}`}
                    className={`rounded-[18px] border-2 p-4 space-y-3 transition-shadow ${r.cardStyle} ${
                      isSel ? 'ring-2 ring-[#32E6C5] ring-offset-2 ring-offset-[#0D1110]' : ''
                    }`}
                  >
                    <div
                      onClick={() => setSelectedRoleIdx(idx)}
                      className="cursor-pointer space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-grotesk font-extrabold text-sm inline-flex items-center gap-1.5">
                          <Icon className="w-4 h-4" style={{ color: r.accent }} />
                          {r.role}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                          style={{ borderColor: r.accent, color: r.accent }}
                        >
                          {r.badge}
                        </span>
                      </div>
                      <p className={`text-xs ${mutedText}`}>{r.sub}</p>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyValue(r.role, r.accent);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${r.btnStyle}`}
                        >
                          Copy {r.accent}
                        </button>
                        {isSel && (
                          <span className="text-[10px] font-mono font-bold text-[#32E6C5]">
                            ● Selected
                          </span>
                        )}
                      </div>
                    </div>
                  </TiltParallaxCard>
                );
              })}
            </div>
            <CodeSnippetBox snippetKey="roles" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 3. COLOR TOKENS & WCAG CONTRAST */}
          <section id="ds-colors" className={`rounded-[24px] border p-6 space-y-4 ${cardCls}`}>
            <div>
              <h2 className="font-grotesk text-xl font-extrabold">
                Color Pairs &amp; WCAG Contrast Scores
              </h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Click any token or hex swatch to copy it to your clipboard and fire the Toast Stack.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {COLOR_PAIRS.map((pair) => {
                const fg = isLight ? pair.lightFg : pair.fg;
                const bg = isLight ? pair.lightBg : pair.bg;
                const { ratio, grade } = getContrastInfo(fg, bg);
                return (
                  <div
                    key={pair.token}
                    className={`rounded-[16px] border p-3.5 space-y-2.5 ${recessedCls}`}
                  >
                    <div
                      style={{ backgroundColor: bg, color: fg }}
                      className="h-14 rounded-xl border border-black/15 px-3 flex items-center justify-between font-grotesk font-extrabold text-sm"
                    >
                      <span>Sample Aa</span>
                      <span className="px-2 py-0.5 rounded-full bg-black/25 text-white backdrop-blur-xs font-mono text-[11px]">
                        {ratio} · {grade}
                      </span>
                    </div>
                    <div className="text-xs font-bold">{pair.name}</div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyValue('CSS token', `var(${pair.token})`)}
                        className={`px-2 py-1 rounded-lg border font-mono text-[11px] flex items-center gap-1 cursor-pointer ${cardCls}`}
                      >
                        <Copy className="w-3 h-3" /> {pair.token}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyValue('hex color', fg)}
                        className={`px-2 py-1 rounded-lg border font-mono text-[11px] flex items-center gap-1 cursor-pointer ${cardCls}`}
                      >
                        <Copy className="w-3 h-3" /> {fg}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <CodeSnippetBox snippetKey="colors" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 4. TYPOGRAPHY, SPACING & RADIUS SCALES */}
          <section id="ds-scales" className={`rounded-[24px] border p-6 space-y-5 ${cardCls}`}>
            <h2 className="font-grotesk text-xl font-extrabold">
              Typography, Spacing &amp; Corner Radius Scales
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className={`rounded-[16px] border p-4 space-y-2.5 ${recessedCls}`}>
                <div className="text-xs font-bold uppercase tracking-wider text-[#32E6C5]">Type Scale</div>
                <div className="font-grotesk text-2xl font-black">Display · 24–48px</div>
                <div className="font-grotesk text-lg font-extrabold">Heading · 18–20px</div>
                <div className="font-inter text-sm">Body Inter · 14px</div>
                <div className="font-mono text-xs text-[#E8A838]">Tabular Mono · 12px</div>
              </div>
              <div className={`rounded-[16px] border p-4 space-y-2 ${recessedCls}`}>
                <div className="text-xs font-bold uppercase tracking-wider text-[#32E6C5]">Spacing Scale</div>
                {[4, 8, 12, 16, 24, 32].map((px) => (
                  <div key={px} className="flex items-center gap-2 text-xs font-mono">
                    <span className="w-9">{px}px</span>
                    <div
                      style={{ width: `${px * 3}px` }}
                      className="h-2.5 rounded-full bg-[#32E6C5]/80"
                    />
                  </div>
                ))}
              </div>
              <div className={`rounded-[16px] border p-4 space-y-2 ${recessedCls}`}>
                <div className="text-xs font-bold uppercase tracking-wider text-[#32E6C5]">Corner Radii</div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {[
                    { label: '10px · Chips', r: 'rounded-[10px]' },
                    { label: '14px · Buttons', r: 'rounded-[14px]' },
                    { label: '20px · Panels', r: 'rounded-[20px]' },
                    { label: '9999px · Pills', r: 'rounded-full' },
                  ].map((rad) => (
                    <div
                      key={rad.label}
                      className={`h-11 border border-[#32E6C5]/40 bg-[#32E6C5]/10 ${rad.r} flex items-center justify-center text-[11px] font-mono`}
                    >
                      {rad.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 5. BUTTON STATES, VENOM BUTTON, DISABLED EXPLANATION & DESTRUCTIVE SEPARATION */}
          <section id="ds-buttons" className={`rounded-[24px] border p-6 space-y-4 ${cardCls}`}>
            <h2 className="font-grotesk text-xl font-extrabold">
              Button States, Venom CTA &amp; Destructive Separation
            </h2>

            <div className="flex flex-wrap items-start gap-4">
              <VenomButton
                onClick={() => pushToast({ tone: 'mint', title: 'Venom Button Activated!' })}
                className="px-5 py-3 rounded-[14px] bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4 fill-current" /> Venom Primary CTA
              </VenomButton>

              <button
                type="button"
                onClick={() => {
                  setLoadingBtn(true);
                  window.setTimeout(() => setLoadingBtn(false), 1200);
                }}
                className={`px-4 py-3 rounded-[14px] border text-xs font-bold flex items-center gap-2 cursor-pointer ${recessedCls}`}
              >
                {loadingBtn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#32E6C5]" /> Matching…
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 text-[#32E6C5]" /> Trigger Loading State
                  </>
                )}
              </button>

              <div className="space-y-1">
                <button
                  type="button"
                  disabled
                  className={`px-4 py-3 rounded-[14px] border text-xs font-bold opacity-45 cursor-not-allowed ${recessedCls}`}
                >
                  Lock In (Disabled)
                </button>
                <p className={`text-[11px] flex items-center gap-1 ${mutedText}`}>
                  <Info className="w-3 h-3 text-[#E8A838]" /> Select 1 Deity card to enable Lock In.
                </p>
              </div>

              <div className="ml-auto pl-4 border-l border-[#F26457]/30 flex items-center gap-2">
                {destructiveConfirm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDestructiveConfirm(false);
                      pushToast({ tone: 'danger', title: 'Match Resigned cleanly' });
                    }}
                    className="px-4 py-3 rounded-[14px] bg-[#F26457] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Confirm Leave Match
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDestructiveConfirm(true)}
                    className="px-4 py-3 rounded-[14px] bg-[#251312] border border-[#F26457]/55 text-[#F26457] text-xs font-bold cursor-pointer"
                  >
                    Leave / Resign
                  </button>
                )}
              </div>
            </div>

            <CodeSnippetBox snippetKey="button" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 6. FORM FIELD STATES */}
          <section id="ds-forms" className={`rounded-[24px] border p-6 space-y-4 ${cardCls}`}>
            <h2 className="font-grotesk text-xl font-extrabold">
              Form Field States (Labels Above Input &amp; Fixable Errors)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="ds-room-input" className="block text-xs font-bold mb-1.5">
                  6-Character Invite Code
                </label>
                <input
                  id="ds-room-input"
                  value={roomInput}
                  maxLength={6}
                  onChange={(e) => setRoomInput(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-sm font-mono uppercase tracking-widest ${recessedCls} ${
                    roomError ? 'border-[#F26457]' : 'border-[#32E6C5]'
                  }`}
                />
                {roomError ? (
                  <p className="mt-1.5 text-[11px] text-[#F26457] leading-snug">{roomError}</p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#32E6C5]">✓ Valid 6-character code — ready to join.</p>
                )}
              </div>

              <div>
                <label htmlFor="ds-nick-input" className="block text-xs font-bold mb-1.5">
                  Player Nickname (Valid)
                </label>
                <input
                  id="ds-nick-input"
                  value={nickInput}
                  onChange={(e) => setNickInput(e.target.value)}
                  className={`w-full rounded-xl border border-[#32E6C5]/70 px-3 py-2.5 text-sm ${recessedCls}`}
                />
                <p className="mt-1.5 text-[11px] text-[#32E6C5]">
                  Saved locally across refreshes ({nickInput.length}/20).
                </p>
              </div>

              <div>
                <label htmlFor="ds-disabled-input" className="block text-xs font-bold mb-1.5 opacity-70">
                  Room ID (Read-Only / Disabled)
                </label>
                <input
                  id="ds-disabled-input"
                  disabled
                  value="Auto-assigned on match"
                  className={`w-full rounded-xl border px-3 py-2.5 text-sm opacity-50 cursor-not-allowed ${recessedCls}`}
                />
                <p className={`mt-1.5 text-[11px] ${mutedText}`}>
                  Generated server-side via crypto.randomUUID().
                </p>
              </div>
            </div>

            <CodeSnippetBox snippetKey="input" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 7. BADGES, SWIPEABLE TABS, DROPDOWN, TABLE & MODAL */}
          <section id="ds-components" className={`rounded-[24px] border p-6 space-y-5 ${cardCls}`}>
            <h2 className="font-grotesk text-xl font-extrabold">
              Status Badges, Swipeable Tabs, Dropdown, Table &amp; Modal
            </h2>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5]">
                <CheckCircle2 className="w-3.5 h-3.5" /> Online · Paired
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#241C0E] border border-[#E8A838]/50 text-xs font-bold text-[#E8A838]">
                <Clock className="w-3.5 h-3.5" /> Reconnecting (3s)
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#251312] border border-[#F26457]/55 text-xs font-bold text-[#F26457]">
                <AlertTriangle className="w-3.5 h-3.5" /> Low Clock · &lt; 5s
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1F142D] border border-[#C084FC]/50 text-xs font-bold text-[#C084FC]">
                <Sparkles className="w-3.5 h-3.5" /> 95+ Titan Aura
              </span>
            </div>

            <div className="space-y-3">
              <div className={`inline-flex p-1 rounded-xl border gap-1 ${recessedCls}`}>
                {TAB_PANELS.map((tab, idx) => (
                  <button
                    key={tab.title}
                    type="button"
                    onClick={() => setActiveTab(idx)}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      activeTab === idx ? 'text-[#0B1210]' : mutedText
                    }`}
                  >
                    {activeTab === idx && (
                      <motion.span
                        layoutId="ds-tab-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                        className="absolute inset-0 rounded-lg bg-[#32E6C5]"
                      />
                    )}
                    <span className="relative z-10">{tab.title}</span>
                  </button>
                ))}
              </div>

              <motion.div
                key={activeTab}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                onDragEnd={(_, info) => {
                  if (info.offset.x < -50) setActiveTab((t) => Math.min(TAB_PANELS.length - 1, t + 1));
                  if (info.offset.x > 50) setActiveTab((t) => Math.max(0, t - 1));
                }}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                className={`rounded-2xl border p-4 cursor-grab active:cursor-grabbing ${recessedCls}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-grotesk font-extrabold text-sm">{TAB_PANELS[activeTab].title}</span>
                  <span className="text-[11px] font-mono text-[#32E6C5]">{TAB_PANELS[activeTab].badge}</span>
                </div>
                <p className={`text-xs ${mutedText}`}>{TAB_PANELS[activeTab].body} (Swipe left/right inside box to switch tabs.)</p>
              </motion.div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${recessedCls}`}
                >
                  <span>Format: {dropdownVal.toUpperCase()}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {dropdownOpen && (
                  <div className={`absolute left-0 mt-1.5 w-36 rounded-xl border shadow-xl z-20 p-1 ${cardCls}`}>
                    {(['bo1', 'bo3', 'bo5'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setDropdownVal(fmt);
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-[#32E6C5]/15 cursor-pointer flex items-center justify-between"
                      >
                        <span>{fmt.toUpperCase()}</span>
                        {dropdownVal === fmt && <Check className="w-3.5 h-3.5 text-[#32E6C5]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPreviewModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-[#102320] border border-[#246E61] text-[#32E6C5] text-xs font-bold cursor-pointer"
              >
                Open Sample Modal
              </button>
            </div>

            <div className={`overflow-x-auto rounded-xl border ${isLight ? 'border-[#CBD5E1]' : 'border-[#222A28]'}`}>
              <table className="w-full text-left text-xs">
                <thead className={`${isLight ? 'bg-[#EEF2F1] text-[#4B5B57]' : 'bg-[#101413] text-[#8C9895]'} uppercase text-[10px]`}>
                  <tr>
                    <th className="px-3.5 py-2.5">Game</th>
                    <th className="px-3.5 py-2.5">Mode</th>
                    <th className="px-3.5 py-2.5">Grace Timer</th>
                    <th className="px-3.5 py-2.5">State Isolation</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-[#CBD5E1]' : 'divide-[#222A28]'}`}>
                  <tr>
                    <td className="px-3.5 py-2.5 font-bold">Clash of Pantheons</td>
                    <td className="px-3.5 py-2.5">Simultaneous</td>
                    <td className="px-3.5 py-2.5 font-mono text-[#32E6C5]">3s Forfeit</td>
                    <td className="px-3.5 py-2.5">Hidden Hand + Relic</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-bold">Blitz Chess (2+1)</td>
                    <td className="px-3.5 py-2.5">Alternating</td>
                    <td className="px-3.5 py-2.5 font-mono text-[#E8A838]">0x88 Alpha-Beta</td>
                    <td className="px-3.5 py-2.5">Server Clock</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-bold">Wordle Race</td>
                    <td className="px-3.5 py-2.5">2:00 Speed Race</td>
                    <td className="px-3.5 py-2.5 font-mono text-[#32E6C5]">15s Hint Cost</td>
                    <td className="px-3.5 py-2.5">Color-Only Radar</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <CodeSnippetBox snippetKey="components" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 8. TOAST STACK, SKELETON, SWIPE ACTION & DELETE COLLAPSE */}
          <section id="ds-feedback" className={`rounded-[24px] border p-6 space-y-5 ${cardCls}`}>
            <h2 className="font-grotesk text-xl font-extrabold">
              Toast Stack, Skeleton Loader, Swipe Action &amp; Delete Collapse
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  pushToast({
                    tone: 'mint',
                    title: 'Match invite copied',
                    fixHint: 'Share the 6-char URL with your rival.',
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer"
              >
                Push Toast to Stack
              </button>
              <button
                type="button"
                onClick={() =>
                  pushToast({
                    tone: 'danger',
                    title: 'Room code A4K9 invalid',
                    fixHint: 'Fix: Ask host for all 6 letters/digits (A–Z, 2–9).',
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-[#251312] border border-[#F26457]/55 text-[#F26457] text-xs font-bold cursor-pointer"
              >
                Push Error-With-Fix Toast
              </button>
              <button
                type="button"
                onClick={() => setShowSkeleton((s) => !s)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${recessedCls}`}
              >
                {showSkeleton ? 'Show Loaded Card' : 'Preview Skeleton Loader'}
              </button>
            </div>

            {/* Interactive Swipe Action Card */}
            <SwipeActionCard
              onSwipeAction={(decision) =>
                pushToast({
                  tone: decision === 'accept' ? 'mint' : 'danger',
                  title: decision === 'accept' ? 'Challenge Accepted via Swipe!' : 'Match Banned via Swipe!',
                })
              }
            />

            {showSkeleton ? (
              <SkeletonCard />
            ) : (
              <div className="space-y-2">
                <AnimatePresence initial={false}>
                  {swipeRows.map((row) => (
                    <motion.div
                      key={row.id}
                      layout
                      drag="x"
                      dragConstraints={{ left: -120, right: 120 }}
                      onDragEnd={(_, info) => {
                        if (Math.abs(info.offset.x) > 70) {
                          setSwipeRows((r) => r.filter((x) => x.id !== row.id));
                        }
                      }}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0, marginTop: 0, overflow: 'hidden' }}
                      className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 cursor-grab ${recessedCls}`}
                    >
                      <div>
                        <div className="text-xs font-bold">{row.title}</div>
                        <div className={`text-[11px] ${mutedText}`}>{row.detail}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSwipeRows((r) => r.filter((x) => x.id !== row.id))}
                        aria-label={`Remove ${row.title}`}
                        className="p-1.5 rounded-lg text-[#F26457] hover:bg-[#F26457]/15 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {swipeRows.length === 0 && (
                  <EmptyStateTeach
                    icon={<Sparkles className="w-5 h-5" />}
                    title="No notifications left"
                    hint="When match events, disconnects, or copy actions occur, swipeable rows appear here."
                    actionLabel="Restore Demo Rows"
                    onAction={() =>
                      setSwipeRows([
                        { id: `r-${Date.now()}`, title: 'Restored Telemetry Row', detail: 'Swipe sideways or click Trash to test Delete Collapse' },
                      ])
                    }
                  />
                )}
              </div>
            )}
            <CodeSnippetBox snippetKey="feedback" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 9. UI/UX & APP NAVIGATION SANDBOX */}
          <section id="ds-nav-sandbox" className={`rounded-[24px] border p-6 space-y-5 ${cardCls}`}>
            <div>
              <h2 className="font-grotesk text-xl font-extrabold">
                UI/UX &amp; App Navigation Interactive Sandbox
              </h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Playable demos of every navigation &amp; UX ergonomic rule used across the TwoRivals app.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Main Button Same Spot + Show Progress */}
              <div className={`rounded-[18px] border p-4 flex flex-col justify-between gap-4 ${recessedCls}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#32E6C5]">Main Button Same Spot + Progress</span>
                    <span className="font-mono">{wizardStep} / 3</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/25 overflow-hidden">
                    <motion.div
                      animate={{ width: `${(wizardStep / 3) * 100}%` }}
                      className="h-full bg-[#32E6C5]"
                    />
                  </div>
                  <div className="pt-2 min-h-[54px] text-xs leading-relaxed">
                    {wizardStep === 1 && 'Step 1: Pick Bo1, Bo3, or Bo5 series format.'}
                    {wizardStep === 2 && 'Step 2: Share your 6-char room code or queue vs AtlasBot.'}
                    {wizardStep === 3 && 'Step 3: Lock in your opening Deity or Chess move — CTA stays anchored at bottom-right!'}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <button
                    type="button"
                    disabled={wizardStep === 1}
                    onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
                    className="px-3 py-1.5 rounded-lg bg-white/5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : 1))}
                    className="px-4 py-2 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer min-w-[128px]"
                  >
                    {wizardStep < 3 ? 'Continue →' : 'Restart Flow'}
                  </button>
                </div>
              </div>

              {/* Shrinks on Scroll + Collapsing Title + Floating Pill */}
              <div className={`rounded-[18px] border overflow-hidden ${recessedCls}`}>
                <div
                  onScroll={(e) => setMiniScrollTop(e.currentTarget.scrollTop)}
                  className="h-44 overflow-y-auto relative"
                >
                  <div
                    className={`sticky top-0 z-10 px-4 flex items-center justify-between backdrop-blur-md border-b border-white/10 transition-all ${
                      miniScrollTop > 20 ? 'h-9 bg-[#0D1110]/90' : 'h-12 bg-[#141918]/80'
                    }`}
                  >
                    <span className="font-grotesk font-extrabold text-xs text-[#32E6C5]">
                      {miniScrollTop > 20 ? 'Collapsed Title · Scrolling' : 'Shrinks on Scroll Header'}
                    </span>
                    <span className="font-mono text-[10px] text-[#E8A838]">y:{Math.round(miniScrollTop)}</span>
                  </div>
                  <div className="p-4 space-y-2 text-xs text-[#8C9895]">
                    <p className="font-bold text-[#F3F6F5]">Scroll inside this frame ↓</p>
                    <p>Watch the sticky bar shrink height and collapse its title cleanly.</p>
                    <p>Row 3 · TwoRivals WebSocket Engine</p>
                    <p>Row 4 · 0x88 Alpha-Beta Search</p>
                    <p>Row 5 · 54 Mythic Deities Loaded</p>
                    <p>Row 6 · End of scroll preview</p>
                  </div>
                </div>
              </div>

              {/* Grows into Menu + Push-Over Drawer */}
              <div className={`rounded-[18px] border p-4 space-y-3 overflow-hidden relative ${recessedCls}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#32E6C5]">
                    Grows into Menu &amp; Mini Push-Over Drawer
                  </span>
                  <div className="flex gap-1.5">
                    <motion.div layout className="inline-flex items-center rounded-xl bg-[#102320] border border-[#246E61] p-1">
                      <button
                        type="button"
                        onClick={() => setMenuMorphOpen((m) => !m)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#32E6C5] cursor-pointer"
                      >
                        {menuMorphOpen ? 'Close ×' : '+ Menu'}
                      </button>
                      <AnimatePresence>
                        {menuMorphOpen && (
                          <motion.div
                            initial={{ opacity: 0, width: 0 }}
                            animate={{ opacity: 1, width: 'auto' }}
                            exit={{ opacity: 0, width: 0 }}
                            className="flex items-center gap-1 overflow-hidden pl-1"
                          >
                            <span className="px-2 py-1 rounded bg-[#32E6C5] text-[#0B1210] text-[10px] font-extrabold">Play</span>
                            <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-bold">Stats</span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                    <button
                      type="button"
                      onClick={() => setSandboxDrawerOpen((o) => !o)}
                      className="px-2.5 py-1 rounded-xl bg-[#241C0E] border border-[#E8A838]/50 text-[11px] font-bold text-[#E8A838] cursor-pointer"
                    >
                      {sandboxDrawerOpen ? 'Close Drawer' : 'Push Drawer'}
                    </button>
                  </div>
                </div>

                <div className="relative h-24 rounded-xl border border-white/10 bg-[#0B100F] overflow-hidden flex">
                  <AnimatePresence>
                    {sandboxDrawerOpen && (
                      <motion.div
                        initial={{ x: '-100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '-100%' }}
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className="w-28 h-full bg-[#102320] border-r border-[#32E6C5]/40 p-2.5 text-[10px] font-bold text-[#32E6C5] shrink-0"
                      >
                        Drawer Nav
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <motion.div
                    animate={{ x: sandboxDrawerOpen ? 8 : 0 }}
                    className="flex-1 p-3 text-xs text-[#8C9895] flex items-center"
                  >
                    Content slides cleanly alongside drawer without overlapping text.
                  </motion.div>
                </div>
              </div>

              {/* Swipe Back Stack + Preserve Scroll Position */}
              <div className={`rounded-[18px] border p-4 space-y-3 ${recessedCls}`}>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#E8A838]">Swipe Back Stack (Preserving ScrollY)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNavStack([
                        { label: 'Lobby', scroll: 420 },
                        { label: 'Clash #R4', scroll: 180 },
                        { label: 'Relic Inspector', scroll: 64 },
                      ])
                    }
                    className="text-[10px] font-mono text-[#32E6C5] cursor-pointer"
                  >
                    Reset Stack
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {navStack.map((item, idx) => (
                    <span
                      key={item.label}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono"
                    >
                      <span>{item.label}</span>
                      <span className="text-[#32E6C5]">@{item.scroll}px</span>
                      {idx < navStack.length - 1 && <ChevronRight className="w-3 h-3 text-[#8C9895]" />}
                    </span>
                  ))}
                </div>
                <motion.div
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.3}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 60 && navStack.length > 1) {
                      const popped = navStack[navStack.length - 2];
                      setNavStack((s) => s.slice(0, -1));
                      pushToast({
                        tone: 'mint',
                        title: `Swiped back to ${popped.label}`,
                        fixHint: `Restored scroll position: ${popped.scroll}px`,
                      });
                    }
                  }}
                  className="rounded-xl bg-[#141918] border border-[#252D2B] px-3.5 py-2.5 text-xs font-bold text-[#F3F6F5] cursor-grab active:cursor-grabbing text-center"
                >
                  {navStack.length > 1
                    ? 'Swipe Right Here → Pop View & Restore Scroll'
                    : 'At Root (Lobby) · Click Reset Stack'}
                </motion.div>
              </div>
            </div>
          </section>

          {/* 10. MOTION TIMINGS & FULL 20-ANIMATION INTERACTIVE LAB */}
          <section id="ds-motion" className={`rounded-[24px] border p-6 space-y-6 ${cardCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-grotesk text-xl font-extrabold">
                  Motion Timings &amp; 20-Animation Interactive Lab
                </h2>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  GPU-composited (`transform` + `opacity`) animations with custom interactive controls.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMotionReplayKey((k) => k + 1)}
                className="px-3.5 py-1.5 rounded-full bg-[#102320] border border-[#246E61] text-[#32E6C5] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Replay Curves
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { name: 'CARD_SPRING', spec: 'stiffness: 320, damping: 28', use: 'Card lift, tabs, drawers' },
                { name: 'CINEMATIC_EASE', spec: 'cubic-bezier(0.22, 1, 0.36, 1)', use: 'Flips, dark wipe, bars' },
                { name: 'URGENT_PULSE', spec: '500ms scale 1 -> 1.06', use: '<= 5s timer & warnings' },
              ].map((m) => (
                <div key={`${m.name}-${motionReplayKey}`} className={`rounded-xl border p-3 space-y-2 ${recessedCls}`}>
                  <div className="text-xs font-mono font-bold text-[#32E6C5]">{m.name}</div>
                  <div className={`text-[11px] font-mono ${mutedText}`}>{m.spec}</div>
                  <motion.div
                    initial={{ x: 0 }}
                    animate={{ x: [0, 86, 0] }}
                    transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
                    className="w-6 h-2 rounded-full bg-[#E8A838]"
                  />
                  <div className={`text-[11px] ${mutedText}`}>{m.use}</div>
                </div>
              ))}
            </div>

            {/* Interactive Lab Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Exploded View */}
              <div className={`rounded-[18px] border p-5 flex flex-col items-center justify-between gap-3 ${recessedCls}`}>
                <div className="w-full flex items-center justify-between">
                  <span className="font-grotesk font-extrabold text-sm">Exploded View (Deity Layers)</span>
                  <span className="text-[10px] font-mono text-[#32E6C5]">Clash / Lab</span>
                </div>
                <ExplodedDeityCard />
              </div>

              {/* Drag-Lift Altar + Liquid Distortion + Checkmate Draw + Odometer + TextDecode */}
              <div className={`rounded-[18px] border p-5 space-y-4 ${recessedCls}`}>
                {/* Drag-lift Mini Altar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>Drag-Lift Mini Hand (Drag any card!)</span>
                    <span className="text-[11px] font-mono text-[#32E6C5]">{altarDropped}</span>
                  </div>
                  <div className="flex gap-2">
                    {GOD_CARDS.slice(0, 3).map((c) => (
                      <motion.div
                        key={c.id}
                        drag
                        dragSnapToOrigin
                        whileDrag={{ scale: 1.12, rotate: -4, zIndex: 30 }}
                        whileHover={{ y: -8 }}
                        onDragEnd={() => {
                          sound.flip();
                          setAltarDropped(`Lifted ${c.name} (PWR ${c.pwr})`);
                        }}
                        className="flex-1 rounded-xl border border-[#32E6C5]/45 bg-[#141918] p-2 text-center cursor-grab active:cursor-grabbing shadow-md"
                      >
                        <div className="w-10 h-10 mx-auto rounded-lg overflow-hidden mb-1">
                          <GodArt card={c} />
                        </div>
                        <div className="text-[10px] font-bold text-[#F3F6F5] truncate">{c.name}</div>
                      </motion.div>
                    ))}
                  </div>
                </div>

                {/* Liquid Distortion with real GodArt + Strength Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <LiquidDistortionBox
                    intensity={liquidStrength}
                    className="rounded-xl border border-[#32E6C5]/50 bg-[#102320] px-3 py-2 flex items-center gap-2.5 cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg overflow-hidden">
                      <GodArt card={GOD_CARDS[1]} />
                    </div>
                    <span className="text-xs font-extrabold text-[#32E6C5]">
                      Hover: Liquid Warp ({liquidStrength}px)
                    </span>
                  </LiquidDistortionBox>
                  <div className="flex gap-1">
                    {([6, 14, 24] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLiquidStrength(lvl)}
                        className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                          liquidStrength === lvl ? 'bg-[#32E6C5] text-[#0B1210]' : 'bg-black/20 text-[#8C9895]'
                        }`}
                      >
                        {lvl}px
                      </button>
                    ))}
                  </div>
                </div>

                {/* Odometer + Checkmate Draw + Avatar Fan + Hold */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#141918] border border-[#252D2B] px-3 py-1.5 text-xs font-bold text-[#F3F6F5]">
                    <span>Odometer:</span>
                    <OdometerNumber value={odometerScore} className="text-sm font-black text-[#32E6C5]" />
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.odometerDing();
                        setOdometerScore((s) => s + 1);
                      }}
                      className="ml-1 px-1.5 py-0.5 rounded bg-[#32E6C5]/20 text-[#32E6C5] cursor-pointer"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.odometerDing();
                        setOdometerScore((s) => s + 10);
                      }}
                      className="px-1.5 py-0.5 rounded bg-[#E8A838]/20 text-[#E8A838] cursor-pointer"
                    >
                      +10
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <CheckmateDrawSvg key={`cm-${motionReplayKey}`} className="w-8 h-8" />
                    <span className="text-xs font-bold">Checkmate Draw</span>
                  </div>

                  <AvatarFanOut
                    items={[
                      { id: '1', label: 'You (Mint)', badge: 'Y', tone: 'mint' },
                      { id: '2', label: 'AtlasBot', badge: 'A', tone: 'amber' },
                      { id: '3', label: 'Cosmic', badge: 'C', tone: 'violet' },
                      { id: '4', label: 'Warrior', badge: 'W', tone: 'danger' },
                    ]}
                  />
                </div>

                {/* Custom TextDecode + Hold Shortcut */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={decodeInput}
                    maxLength={22}
                    onChange={(e) => setDecodeInput(e.target.value.toUpperCase())}
                    aria-label="Custom text decode string"
                    className={`w-36 rounded-lg border px-2.5 py-1.5 text-xs font-mono ${cardCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => setDecodeTick((t) => t + 1)}
                    className="px-3 py-1.5 rounded-lg bg-[#141918] border border-[#252D2B] text-xs font-bold text-[#32E6C5] cursor-pointer"
                  >
                    <TextDecode text={decodeInput || 'TWORIVALS'} triggerKey={decodeTick} />
                  </button>
                  <HoldForShortcutButton
                    onTap={() => pushToast({ tone: 'info', title: 'Tapped Hold CTA — press & hold 0.55s!' })}
                    onHold={() => pushToast({ tone: 'amber', title: 'Hold Shortcut Fired!' })}
                    className="px-3 py-1.5 rounded-lg bg-[#241C0E] border border-[#E8A838]/55 text-xs font-bold text-[#E8A838] cursor-pointer"
                  >
                    Hold 0.5s
                  </HoldForShortcutButton>
                </div>

                {/* Click-anywhere Dither Explosion Canvas */}
                <InteractiveDitherCanvas />
              </div>
            </div>

            {/* Spiral Gallery + 3D Deity Carousel */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <SpiralGallery
                onSelectGame={(id) =>
                  pushToast({ tone: 'mint', title: GAME_METADATA[id].name, fixHint: 'Selected from 10-Game Spiral Gallery.' })
                }
              />

              <div className={`rounded-[20px] border p-4 space-y-3 ${recessedCls}`}>
                <div className="flex items-center justify-between">
                  <span className="font-grotesk font-extrabold text-sm">3D Depth Deity Carousel</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCarouselIdx((i) => (i - 1 + carouselDeities.length) % carouselDeities.length)}
                      className="px-2.5 py-1 rounded-lg bg-black/25 text-xs font-bold cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarouselIdx((i) => (i + 1) % carouselDeities.length)}
                      className="px-2.5 py-1 rounded-lg bg-black/25 text-xs font-bold cursor-pointer"
                    >
                      →
                    </button>
                  </div>
                </div>
                <div className="relative h-52 flex items-center justify-center overflow-hidden">
                  {[-1, 0, 1].map((offset) => {
                    const idx = (carouselIdx + offset + carouselDeities.length) % carouselDeities.length;
                    const deity = carouselDeities[idx];
                    const isCenter = offset === 0;
                    return (
                      <motion.div
                        key={`${deity.id}-${offset}`}
                        animate={{
                          x: offset * 125,
                          scale: isCenter ? 1 : 0.8,
                          opacity: isCenter ? 1 : 0.55,
                          rotateY: offset * -16,
                          zIndex: isCenter ? 10 : 2,
                        }}
                        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                        onClick={() => setCarouselIdx(idx)}
                        className="absolute w-36 rounded-2xl border border-[#32E6C5]/50 bg-[#141918] p-2.5 text-center cursor-pointer shadow-xl"
                      >
                        <div className="w-full h-28 rounded-xl overflow-hidden mb-1.5">
                          <GodArt card={deity} />
                        </div>
                        <div className="font-grotesk text-xs font-extrabold text-[#F3F6F5] truncate">
                          {deity.name}
                        </div>
                        <div className="text-[10px] font-mono text-[#32E6C5]">PWR {deity.pwr}</div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#E8A838]">
                Clash of Pantheons Artwork Image Accordion (Hover or Click Panels)
              </div>
              <ImageAccordion />
            </div>

            <CodeSnippetBox snippetKey="motion" openKey={openCodeKey} onToggle={toggleCode} onCopy={copyValue} />
          </section>

          {/* 11. ICON SET & DO / DON'T EXAMPLES */}
          <section id="ds-icons-dos" className={`rounded-[24px] border p-6 space-y-6 ${cardCls}`}>
            <div>
              <h2 className="font-grotesk text-xl font-extrabold">
                Icon Set (Game SVGs + Animated UI Icons) &amp; Do / Don’t Rules
              </h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Click any icon to copy its JSX component tag.
              </p>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-11 gap-2">
              {ALL_GAME_IDS.map((id) => (
                <motion.button
                  key={id}
                  type="button"
                  whileHover={{ y: -3, scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => copyValue(id, `<GameSvgIcon gameId="${id}" className="w-5 h-5" />`)}
                  className={`rounded-xl border p-2.5 flex flex-col items-center gap-1 hover:border-[#32E6C5] cursor-pointer ${recessedCls}`}
                >
                  <GameSvgIcon gameId={id} className="w-5 h-5 text-[#32E6C5]" />
                  <span className="text-[9px] font-mono truncate w-full text-center">
                    {GAME_METADATA[id].name.split(' ')[0]}
                  </span>
                </motion.button>
              ))}
              {ICON_ITEMS.slice(0, 12).map(({ name, Comp }) => (
                <motion.button
                  key={name}
                  type="button"
                  whileHover={{ y: -3, rotate: 6 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => copyValue(name, `<${name} className="w-4 h-4" />`)}
                  className={`rounded-xl border p-2.5 flex flex-col items-center gap-1 hover:border-[#E8A838] cursor-pointer ${recessedCls}`}
                >
                  <Comp className="w-4 h-4 text-[#E8A838]" />
                  <span className="text-[9px] font-mono truncate w-full text-center">{name}</span>
                </motion.button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`rounded-[18px] border border-[#32E6C5]/50 p-4 space-y-2 ${isLight ? 'bg-[#E6FAF5]' : 'bg-[#102320]/40'}`}>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#32E6C5]">
                  <CheckCircle2 className="w-4 h-4" /> DO
                </div>
                <ul className="text-xs space-y-1.5 list-disc pl-4">
                  <li>Place labels clearly above every form input and explain why a disabled button is locked.</li>
                  <li>Write error copy that tells the user the exact fix (e.g. “Enter 2 more A–Z/2–9 characters”).</li>
                  <li>Separate destructive actions (`Resign`, `Leave Match`) from primary CTAs with two-step confirm.</li>
                  <li>Respect `prefers-reduced-motion` and animate only `transform` + `opacity` during gameplay.</li>
                </ul>
              </div>

              <div className={`rounded-[18px] border border-[#F26457]/50 p-4 space-y-2 ${isLight ? 'bg-[#FEE2E2]' : 'bg-[#251312]/40'}`}>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#F26457]">
                  <X className="w-4 h-4" /> DON’T
                </div>
                <ul className="text-xs space-y-1.5 list-disc pl-4">
                  <li>Don’t rely on placeholder text alone instead of an input label.</li>
                  <li>Don’t display cryptic `INVALID_PAYLOAD` codes without explaining how to recover.</li>
                  <li>Don’t place `Leave` / `Forfeit` next to `Rematch` with matching fill colors.</li>
                  <li>Don’t trap modals inside `overflow-hidden` boards — mount portals to `document.body`.</li>
                </ul>
              </div>
            </div>
          </section>
        </motion.main>
      </div>

      {/* FLOATING BOTTOM SEARCH & PROGRESS PILL */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,430px)]">
        <div
          className={`rounded-full border px-3 py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)] backdrop-blur-md flex items-center gap-2 ${cardCls}`}
        >
          <Search className="w-4 h-4 text-[#32E6C5] shrink-0" />
          <input
            type="text"
            aria-label="Search design sections"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Jump section (e.g. Motion, Sandbox, Roles)..."
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-[#8C9895]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[11px] font-bold text-[#8C9895] hover:text-[#32E6C5] cursor-pointer"
            >
              Clear
            </button>
          )}
          <span className="px-2 py-0.5 rounded-full bg-[#32E6C5]/15 text-[#32E6C5] text-[10px] font-mono font-bold">
            {filteredSections.length}
          </span>
        </div>
        {searchQuery && filteredSections.length > 0 && (
          <div className={`mt-1.5 rounded-2xl border p-2 shadow-2xl space-y-1 ${cardCls}`}>
            {filteredSections.slice(0, 4).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  jumpTo(s.id);
                }}
                className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-[#32E6C5]/15 cursor-pointer flex items-center justify-between"
              >
                <span>{s.label}</span>
                <span className="text-[10px] font-mono text-[#32E6C5]">Jump →</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SAMPLE MODAL PREVIEW */}
      <AnimatePresence>
        {previewModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewModalOpen(false)}
            className="fixed inset-0 z-[9500] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className={`max-w-sm w-full rounded-[22px] border p-6 space-y-4 shadow-2xl ${cardCls}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-grotesk font-extrabold text-base">
                  <HelpCircle className="w-4 h-4 text-[#32E6C5]" /> Modal Component Spec
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className={`text-xs leading-relaxed ${mutedText}`}>
                Modals mount with spring scale + backdrop blur, keep primary actions consistently positioned at the bottom right, and dismiss on Escape or backdrop tap.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
