import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GAME_METADATA, GOD_CARDS } from '@tworivals/shared';
import {
  ArrowLeft,
  ArrowUp,
  Bot,
  ChevronRight,
  Flame,
  Gamepad2,
  Info,
  Layers,
  Menu,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { GodArt } from './games/CardArt';
import { useToast } from './ToastStack';
import {
  AsciiArenaBanner,
  AvatarFanOut,
  BeforeAfterCompare,
  CheckmateDrawSvg,
  DitherExplosion,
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

type StudioTab = 'all' | 'cards' | 'canvas' | 'ux';

const STUDIO_TABS: { id: StudioTab; label: string }[] = [
  { id: 'all', label: 'All Toys (20+)' },
  { id: 'cards', label: 'Cards & 3D' },
  { id: 'canvas', label: 'Canvas & FX' },
  { id: 'ux', label: 'UX & Navigation' },
];

export function MotionStudioPage({
  onBack,
  onOpenDesignSystem,
}: {
  onBack: () => void;
  onOpenDesignSystem: () => void;
}) {
  const { pushToast, clearToasts } = useToast();
  const reducedMotion = useReducedMotion();

  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');
  const [wipeActive, setWipeActive] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Card & 3D Lab states
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [carouselDepthSpread, setCarouselDepthSpread] = useState(195);
  const [summonedDeity, setSummonedDeity] = useState<string | null>(null);
  const [altarBurst, setAltarBurst] = useState(0);
  const [parallaxIntensity, setParallaxIntensity] = useState(16);

  // Canvas & FX Lab states
  const [liquidStrength, setLiquidStrength] = useState(18);
  const [liquidContinuous, setLiquidContinuous] = useState(false);
  const [particleShape, setParticleShape] = useState<'swords' | 'crown' | 'shield'>('swords');
  const [particleBurst, setParticleBurst] = useState(0);
  const [asciiMode, setAsciiMode] = useState<'clash' | 'chess' | 'matrix'>('clash');
  const [checkmateColor, setCheckmateColor] = useState<'#32E6C5' | '#E8A838' | '#F26457'>('#32E6C5');
  const [checkmateKey, setCheckmateKey] = useState(0);
  const [odometerVal, setOdometerVal] = useState(42);
  const [decodeInput, setDecodeInput] = useState('CLASH OF PANTHEONS');
  const [decodeKey, setDecodeKey] = useState(0);
  const [swipeStats, setSwipeStats] = useState({ accepted: 0, banned: 0 });
  const [collapseRows, setCollapseRows] = useState([
    { id: 'c1', title: 'R14 · Karna +12 Trishula', meta: 'Knockout +1 PT' },
    { id: 'c2', title: 'Chess · 24.Qxf7# Checkmate', meta: '0x88 Alpha-Beta' },
    { id: 'c3', title: 'Wordle · Solved in 3 Guesses', meta: '0:41 Remaining' },
  ]);
  const [showSkeleton, setShowSkeleton] = useState(false);

  // UX & App Nav Sandbox states
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [sandboxRoomInput, setSandboxRoomInput] = useState('A4');
  const [resignConfirm, setResignConfirm] = useState(false);
  const [miniScrollTop, setMiniScrollTop] = useState(0);
  const [menuMorphOpen, setMenuMorphOpen] = useState(false);
  const [sandboxDrawerOpen, setSandboxDrawerOpen] = useState(false);
  const [navStack, setNavStack] = useState([
    { label: 'Lobby', scroll: 480 },
    { label: 'Draft Pool', scroll: 220 },
    { label: 'Clash #R7', scroll: 90 },
  ]);

  const edgeTouchRef = useRef<{ x: number; y: number } | null>(null);
  const tabTouchRef = useRef<{ x: number; y: number } | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 36);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(100, Math.round((y / maxScroll) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'ArrowRight' && (activeTab === 'all' || activeTab === 'cards')) {
        setCarouselIdx((i) => (i + 1) % carouselCards.length);
      } else if (e.key === 'ArrowLeft' && (activeTab === 'all' || activeTab === 'cards')) {
        setCarouselIdx((i) => (i - 1 + carouselCards.length) % carouselCards.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const carouselCards = useMemo(() => GOD_CARDS.slice(0, 8), []);

  const toggleThemeWipe = () => {
    sound.click();
    if (!reducedMotion) {
      setWipeActive(true);
      window.setTimeout(() => setWipeActive(false), 520);
    }
    setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'));
  };

  const isLight = themeMode === 'light';
  const pageBg = isLight ? 'bg-[#F4F7F6] text-[#0D1110]' : 'bg-[#0D1110] text-[#F3F6F5]';
  const cardCls = isLight
    ? 'bg-white border-[#CBD5E1] text-[#0D1110] shadow-sm'
    : 'bg-[#141918] border-[#252D2B] text-[#F3F6F5]';
  const recessedCls = isLight
    ? 'bg-[#EEF2F1] border-[#CBD5E1] text-[#0D1110]'
    : 'bg-[#101413] border-[#222A28] text-[#F3F6F5]';
  const mutedText = isLight ? 'text-[#4B5B57]' : 'text-[#8C9895]';

  const matchesFilter = (keywords: string) => {
    const q = searchQuery.trim().toLowerCase();
    return !q || keywords.toLowerCase().includes(q);
  };

  const showCards = activeTab === 'all' || activeTab === 'cards';
  const showCanvas = activeTab === 'all' || activeTab === 'canvas';
  const showUx = activeTab === 'all' || activeTab === 'ux';

  const cleanSandboxCode = sandboxRoomInput.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '');
  const sandboxError =
    sandboxRoomInput.length === 0
      ? 'Enter 6 characters (A–Z, 2–9) to join a room.'
      : cleanSandboxCode.length !== sandboxRoomInput.length
        ? 'Removed 0/1/O/I — use only A–Z and 2–9.'
        : cleanSandboxCode.length < 6
          ? `Add ${6 - cleanSandboxCode.length} more character${6 - cleanSandboxCode.length === 1 ? '' : 's'} to enable Join.`
          : null;

  return (
    <div
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          edgeTouchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      }}
      onTouchEnd={(e) => {
        if (!edgeTouchRef.current) return;
        const dx = e.changedTouches[0].clientX - edgeTouchRef.current.x;
        const dy = Math.abs(e.changedTouches[0].clientY - edgeTouchRef.current.y);
        if (edgeTouchRef.current.x < 48 && dx > 95 && dy < 60) {
          onBack();
        }
        edgeTouchRef.current = null;
      }}
      className={`relative min-h-[100dvh] font-inter transition-colors duration-300 overflow-x-hidden ${pageBg}`}
    >
      {/* DARK-MODE SWIPE OVERLAY */}
      <AnimatePresence>
        {wipeActive && (
          <motion.div
            key="studio-wipe"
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

      {/* STICKY SHRINKING HEADER + COLLAPSING TITLE */}
      <header
        className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-all duration-200 ${
          isLight ? 'bg-white/88 border-[#CBD5E1]' : 'bg-[#0D1110]/88 border-[#222A28]'
        } ${scrolled ? 'h-12' : 'h-16'}`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              aria-label="Open studio drawer"
              className={`p-1.5 rounded-lg border cursor-pointer ${recessedCls}`}
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onBack}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold cursor-pointer ${recessedCls}`}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#32E6C5]" />
              <span>Lobby</span>
            </button>

            <motion.span
              animate={{ scale: scrolled ? 0.94 : 1 }}
              className="font-grotesk font-extrabold text-sm sm:text-base truncate"
            >
              {scrolled ? 'Motion & UX Studio' : 'TwoRivals · Motion & UX Studio'}
            </motion.span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenDesignSystem}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${recessedCls}`}
            >
              <Palette className="w-3.5 h-3.5 text-[#32E6C5]" />
              <span>UI Tokens</span>
            </button>

            <button
              type="button"
              onClick={toggleThemeWipe}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${recessedCls}`}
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

      {/* PUSH-OVER STUDIO DRAWER */}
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
              onClick={(e) => e.stopPropagation()}
              className={`w-72 h-full border-r p-5 space-y-5 overflow-y-auto ${cardCls}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-grotesk font-extrabold text-base">Studio Navigation</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {STUDIO_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(t.id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                      activeTab === t.id ? 'bg-[#32E6C5] text-[#0B1210]' : recessedCls + ' border'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="pt-3 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={onOpenDesignSystem}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#102320] border border-[#246E61] text-[#32E6C5] text-xs font-bold cursor-pointer text-left"
                >
                  Switch to UI Lab Tokens (#design) →
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className={`w-full px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer text-left ${recessedCls}`}
                >
                  ← Back to Arena Lobby
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN STUDIO WORKSPACE */}
      <motion.main
        animate={{ x: drawerOpen ? 160 : 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-8 pb-28"
        onTouchStart={(e) => {
          if (e.touches.length === 1 && e.touches[0].clientX >= 48) {
            tabTouchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }
        }}
        onTouchEnd={(e) => {
          if (!tabTouchRef.current) return;
          const dx = e.changedTouches[0].clientX - tabTouchRef.current.x;
          const dy = Math.abs(e.changedTouches[0].clientY - tabTouchRef.current.y);
          if (Math.abs(dx) > 75 && dy < 45) {
            const idx = STUDIO_TABS.findIndex((t) => t.id === activeTab);
            const next = Math.max(0, Math.min(STUDIO_TABS.length - 1, idx + (dx < 0 ? 1 : -1)));
            setActiveTab(STUDIO_TABS[next].id);
          }
          tabTouchRef.current = null;
        }}
      >
        {/* Top Hero & Swipeable Studio Tabs */}
        <section className={`rounded-[24px] border p-6 sm:p-8 space-y-5 ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-[11px] font-bold text-[#32E6C5]">
                <Sparkles className="w-3.5 h-3.5" /> Full-Viewport Playground (Unclipped Cards)
              </span>
              <h1 className="font-grotesk text-3xl sm:text-4xl font-black tracking-tight">
                <TextDecode text="Motion & UX Interactive Studio" hoverScramble />
              </h1>
              <p className={`text-xs sm:text-sm ${mutedText}`}>
                Full-space sandbox for all 20 animations, physics cards, shader distortions, canvas particles, and app navigation ergonomics.
              </p>
            </div>

            <div className={`inline-flex flex-wrap p-1 rounded-xl border gap-1 ${recessedCls}`}>
              {STUDIO_TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      sound.click();
                      setActiveTab(t.id);
                    }}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      active ? 'text-[#0B1210]' : mutedText
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="studio-tab-pill"
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-lg bg-[#32E6C5]"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION A: CARDS, 3D DEPTH, EXPLODED VIEW, DRAG ALTAR & ACCORDION */}
        {showCards && (
          <div className="space-y-6">
            {/* Full-Width 3D Depth Carousel (ZERO clipping — full Clash cards!) */}
            {matchesFilter('carousel depth 3d card deity') && (
              <section className={`rounded-[24px] border p-6 sm:p-8 space-y-5 ${cardCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-grotesk text-xl font-extrabold">
                      1. 3D Depth Deity Carousel (Full Unclipped Cards)
                    </h2>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Click any card or press ← / → arrow keys to rotate the 3D coverflow stage.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className={mutedText}>Spacing</span>
                      <input
                        type="range"
                        min={130}
                        max={260}
                        value={carouselDepthSpread}
                        onChange={(e) => setCarouselDepthSpread(Number(e.target.value))}
                        className="w-24 accent-[#32E6C5] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCarouselIdx((i) => (i - 1 + carouselCards.length) % carouselCards.length)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${recessedCls}`}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarouselIdx((i) => (i + 1) % carouselCards.length)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${recessedCls}`}
                    >
                      Next →
                    </button>
                  </div>
                </div>

                <div className="relative h-[330px] w-full flex items-center justify-center overflow-visible">
                  {[-2, -1, 0, 1, 2].map((offset) => {
                    const idx = (carouselIdx + offset + carouselCards.length) % carouselCards.length;
                    const card = carouselCards[idx];
                    const isCenter = offset === 0;
                    const absOff = Math.abs(offset);
                    return (
                      <motion.div
                        key={`${card.id}-${offset}`}
                        animate={
                          reducedMotion
                            ? undefined
                            : {
                                x: offset * carouselDepthSpread,
                                scale: isCenter ? 1.04 : absOff === 1 ? 0.86 : 0.7,
                                opacity: isCenter ? 1 : absOff === 1 ? 0.78 : 0.35,
                                rotateY: offset * -16,
                                zIndex: 20 - absOff * 4,
                              }
                        }
                        transition={{ type: 'spring', stiffness: 290, damping: 25 }}
                        onClick={() => setCarouselIdx(idx)}
                        className={`absolute w-48 rounded-[20px] border-2 p-3 cursor-pointer shadow-2xl ${
                          isCenter
                            ? 'border-[#32E6C5] bg-[#141918]'
                            : 'border-[#252D2B] bg-[#101413]'
                        } text-[#F3F6F5]`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono font-bold mb-1.5">
                          <span className="uppercase text-[#E8A838]">{card.godClass}</span>
                          <span className="text-[#32E6C5]">PWR {card.pwr}</span>
                        </div>
                        <div className="w-full h-36 rounded-xl overflow-hidden border border-white/10 mb-2">
                          <GodArt card={card} />
                        </div>
                        <div className="font-grotesk text-sm font-black truncate">{card.name}</div>
                        <div className="grid grid-cols-4 gap-1 text-[9px] font-mono text-[#8C9895] pt-1.5">
                          <span>A:{card.atk}</span>
                          <span>D:{card.def}</span>
                          <span>I:{card.int}</span>
                          <span className="text-[#32E6C5]">P:{card.pwr}</span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Wide 2-Column Stage: Exploded Card View + Drag-Lift Summon Altar */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {matchesFilter('exploded view layers card') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 flex flex-col justify-between gap-4 min-h-[460px] ${cardCls}`}>
                  <div>
                    <h2 className="font-grotesk text-xl font-extrabold">
                      2. 4-Layer Exploded Card View
                    </h2>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Full vertical clearance so Aura, Chassis, Portrait, and Stat HUD remain 100% readable at any spread.
                    </p>
                  </div>
                  <ExplodedDeityCard />
                </section>
              )}

              {matchesFilter('drag lift altar card summon') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 flex flex-col justify-between gap-5 min-h-[460px] ${cardCls}`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-grotesk text-xl font-extrabold">
                        3. Drag-Lift &amp; Summon Altar
                      </h2>
                      <p className={`text-xs mt-0.5 ${mutedText}`}>
                        Drag any Deity upward into the Summon Altar (with spring lift + flip SFX + Dither spark!).
                      </p>
                    </div>
                    {summonedDeity && (
                      <button
                        type="button"
                        onClick={() => setSummonedDeity(null)}
                        className="px-3 py-1 rounded-full bg-[#241C0E] text-[#E8A838] text-xs font-bold cursor-pointer"
                      >
                        Reset Altar
                      </button>
                    )}
                  </div>

                  {/* Altar Drop Target */}
                  <div className="relative h-32 rounded-[18px] border-2 border-dashed border-[#32E6C5]/55 bg-[#102320]/35 flex flex-col items-center justify-center overflow-hidden">
                    <DitherExplosion trigger={altarBurst} color="#32E6C5" className="absolute inset-0 m-auto" />
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#32E6C5]">
                      Mythic Summon Altar
                    </span>
                    <div className="font-grotesk text-lg font-black mt-1">
                      {summonedDeity ? `⚡ Summoned: ${summonedDeity}` : 'Drag a Deity Here'}
                    </div>
                  </div>

                  {/* Full Visible 3-Card Hand */}
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    {GOD_CARDS.slice(3, 6).map((card) => (
                      <motion.div
                        key={card.id}
                        drag
                        dragSnapToOrigin
                        whileHover={{ y: -12, scale: 1.04 }}
                        whileDrag={{ scale: 1.12, rotate: -3, zIndex: 40 }}
                        onDragEnd={(_, info) => {
                          if (info.offset.y < -45) {
                            sound.flip();
                            setSummonedDeity(`${card.name} (PWR ${card.pwr})`);
                            setAltarBurst((b) => b + 1);
                            pushToast({ tone: 'mint', title: `Summoned ${card.name}!` });
                          }
                        }}
                        className="rounded-2xl border border-[#32E6C5]/45 bg-[#141918] text-[#F3F6F5] p-2.5 cursor-grab active:cursor-grabbing shadow-xl"
                      >
                        <div className="w-full h-24 rounded-xl overflow-hidden mb-1.5">
                          <GodArt card={card} />
                        </div>
                        <div className="font-grotesk text-xs font-extrabold truncate">{card.name}</div>
                        <div className="text-[10px] font-mono text-[#32E6C5]">PWR {card.pwr}</div>
                      </motion.div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Wide 2-Col Stage: 3D Multi-Depth Parallax Card + Image Accordion */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {matchesFilter('3d parallax tilt depth') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-4 ${cardCls}`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-grotesk text-xl font-extrabold">
                        4. Multi-Plane 3D Parallax Card
                      </h2>
                      <p className={`text-xs mt-0.5 ${mutedText}`}>
                        Move cursor across the card to tilt at {parallaxIntensity}° intensity.
                      </p>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={26}
                      value={parallaxIntensity}
                      onChange={(e) => setParallaxIntensity(Number(e.target.value))}
                      className="w-24 accent-[#32E6C5] cursor-pointer"
                    />
                  </div>
                  <div className="flex justify-center py-4">
                    <TiltParallaxCard intensity={parallaxIntensity} className="w-60">
                      <div className="relative rounded-[22px] border-2 border-[#E8A838]/75 bg-gradient-to-br from-[#1B1726] via-[#101816] to-[#0D1110] p-4 text-[#F3F6F5] shadow-2xl space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded-full bg-[#241C0E] border border-[#E8A838]/60 text-[10px] font-mono font-bold text-[#E8A838]">
                            ★ TITAN 98
                          </span>
                          <span className="text-[10px] font-mono text-[#32E6C5]">COSMIC</span>
                        </div>
                        <div className="w-full h-40 rounded-xl overflow-hidden border border-white/15">
                          <GodArt card={GOD_CARDS[2]} />
                        </div>
                        <div className="font-grotesk text-lg font-black">{GOD_CARDS[2].name}</div>
                      </div>
                    </TiltParallaxCard>
                  </div>
                </section>
              )}

              {matchesFilter('image accordion pantheon') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 flex flex-col justify-between gap-4 ${cardCls}`}>
                  <div>
                    <h2 className="font-grotesk text-xl font-extrabold">
                      5. Pantheon Artwork Image Accordion
                    </h2>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Hover or click any panel to expand full Deity art and PWR stats.
                    </p>
                  </div>
                  <ImageAccordion />
                </section>
              )}
            </div>
          </div>
        )}

        {/* SECTION B: CANVAS, SHADERS, SPIRAL, BEFORE/AFTER, DITHER & PARTICLE PORTRAIT */}
        {showCanvas && (
          <div className="space-y-6">
            {/* Full-width Dither Explosion + Multi-Shape Particle Portrait */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {matchesFilter('dither explosion canvas pixel') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-4 ${cardCls}`}>
                  <div>
                    <h2 className="font-grotesk text-xl font-extrabold">
                      6. Click-Anywhere Pixel Dither Explosion
                    </h2>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Click rapidly across the canvas below to launch crisp grid-snapped particle bursts.
                    </p>
                  </div>
                  <InteractiveDitherCanvas />
                </section>
              )}

              {matchesFilter('particle portrait canvas constellation') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-4 ${cardCls}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-grotesk text-xl font-extrabold">
                        7. Interactive Particle Portrait
                      </h2>
                      <p className={`text-xs mt-0.5 ${mutedText}`}>
                        Repels cursor physics and morphs smoothly between shapes.
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {(['swords', 'crown', 'shield'] as const).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => setParticleShape(sh)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase cursor-pointer ${
                            particleShape === sh ? 'bg-[#32E6C5] text-[#0B1210]' : recessedCls + ' border'
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setParticleBurst((b) => b + 1)}
                        className="px-2.5 py-1 rounded-lg bg-[#241C0E] text-[#E8A838] text-[10px] font-bold cursor-pointer"
                      >
                        Scatter
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-center">
                    <ParticlePortrait
                      width={420}
                      height={190}
                      shape={particleShape}
                      burstSignal={particleBurst}
                      className="w-full max-w-[420px] rounded-2xl border border-[#252D2B] bg-[#0B100F]"
                    />
                  </div>
                </section>
              )}
            </div>

            {/* Spiral Gallery + Liquid Distortion + Venom Button + Checkmate + ASCII */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {matchesFilter('spiral gallery orbit') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-4 ${cardCls}`}>
                  <div>
                    <h2 className="font-grotesk text-xl font-extrabold">
                      8. Unclipped Spiral Orbital Gallery
                    </h2>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Switch between 10 Games and Mythic Deities, adjust speed, or hover to pause.
                    </p>
                  </div>
                  <SpiralGallery
                    onSelectGame={(id) =>
                      pushToast({ tone: 'mint', title: GAME_METADATA[id].name, fixHint: 'Selected from Spiral Gallery.' })
                    }
                  />
                </section>
              )}

              {matchesFilter('liquid distortion venom checkmate ascii odometer decode') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-5 ${cardCls}`}>
                  <h2 className="font-grotesk text-xl font-extrabold">
                    9. Liquid Shader · Venom · Checkmate Draw · Odometer · TextDecode
                  </h2>

                  {/* Liquid Distortion */}
                  <div className={`rounded-2xl border p-4 space-y-3 ${recessedCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold">Liquid Distortion ({liquidStrength}px warp)</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={36}
                          value={liquidStrength}
                          onChange={(e) => setLiquidStrength(Number(e.target.value))}
                          className="w-24 accent-[#32E6C5] cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setLiquidContinuous((c) => !c)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            liquidContinuous ? 'bg-[#32E6C5] text-[#0B1210]' : 'bg-white/10'
                          }`}
                        >
                          {liquidContinuous ? 'Always On' : 'Hover Only'}
                        </button>
                      </div>
                    </div>
                    <LiquidDistortionBox
                      intensity={liquidStrength}
                      alwaysOn={liquidContinuous}
                      className="rounded-xl border border-[#32E6C5]/40 bg-[#102320] p-3 flex items-center gap-3 cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                        <GodArt card={GOD_CARDS[1]} />
                      </div>
                      <div>
                        <div className="font-grotesk text-sm font-black text-[#32E6C5]">
                          Mythic SVG Turbulence Ripple
                        </div>
                        <div className="text-[11px] text-[#B7C2BF]">
                          feTurbulence + feDisplacementMap shader filter
                        </div>
                      </div>
                    </LiquidDistortionBox>
                  </div>

                  {/* Venom + Checkmate Draw + Avatar Fan */}
                  <div className="flex flex-wrap items-center gap-4">
                    <VenomButton
                      onClick={() => {
                        sound.click();
                        pushToast({ tone: 'mint', title: 'Venom Gooey CTA Triggered!' });
                      }}
                      className="px-5 py-3 rounded-[14px] bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                    >
                      <Zap className="w-4 h-4 fill-current" /> Venom CTA
                    </VenomButton>

                    <button
                      type="button"
                      onClick={() => {
                        const order: ('#32E6C5' | '#E8A838' | '#F26457')[] = ['#32E6C5', '#E8A838', '#F26457'];
                        setCheckmateColor(order[(order.indexOf(checkmateColor) + 1) % order.length]);
                        setCheckmateKey((k) => k + 1);
                      }}
                      className={`px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-bold cursor-pointer ${recessedCls}`}
                    >
                      <CheckmateDrawSvg key={checkmateKey} className="w-7 h-7" color={checkmateColor} />
                      <span>Replay Checkmate</span>
                    </button>

                    <AvatarFanOut
                      items={[
                        { id: '1', label: 'You', badge: 'Y', tone: 'mint' },
                        { id: '2', label: 'AtlasBot', badge: 'A', tone: 'amber' },
                        { id: '3', label: 'Cosmic', badge: 'C', tone: 'violet' },
                        { id: '4', label: 'Elemental', badge: 'E', tone: 'sky' },
                      ]}
                    />
                  </div>

                  {/* Odometer + Custom TextDecode */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${recessedCls}`}>
                      <OdometerNumber value={odometerVal} className="text-base font-black text-[#32E6C5]" />
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.odometerDing();
                          setOdometerVal((v) => v + 1);
                        }}
                        className="px-2 py-0.5 rounded bg-[#32E6C5]/20 text-[#32E6C5] cursor-pointer"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.odometerDing();
                          setOdometerVal((v) => v * 2);
                        }}
                        className="px-2 py-0.5 rounded bg-[#E8A838]/20 text-[#E8A838] cursor-pointer"
                      >
                        ×2
                      </button>
                    </div>

                    <input
                      type="text"
                      value={decodeInput}
                      maxLength={22}
                      onChange={(e) => setDecodeInput(e.target.value.toUpperCase())}
                      className={`w-40 rounded-xl border px-2.5 py-1.5 text-xs font-mono ${recessedCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => setDecodeKey((k) => k + 1)}
                      className="px-3 py-1.5 rounded-xl bg-[#102320] border border-[#246E61] text-[#32E6C5] text-xs font-bold cursor-pointer"
                    >
                      <TextDecode text={decodeInput || 'TWORIVALS'} triggerKey={decodeKey} />
                    </button>
                  </div>
                </section>
              )}
            </div>

            {/* Before/After Hero Split + Multi-Mode ASCII + Swipe Action & Delete Collapse */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {matchesFilter('before after hero dark light split ascii') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-4 ${cardCls}`}>
                  <h2 className="font-grotesk text-xl font-extrabold">
                    10. Before / After Split Compare &amp; ASCII Telemetry
                  </h2>
                  <BeforeAfterCompare />
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-bold text-[#32E6C5]">ASCII Mode:</span>
                    <div className="flex gap-1.5">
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
                </section>
              )}

              {matchesFilter('swipe action delete collapse toast stack skeleton empty') && (
                <section className={`rounded-[24px] border p-6 sm:p-8 space-y-4 ${cardCls}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-grotesk text-xl font-extrabold">
                      11. Swipe Action · Delete Collapse · Toast Stack
                    </h2>
                    <div className="flex gap-1.5 text-[11px] font-mono">
                      <span className="text-[#32E6C5]">✓ {swipeStats.accepted}</span>
                      <span className="text-[#F26457]">✕ {swipeStats.banned}</span>
                    </div>
                  </div>

                  <SwipeActionCard
                    onSwipeAction={(d) => {
                      setSwipeStats((s) => ({
                        accepted: s.accepted + (d === 'accept' ? 1 : 0),
                        banned: s.banned + (d === 'ban' ? 1 : 0),
                      }));
                      pushToast({
                        tone: d === 'accept' ? 'mint' : 'danger',
                        title: d === 'accept' ? 'Swiped Right: Accepted!' : 'Swiped Left: Banned!',
                      });
                    }}
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        pushToast({
                          tone: 'mint',
                          title: 'Toast Stacked!',
                          fixHint: 'Swipe notification sideways or click ×.',
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer"
                    >
                      + Toast
                    </button>
                    <button
                      type="button"
                      onClick={clearToasts}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${recessedCls}`}
                    >
                      Clear Toasts
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSkeleton((s) => !s)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${recessedCls}`}
                    >
                      {showSkeleton ? 'Show List' : 'Skeleton'}
                    </button>
                  </div>

                  {showSkeleton ? (
                    <SkeletonCard />
                  ) : (
                    <div className="space-y-2">
                      <AnimatePresence initial={false}>
                        {collapseRows.map((row) => (
                          <motion.div
                            key={row.id}
                            layout
                            drag="x"
                            dragConstraints={{ left: -120, right: 120 }}
                            onDragEnd={(_, info) => {
                              if (Math.abs(info.offset.x) > 70) {
                                setCollapseRows((r) => r.filter((x) => x.id !== row.id));
                              }
                            }}
                            exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
                            className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between cursor-grab ${recessedCls}`}
                          >
                            <div>
                              <div className="text-xs font-bold">{row.title}</div>
                              <div className={`text-[10px] ${mutedText}`}>{row.meta}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setCollapseRows((r) => r.filter((x) => x.id !== row.id))}
                              className="p-1.5 rounded-lg text-[#F26457] hover:bg-[#F26457]/15 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {collapseRows.length === 0 && (
                        <EmptyStateTeach
                          icon={<Sparkles className="w-5 h-5" />}
                          title="Empty State Teaches"
                          hint="All telemetry items were collapsed. Click below to repopulate."
                          actionLabel="Restore Demo Rows"
                          onAction={() =>
                            setCollapseRows([
                              { id: `r-${Date.now()}`, title: 'Restored Clash Row', meta: 'Delete Collapse ready' },
                            ])
                          }
                        />
                      )}
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        )}

        {/* SECTION C: COMPLETE UI/UX & APP NAVIGATION SANDBOX */}
        {showUx && matchesFilter('ux navigation scroll pill drawer swipe back hold shortcut error label disabled destructive') && (
          <section className={`rounded-[24px] border p-6 sm:p-8 space-y-6 ${cardCls}`}>
            <div>
              <h2 className="font-grotesk text-2xl font-extrabold">
                Complete UI/UX &amp; App Navigation Sandbox
              </h2>
              <p className={`text-xs mt-1 ${mutedText}`}>
                Test every navigation &amp; ergonomic interaction: Main Button Same Spot, Labels Above Inputs, Error Explains Fix, Explain Disabled Button, Separate Destructive Actions, Shrink on Scroll, Collapsing Title, Grows into Menu, Push-Over Drawer, Hold Shortcut, and Swipe Back Preserving Scroll.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Main Button Same Spot + Progress */}
              <div className={`rounded-[18px] border p-5 flex flex-col justify-between gap-4 ${recessedCls}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#32E6C5]">Main Button Same Spot + Show Progress</span>
                    <span className="font-mono">{wizardStep} / 3</span>
                  </div>
                  <div className="h-2 rounded-full bg-black/25 overflow-hidden">
                    <motion.div
                      animate={{ width: `${(wizardStep / 3) * 100}%` }}
                      className="h-full bg-[#32E6C5]"
                    />
                  </div>
                  <p className="text-xs leading-relaxed pt-2 min-h-[48px]">
                    {wizardStep === 1 && 'Step 1: Choose Bo1, Bo3, or Bo5 series format.'}
                    {wizardStep === 2 && 'Step 2: Invite a friend or face AtlasBot.'}
                    {wizardStep === 3 && 'Step 3: Lock your opening move — notice the CTA stayed in the exact bottom-right coordinates!'}
                  </p>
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
                    className="px-4 py-2 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold cursor-pointer min-w-[130px]"
                  >
                    {wizardStep < 3 ? 'Continue →' : 'Restart Flow'}
                  </button>
                </div>
              </div>

              {/* Labels Above Input + Error Explains Fix + Explain Disabled + Separate Destructive */}
              <div className={`rounded-[18px] border p-5 space-y-4 ${recessedCls}`}>
                <div>
                  <label htmlFor="studio-room-inp" className="block text-xs font-bold mb-1.5">
                    6-Character Invite Code (Label Above Input)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="studio-room-inp"
                      value={sandboxRoomInput}
                      maxLength={6}
                      onChange={(e) => setSandboxRoomInput(e.target.value)}
                      className={`flex-1 rounded-xl border px-3 py-2 text-sm font-mono uppercase tracking-widest ${cardCls} ${
                        sandboxError ? 'border-[#F26457]' : 'border-[#32E6C5]'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={Boolean(sandboxError)}
                      onClick={() => pushToast({ tone: 'mint', title: `Joined ${cleanSandboxCode}` })}
                      className="px-4 py-2 rounded-xl bg-[#32E6C5] disabled:opacity-40 text-[#0B1210] text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed"
                    >
                      Join
                    </button>
                  </div>
                  {sandboxError ? (
                    <p className="mt-1.5 text-[11px] text-[#F26457] flex items-center gap-1">
                      <Info className="w-3 h-3 shrink-0" /> {sandboxError}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-[#32E6C5]">✓ Valid 6-character code — Join enabled!</p>
                  )}
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                  <HoldForShortcutButton
                    onTap={() => pushToast({ tone: 'info', title: 'Tapped — Hold 0.55s for Bot Shortcut!' })}
                    onHold={() => pushToast({ tone: 'amber', title: 'Hold Shortcut Fired!' })}
                    className="px-3.5 py-2 rounded-xl bg-[#241C0E] border border-[#E8A838]/55 text-[#E8A838] text-xs font-bold cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" /> Hold 0.5s Shortcut
                  </HoldForShortcutButton>

                  {resignConfirm ? (
                    <button
                      type="button"
                      onClick={() => {
                        setResignConfirm(false);
                        pushToast({ tone: 'danger', title: 'Destructive action confirmed safely' });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#F26457] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Confirm Resign
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setResignConfirm(true)}
                      className="px-3.5 py-2 rounded-xl bg-[#251312] border border-[#F26457]/55 text-[#F26457] text-xs font-bold cursor-pointer"
                    >
                      Resign (Separated)
                    </button>
                  )}
                </div>
              </div>

              {/* Shrinks on Scroll + Collapsing Title */}
              <div className={`rounded-[18px] border overflow-hidden ${recessedCls}`}>
                <div
                  onScroll={(e) => setMiniScrollTop(e.currentTarget.scrollTop)}
                  className="h-44 overflow-y-auto relative"
                >
                  <div
                    className={`sticky top-0 z-10 px-4 flex items-center justify-between backdrop-blur-md border-b border-white/10 transition-all ${
                      miniScrollTop > 20 ? 'h-9 bg-[#0D1110]/90 text-[#32E6C5]' : 'h-12 bg-[#141918]/80 text-[#F3F6F5]'
                    }`}
                  >
                    <span className="font-grotesk font-extrabold text-xs">
                      {miniScrollTop > 20 ? 'Collapsed Title · Scrolling' : 'Shrinks on Scroll Header'}
                    </span>
                    <span className="font-mono text-[10px] text-[#E8A838]">y:{Math.round(miniScrollTop)}</span>
                  </div>
                  <div className="p-4 space-y-2 text-xs text-[#8C9895]">
                    <p className="font-bold text-[#F3F6F5]">Scroll inside this mini viewport ↓</p>
                    <p>1. Sticky header height shrinks smoothly from 48px → 36px.</p>
                    <p>2. Full heading collapses cleanly into a compact status title.</p>
                    <p>3. Clash of Pantheons · 54 Mythic Deities &amp; 14 Relics.</p>
                    <p>4. Blitz Chess 2+1 · 0x88 Alpha-Beta Engine.</p>
                    <p>5. Scroll back up to expand title again.</p>
                  </div>
                </div>
              </div>

              {/* Grows into Menu + Push-Over Drawer + Swipe Back Preserving Scroll */}
              <div className={`rounded-[18px] border p-5 space-y-3 overflow-hidden ${recessedCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <motion.div layout className="inline-flex items-center rounded-xl bg-[#102320] border border-[#246E61] p-1">
                    <button
                      type="button"
                      onClick={() => setMenuMorphOpen((m) => !m)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#32E6C5] cursor-pointer"
                    >
                      {menuMorphOpen ? 'Close ×' : '+ Grow Menu'}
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
                          <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-bold">Lab</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>

                  <button
                    type="button"
                    onClick={() => setSandboxDrawerOpen((o) => !o)}
                    className="px-2.5 py-1 rounded-xl bg-[#241C0E] border border-[#E8A838]/50 text-[11px] font-bold text-[#E8A838] cursor-pointer"
                  >
                    {sandboxDrawerOpen ? 'Close Drawer' : 'Push-Over Drawer'}
                  </button>
                </div>

                <div className="relative h-16 rounded-xl border border-white/10 bg-[#0B100F] overflow-hidden flex">
                  <AnimatePresence>
                    {sandboxDrawerOpen && (
                      <motion.div
                        initial={{ x: '-100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '-100%' }}
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className="w-24 h-full bg-[#102320] border-r border-[#32E6C5]/40 p-2 text-[10px] font-bold text-[#32E6C5] flex items-center shrink-0"
                      >
                        Nav Drawer
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <motion.div
                    animate={{ x: sandboxDrawerOpen ? 8 : 0 }}
                    className="flex-1 p-2.5 text-[11px] text-[#8C9895] flex items-center"
                  >
                    Content shifts smoothly instead of being covered.
                  </motion.div>
                </div>

                <div className="flex items-center gap-1 flex-wrap text-[10px] font-mono">
                  {navStack.map((item, idx) => (
                    <span key={item.label} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
                      <span>{item.label}@{item.scroll}px</span>
                      {idx < navStack.length - 1 && <ChevronRight className="w-2.5 h-2.5 text-[#8C9895]" />}
                    </span>
                  ))}
                  {navStack.length === 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNavStack([
                          { label: 'Lobby', scroll: 480 },
                          { label: 'Draft Pool', scroll: 220 },
                          { label: 'Clash #R7', scroll: 90 },
                        ])
                      }
                      className="text-[#32E6C5] underline ml-1 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <motion.div
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.35}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 55 && navStack.length > 1) {
                      const prev = navStack[navStack.length - 2];
                      setNavStack((s) => s.slice(0, -1));
                      pushToast({
                        tone: 'mint',
                        title: `Swiped back to ${prev.label}`,
                        fixHint: `Restored scrollY = ${prev.scroll}px`,
                      });
                    }
                  }}
                  className="rounded-xl bg-[#141918] border border-[#252D2B] px-3 py-2 text-xs font-bold text-[#F3F6F5] cursor-grab text-center"
                >
                  Swipe Right Here → Pop View &amp; Restore Scroll
                </motion.div>
              </div>
            </div>
          </section>
        )}
      </motion.main>

      {/* FLOATING BOTTOM SEARCH & PROGRESS PILL */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,460px)]">
        <div
          className={`rounded-full border px-3.5 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.6)] backdrop-blur-md flex items-center gap-2 ${cardCls}`}
        >
          <Search className="w-4 h-4 text-[#32E6C5] shrink-0" />
          <input
            ref={searchRef}
            type="text"
            aria-label="Filter Motion & UX toys"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter toys (/) — carousel, dither, exploded, swipe..."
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
            {scrollPct}%
          </span>
          {scrolled && (
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Scroll to top"
              className={`p-1 rounded-full border text-[#32E6C5] cursor-pointer ${recessedCls}`}
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
