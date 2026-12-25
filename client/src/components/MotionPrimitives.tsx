import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion';
import { GOD_CARDS, GameId } from '@tworivals/shared';
import { GameSvgIcon } from './GameSvgIcon';
import { GameBackdropArt } from './GameBackdropArt';
import { CLASS_META, GodArt } from './games/CardArt';
import { GAME_ORDER, GAME_THEMES } from '../lib/gameThemes';

/* =========================================================================
 * 1. NUMBER ODOMETER (Smooth rolling numeral ticker)
 * ========================================================================= */
export function OdometerNumber({
  value,
  className = '',
}: {
  value: number | string;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const str = String(value);

  if (reducedMotion) {
    return <span className={`tabular-nums ${className}`}>{str}</span>;
  }

  return (
    <span className={`inline-flex items-baseline overflow-hidden tabular-nums ${className}`}>
      {str.split('').map((ch, idx) => (
        <span key={`${idx}-${ch.length}`} className="relative inline-block overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${idx}-${ch}`}
              initial={{ y: '85%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              exit={{ y: '-85%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }}
              className="inline-block will-change-transform"
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

/* =========================================================================
 * 2. TEXT DECODE (Cybernetic scramble resolve on mount or hover)
 * ========================================================================= */
const DECODE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#@&*+-';

export function TextDecode({
  text,
  triggerKey,
  hoverScramble = false,
  className = '',
}: {
  text: string;
  triggerKey?: string | number;
  hoverScramble?: boolean;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(text);
  const rafRef = useRef<number | null>(null);

  const runDecode = useCallback(() => {
    if (reducedMotion) {
      setDisplay(text);
      return;
    }
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    let step = 0;
    const totalSteps = Math.max(10, Math.min(22, text.length));

    const tick = () => {
      step += 0.55;
      const resolvedCount = Math.floor((step / totalSteps) * text.length);
      let next = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || i < resolvedCount) {
          next += ch;
        } else {
          next += DECODE_GLYPHS[Math.floor(Math.random() * DECODE_GLYPHS.length)];
        }
      }
      setDisplay(next);
      if (resolvedCount < text.length) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [text, reducedMotion]);

  useEffect(() => {
    runDecode();
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [runDecode, triggerKey]);

  return (
    <span
      onMouseEnter={hoverScramble ? runDecode : undefined}
      className={className}
    >
      {display}
    </span>
  );
}

/* =========================================================================
 * 3. VENOM BUTTON (Pointer-reactive gooey magnetic hover CTA)
 * ========================================================================= */
export function VenomButton({
  children,
  onClick,
  disabled,
  className = '',
  title,
  type = 'button',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  type?: 'button' | 'submit' | 'reset';
}) {
  const reducedMotion = useReducedMotion();
  const filterId = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState(false);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });

  return (
    <div
      className="relative inline-flex group"
      onPointerMove={(e) => {
        if (reducedMotion || disabled) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setCursor({ x: nx * 18, y: ny * 12 });
      }}
      onPointerLeave={() => {
        setHovered(false);
        setCursor({ x: 0, y: 0 });
      }}
    >
      {!reducedMotion && (
        <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
          <defs>
            <filter id={`venom-${filterId}`}>
              <feGaussianBlur in="SourceGraphic" stdDeviation="6.5" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -9"
                result="goo"
              />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
          </defs>
        </svg>
      )}
      {!reducedMotion && !disabled && (
        <div
          aria-hidden="true"
          style={{ filter: `url(#venom-${filterId})` }}
          className="pointer-events-none absolute -inset-2 opacity-75 transition-opacity duration-200 group-hover:opacity-100"
        >
          <motion.span
            animate={
              hovered
                ? { x: cursor.x - 10, y: cursor.y - 5, scale: 1.25 }
                : { x: 0, y: 0, scale: 0.65 }
            }
            transition={{ type: 'spring', stiffness: 280, damping: 16 }}
            className="absolute left-3 top-2 w-7 h-7 rounded-full bg-[#32E6C5]/55"
          />
          <motion.span
            animate={
              hovered
                ? { x: cursor.x + 12, y: cursor.y + 5, scale: 1.3 }
                : { x: 0, y: 0, scale: 0.65 }
            }
            transition={{ type: 'spring', stiffness: 250, damping: 16 }}
            className="absolute right-4 bottom-2 w-8 h-8 rounded-full bg-[#6FF5DC]/50"
          />
          <motion.span
            animate={
              hovered
                ? { x: cursor.x * 1.4, y: cursor.y * 1.4, scale: 1.15 }
                : { x: 0, y: 0, scale: 0.5 }
            }
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#E8A838]/35"
          />
        </div>
      )}
      <motion.button
        type={type}
        disabled={disabled}
        title={title}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        whileHover={!disabled && !reducedMotion ? { scale: 1.03, y: -2 } : undefined}
        whileTap={!disabled && !reducedMotion ? { scale: 0.96 } : undefined}
        className={`relative z-10 ${className}`}
      >
        {children}
      </motion.button>
    </div>
  );
}

/* =========================================================================
 * 4. 3D PARALLAX + DRAG-LIFT CARD
 * ========================================================================= */
export function TiltParallaxCard({
  children,
  className = '',
  draggable = false,
  intensity = 10,
}: {
  children: React.ReactNode;
  className?: string;
  draggable?: boolean;
  intensity?: number;
}) {
  const reducedMotion = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [intensity, -intensity]), {
    stiffness: 280,
    damping: 22,
  });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-intensity, intensity]), {
    stiffness: 280,
    damping: 22,
  });

  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      drag={draggable}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.28}
      whileDrag={{ scale: 1.06, zIndex: 30, rotate: -1.5 }}
      whileHover={{ y: -5, scale: 1.015 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      style={{
        perspective: 900,
        rotateX: rx,
        rotateY: ry,
        transformStyle: 'preserve-3d',
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - rect.left) / rect.width - 0.5);
        my.set((e.clientY - rect.top) / rect.height - 0.5);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={`will-change-transform ${className}`}
    >
      {children}
    </motion.div>
  );
}

/* =========================================================================
 * 5. AVATAR FAN-OUT (Roster/Matchup badges fan outward on hover)
 * ========================================================================= */
export function AvatarFanOut({
  items,
}: {
  items: { id: string; label: string; badge: string; tone?: 'mint' | 'amber' | 'sky' | 'violet' | 'danger' }[];
}) {
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  const toneBg = (t?: string) =>
    t === 'amber'
      ? 'bg-[#241C0E] border-[#E8A838] text-[#E8A838]'
      : t === 'sky'
        ? 'bg-[#0F202B] border-[#38BDF8] text-[#38BDF8]'
        : t === 'violet'
          ? 'bg-[#1F142D] border-[#C084FC] text-[#C084FC]'
          : t === 'danger'
            ? 'bg-[#251312] border-[#F26457] text-[#F26457]'
            : 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]';

  return (
    <div
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={() => setOpen((o) => !o)}
      className="inline-flex items-center cursor-pointer select-none py-1"
      title="Hover or tap to fan out roster"
    >
      {items.map((item, idx) => {
        const mid = (items.length - 1) / 2;
        const offset = idx - mid;
        return (
          <motion.div
            key={item.id}
            animate={
              reducedMotion
                ? undefined
                : {
                    x: open ? offset * 14 : idx * -10,
                    y: open ? Math.abs(offset) * 2.5 : 0,
                    rotate: open ? offset * 9 : (idx % 2 === 0 ? -3 : 3),
                    scale: open ? 1.1 : 1,
                  }
            }
            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
            className={`relative w-8 h-8 rounded-full border-2 ${toneBg(
              item.tone
            )} flex items-center justify-center text-xs font-extrabold shadow-md`}
            style={{ zIndex: open ? 10 + idx : items.length - idx }}
            title={item.label}
          >
            {item.badge}
          </motion.div>
        );
      })}
    </div>
  );
}

/* =========================================================================
 * 6. CHECKMATE DRAW SVG (Animated SVG stroke drawing crown / checkmate)
 * ========================================================================= */
export function CheckmateDrawSvg({
  className = 'w-12 h-12',
  color = '#32E6C5',
}: {
  className?: string;
  color?: string;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <motion.path
        d="M12 46 L16 22 L27 33 L32 14 L37 33 L48 22 L52 46 Z"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reducedMotion ? undefined : { pathLength: 0, opacity: 0.3 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d="M14 52 L50 52"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
        initial={reducedMotion ? undefined : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.5, delay: 0.45, ease: 'easeOut' }}
      />
      <motion.circle
        cx="32"
        cy="12"
        r="2.8"
        fill="#E8A838"
        initial={reducedMotion ? undefined : { scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 450, damping: 16, delay: 0.7 }}
      />
    </svg>
  );
}

/* =========================================================================
 * 7. EXPLODED VIEW (4-Layer Clash Deity Card + Slider + Deity Selector)
 * ========================================================================= */
export function ExplodedDeityCard() {
  const [spread, setSpread] = useState(85);
  const [cardIdx, setCardIdx] = useState(0);
  const sampleDeities = GOD_CARDS.slice(0, 4);
  const sampleCard = sampleDeities[cardIdx] ?? GOD_CARDS[0];
  const reducedMotion = useReducedMotion();
  const f = spread / 100;

  const layers = [
    { name: 'Layer 1 · Holographic Aura', border: 'border-[#E8A838]/70', bg: 'bg-[#241C0E]/75', tag: 'TITAN FOIL' },
    { name: 'Layer 2 · Class Chassis', border: 'border-[#32E6C5]/75', bg: 'bg-[#102320]/85', tag: sampleCard.godClass.toUpperCase() },
    { name: 'Layer 3 · Deity Portrait', border: 'border-white/30', bg: 'bg-[#141918]/95', tag: sampleCard.name.toUpperCase() },
    { name: 'Layer 4 · Stat Telemetry', border: 'border-[#38BDF8]/70', bg: 'bg-[#0F202B]/90', tag: `PWR ${sampleCard.pwr}` },
  ];

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="flex gap-1.5 flex-wrap justify-center relative z-20">
        {sampleDeities.map((c, idx) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCardIdx(idx)}
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer transition-colors ${
              cardIdx === idx
                ? 'bg-[#32E6C5] border-[#32E6C5] text-[#0B1210]'
                : 'bg-[#141918] border-[#252D2B] text-[#8C9895] hover:text-[#F3F6F5]'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="w-full h-[330px] flex items-center justify-center overflow-visible py-4">
        <div
          onClick={() => setSpread((s) => (s > 30 ? 0 : 90))}
          className="relative w-48 h-60 cursor-pointer select-none"
          style={{ perspective: 1000 }}
          title="Click card or drag slider below to adjust layer explosion"
        >
          {layers.map((layer, idx) => (
            <motion.div
              key={layer.name}
              animate={
                reducedMotion
                  ? undefined
                  : {
                      rotateX: f * 34,
                      rotateZ: f * -14,
                      y: (26 - idx * 22) * f,
                      x: (idx * 14 - 20) * f,
                      scale: 1 - 0.08 * f,
                    }
              }
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              className={`absolute inset-0 rounded-[18px] border-2 ${layer.border} ${layer.bg} p-3 shadow-2xl flex flex-col justify-between overflow-hidden`}
            >
              <div className="flex items-center justify-between text-[9px] font-mono font-bold text-[#DCE5E2]">
                <span className="truncate">{layer.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-black/45 text-[#32E6C5] shrink-0">
                  {layer.tag}
                </span>
              </div>

              {idx === 2 && (
                <div className="flex-1 flex flex-col items-center justify-center gap-1.5">
                  <div className="w-24 h-24 rounded-xl overflow-hidden border border-white/15">
                    <GodArt card={sampleCard} />
                  </div>
                </div>
              )}

              {idx === 3 && (
                <div className="grid grid-cols-4 gap-1 text-[9px] font-mono font-bold text-center pt-1">
                  <span className="rounded bg-black/40 py-1 text-[#F26457]">A {sampleCard.atk}</span>
                  <span className="rounded bg-black/40 py-1 text-[#38BDF8]">D {sampleCard.def}</span>
                  <span className="rounded bg-black/40 py-1 text-[#C084FC]">I {sampleCard.int}</span>
                  <span className="rounded bg-black/40 py-1 text-[#32E6C5]">P {sampleCard.pwr}</span>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2.5 w-full max-w-[240px] relative z-20">
        <span className="text-[10px] font-mono text-[#8C9895]">Spread</span>
        <input
          type="range"
          min={0}
          max={100}
          value={spread}
          onChange={(e) => setSpread(Number(e.target.value))}
          aria-label="Adjust exploded card layer spread"
          className="flex-1 accent-[#32E6C5] cursor-pointer"
        />
        <span className="text-[10px] font-mono text-[#32E6C5] w-8 text-right">{spread}%</span>
      </div>
    </div>
  );
}

/* =========================================================================
 * 8. BEFORE / AFTER HERO COMPARE (Dark vs Light Split Slider)
 * ========================================================================= */
export function BeforeAfterCompare() {
  const [splitPct, setSplitPct] = useState(52);

  return (
    <div className="space-y-2.5">
      <div className="relative h-56 sm:h-64 w-full rounded-[20px] overflow-hidden border border-[#252D2B] select-none">
        {/* AFTER (Right / Light Theme Arena) */}
        <div className="absolute inset-0 bg-[#F4F7F6] text-[#0D1110] p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-[#E2F7F2] border border-[#149A80]/40 text-xs font-bold text-[#0F6E5C]">
              Light Mode · Daylight Theme
            </span>
            <span className="font-mono text-xs font-bold text-[#4B5B57]">Contrast 12.6:1</span>
          </div>
          <div>
            <h4 className="font-grotesk text-2xl sm:text-3xl font-black text-[#0D1110]">
              TwoRivals Daylight Surface
            </h4>
            <p className="text-xs sm:text-sm text-[#4B5B57] mt-1">
              Clean daylight palette with #0F6E5C accents and crisp accessible surface borders.
            </p>
          </div>
          <div className="flex gap-2">
            <span className="px-3.5 py-1.5 rounded-xl bg-[#0F9D83] text-white text-xs font-extrabold">
              Primary Action
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-[#0D1110] text-xs font-bold">
              Secondary
            </span>
          </div>
        </div>

        {/* BEFORE (Left / Dark Obsidian Arena clipped by splitPct) */}
        <div
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          className="absolute inset-0 bg-[#0D1110] text-[#F3F6F5] p-6 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-[#102320] border border-[#246E61] text-xs font-bold text-[#32E6C5]">
              Obsidian Dark · Arena Default
            </span>
            <span className="font-mono text-xs font-bold text-[#8C9895]">Contrast 13.8:1</span>
          </div>
          <div>
            <h4 className="font-grotesk text-2xl sm:text-3xl font-black text-[#F3F6F5]">
              TwoRivals Obsidian Arena
            </h4>
            <p className="text-xs sm:text-sm text-[#8C9895] mt-1">
              Low-glare competition canvas with #32E6C5 mint telemetry and #E8A838 rival highlights.
            </p>
          </div>
          <div className="flex gap-2">
            <span className="px-3.5 py-1.5 rounded-xl bg-[#32E6C5] text-[#0B1210] text-xs font-extrabold">
              Primary Action
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-[#141918] border border-[#252D2B] text-[#F3F6F5] text-xs font-bold">
              Secondary
            </span>
          </div>
        </div>

        {/* Vertical Divider Line + Knob */}
        <div
          style={{ left: `${splitPct}%` }}
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#32E6C5] shadow-[0_0_14px_#32E6C5]"
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#0D1110] border-2 border-[#32E6C5] text-[#32E6C5] flex items-center justify-center text-xs font-black shadow-lg">
            ↔
          </div>
        </div>

        <input
          type="range"
          min={8}
          max={92}
          value={splitPct}
          onChange={(e) => setSplitPct(Number(e.target.value))}
          aria-label="Drag to compare dark and light themes"
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
        />
      </div>
    </div>
  );
}

/* =========================================================================
 * 9. LIQUID DISTORTION BOX (SVG feTurbulence + feDisplacementMap)
 * ========================================================================= */
export function LiquidDistortionBox({
  children,
  className = '',
  intensity = 11,
  alwaysOn = false,
}: {
  children: React.ReactNode;
  className?: string;
  intensity?: number;
  alwaysOn?: boolean;
}) {
  const filterId = useId().replace(/:/g, '');
  const [active, setActive] = useState(false);
  const reducedMotion = useReducedMotion();
  const enabled = !reducedMotion && (alwaysOn || active);

  return (
    <div
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      className={`relative ${className}`}
    >
      {!reducedMotion && (
        <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
          <defs>
            <filter id={`liq-${filterId}`}>
              <feTurbulence
                type="fractalNoise"
                baseFrequency={enabled ? '0.025 0.05' : '0.001 0.001'}
                numOctaves="2"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale={enabled ? intensity : 0}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}
      <div
        style={enabled ? { filter: `url(#liq-${filterId})` } : undefined}
        className="transition-transform duration-300"
      >
        {children}
      </div>
    </div>
  );
}

/* =========================================================================
 * 10. SPIRAL GALLERY (Interactive Deities & Games Orbital Ring)
 * ========================================================================= */
export function SpiralGallery({
  onSelectGame,
}: {
  onSelectGame?: (id: GameId) => void;
}) {
  const [angleOffset, setAngleOffset] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<0.6 | 1.6>(0.6);
  const [hoveredId, setHoveredId] = useState<GameId>('chess');
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion || paused) return;
    const id = window.setInterval(() => {
      setAngleOffset((a) => (a + speed) % 360);
    }, 32);
    return () => window.clearInterval(id);
  }, [reducedMotion, paused, speed]);

  const activeTheme = GAME_THEMES[hoveredId];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative h-[340px] w-full flex flex-col items-center justify-between p-4 overflow-hidden rounded-[20px] bg-[#101413] border border-[#222A28]"
    >
      <div className="w-full flex items-center justify-between z-20 text-[10px] font-mono">
        <span className="px-2.5 py-1 rounded bg-[#141918] border border-white/10 font-bold text-[#32E6C5]">
          All 10 Games Orbit
        </span>
        <button
          type="button"
          onClick={() => setSpeed((s) => (s < 1 ? 1.6 : 0.6))}
          className="px-2.5 py-1 rounded bg-[#241C0E] text-[#E8A838] font-bold cursor-pointer"
        >
          {speed > 1 ? 'Warp Speed' : 'Normal Speed'}
        </button>
      </div>

      <div className="relative flex-1 w-full flex items-center justify-center">
        <div className="text-center pointer-events-none z-10 px-4">
          <div
            className="text-[10px] font-mono font-bold uppercase tracking-widest"
            style={{ color: activeTheme.hex }}
          >
            {activeTheme.modeBadge}
          </div>
          <div className="font-grotesk text-xl font-black tracking-tight text-white">
            {activeTheme.name}
          </div>
          <div className="text-[11px] text-[#8C9895]">
            {paused ? 'Click icon to launch' : 'Hover any game'}
          </div>
        </div>

        {GAME_ORDER.map((gameId, idx) => {
          const theme = GAME_THEMES[gameId];
          const theta = (idx / GAME_ORDER.length) * Math.PI * 2 + (angleOffset * Math.PI) / 180;
          const radiusX = 128 + (idx % 2) * 18;
          const radiusY = 74 + (idx % 2) * 12;
          const x = Math.cos(theta) * radiusX;
          const y = Math.sin(theta) * radiusY;
          const scale = 0.8 + ((Math.sin(theta) + 1) / 2) * 0.34;
          const opacity = 0.55 + ((Math.sin(theta) + 1) / 2) * 0.45;
          const isFocused = hoveredId === gameId;

          return (
            <button
              key={gameId}
              type="button"
              onMouseEnter={() => setHoveredId(gameId)}
              onFocus={() => setHoveredId(gameId)}
              onClick={() => onSelectGame?.(gameId)}
              style={{
                transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`,
                opacity,
                zIndex: Math.round(scale * 10),
                borderColor: isFocused ? theme.hex : undefined,
                color: theme.hex,
              }}
              title={theme.name}
              aria-label={`Select ${theme.name}`}
              className="absolute w-12 h-12 rounded-xl bg-[#141918] border border-white/15 flex items-center justify-center shadow-lg cursor-pointer transition-colors"
            >
              <GameSvgIcon gameId={gameId} className="w-6 h-6" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
 * 11. PARTICLE PORTRAIT (Interactive Multi-Shape Canvas Constellation)
 * ========================================================================= */
export function ParticlePortrait({
  width = 280,
  height = 180,
  shape = 'swords',
  burstSignal = 0,
  className = '',
}: {
  width?: number;
  height?: number;
  shape?: 'swords' | 'crown' | 'shield';
  burstSignal?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: -999, y: -999, active: false });
  const ptsRef = useRef<{ x: number; y: number; bx: number; by: number; vx: number; vy: number; c: string }[]>([]);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const cx = width / 2;
    const cy = height / 2;
    const nextPts: { x: number; y: number; bx: number; by: number; vx: number; vy: number; c: string }[] = [];

    if (shape === 'crown') {
      const crownVertices = [
        [-48, 22], [-42, -16], [-18, 6], [0, -30], [18, 6], [42, -16], [48, 22], [-48, 22],
      ];
      for (let seg = 0; seg < crownVertices.length - 1; seg++) {
        const [x1, y1] = crownVertices[seg];
        const [x2, y2] = crownVertices[seg + 1];
        for (let t = 0; t <= 1; t += 0.1) {
          const bx = cx + x1 + (x2 - x1) * t;
          const by = cy + y1 + (y2 - y1) * t;
          nextPts.push({ x: bx, y: by, bx, by, vx: 0, vy: 0, c: seg % 2 === 0 ? '#E8A838' : '#32E6C5' });
        }
      }
    } else if (shape === 'shield') {
      for (let i = 0; i < 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        const rx = 44 * Math.cos(t);
        const ry = t > Math.PI ? 48 * Math.sin(t) : 34 * Math.sin(t);
        nextPts.push({
          x: cx + rx,
          y: cy + ry,
          bx: cx + rx,
          by: cy + ry,
          vx: 0,
          vy: 0,
          c: i % 2 === 0 ? '#38BDF8' : '#32E6C5',
        });
      }
    } else {
      for (let i = 0; i < 68; i++) {
        const t = (i / 68) * Math.PI * 2;
        const r = i % 2 === 0 ? 48 : 34;
        const bx = cx + Math.cos(t) * r * 1.15;
        const by = cy + Math.sin(t) * r * 0.9;
        nextPts.push({
          x: bx,
          y: by,
          bx,
          by,
          vx: 0,
          vy: 0,
          c: i % 3 === 0 ? '#E8A838' : '#32E6C5',
        });
      }
      for (let i = -24; i <= 24; i += 4) {
        nextPts.push({ x: cx + i, y: cy + i * 0.75, bx: cx + i, by: cy + i * 0.75, vx: 0, vy: 0, c: '#32E6C5' });
        nextPts.push({ x: cx - i, y: cy + i * 0.75, bx: cx - i, by: cy + i * 0.75, vx: 0, vy: 0, c: '#E8A838' });
      }
    }

    // Preserve previous positions smoothly if switching shape
    const prev = ptsRef.current;
    nextPts.forEach((p, i) => {
      if (prev[i]) {
        p.x = prev[i].x;
        p.y = prev[i].y;
        p.vx = prev[i].vx;
        p.vy = prev[i].vy;
      }
    });
    ptsRef.current = nextPts;
  }, [width, height, shape]);

  useEffect(() => {
    if (!burstSignal) return;
    for (const pt of ptsRef.current) {
      pt.vx += (Math.random() - 0.5) * 16;
      pt.vy += (Math.random() - 0.5) * 16;
    }
  }, [burstSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const p = pointerRef.current;
      for (const pt of ptsRef.current) {
        if (!reducedMotion && p.active) {
          const dx = pt.x - p.x;
          const dy = pt.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 58 && dist > 0.1) {
            const force = (58 - dist) / 58;
            pt.vx += (dx / dist) * force * 2.6;
            pt.vy += (dy / dist) * force * 2.6;
          }
        }
        pt.vx += (pt.bx - pt.x) * 0.085;
        pt.vy += (pt.by - pt.y) * 0.085;
        pt.vx *= 0.84;
        pt.vy *= 0.84;
        pt.x += pt.vx;
        pt.y += pt.vy;

        ctx.fillStyle = pt.c;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };
    render();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [width, height, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width) * width,
          y: ((e.clientY - rect.top) / rect.height) * height,
          active: true,
        };
      }}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
      className={`touch-none ${className}`}
    />
  );
}

/* =========================================================================
 * 12. IMAGE ACCORDION (Expandable 10-Game Showcase Strips)
 * ========================================================================= */
export function ImageAccordion({
  onSelectGame,
}: {
  onSelectGame?: (id: GameId) => void;
}) {
  const [activeId, setActiveId] = useState<GameId>(GAME_ORDER[0]);

  return (
    <div className="flex flex-col md:flex-row h-auto md:h-64 w-full gap-1.5 overflow-hidden">
      {GAME_ORDER.map((gid) => {
        const theme = GAME_THEMES[gid];
        const isOpen = activeId === gid;
        return (
          <motion.div
            key={gid}
            role="button"
            tabIndex={0}
            onMouseEnter={() => setActiveId(gid)}
            onClick={() => setActiveId(gid)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveId(gid);
              }
            }}
            animate={{ flex: isOpen ? 4.8 : 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            style={{
              borderColor: isOpen ? theme.hex : `${theme.hex}35`,
            }}
            className="relative min-h-[60px] md:min-h-0 md:h-full min-w-0 md:min-w-[46px] rounded-[16px] overflow-hidden border bg-[#101615] text-left cursor-pointer p-3 flex flex-col justify-between transition-colors"
          >
            {/* Custom Game Visual Backdrop Artwork */}
            <GameBackdropArt
              gameId={gid}
              className={`absolute inset-0 transition-opacity duration-300 ${
                isOpen ? 'opacity-100 scale-105' : 'opacity-45'
              }`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090D0C] via-[#090D0C]/45 to-[#090D0C]/20"
            />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <span
                className="w-8 h-8 rounded-lg bg-[#0D1211]/90 border flex items-center justify-center shrink-0 shadow-md"
                style={{ color: theme.hex, borderColor: `${theme.hex}55` }}
              >
                <GameSvgIcon gameId={gid} className="w-5 h-5" />
              </span>
              {isOpen && (
                <span
                  className="px-2.5 py-0.5 rounded-full bg-[#0D1211]/90 border text-[10px] font-mono font-bold uppercase whitespace-nowrap"
                  style={{ color: theme.hex, borderColor: `${theme.hex}55` }}
                >
                  {theme.modeBadge}
                </span>
              )}
            </div>

            {isOpen ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative z-10 space-y-2 pt-2"
              >
                <div>
                  <h4 className="font-grotesk text-xl md:text-2xl font-black tracking-tight text-white leading-tight drop-shadow">
                    {theme.name}
                  </h4>
                  <p className="text-xs text-[#DCE5E2] line-clamp-2 mt-0.5 drop-shadow">
                    {theme.tagline}
                  </p>
                </div>
                {onSelectGame && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectGame(gid);
                    }}
                    style={{ backgroundColor: theme.hex }}
                    className="px-3.5 py-1.5 rounded-lg text-[#0A0E0D] text-xs font-black cursor-pointer shadow-lg"
                  >
                    Play {theme.name} →
                  </button>
                )}
              </motion.div>
            ) : (
              <div className="relative z-10 flex items-center md:justify-center flex-1">
                <span className="md:hidden text-sm font-black text-white">{theme.name}</span>
                <span
                  style={{ writingMode: 'vertical-rl' }}
                  className="hidden md:inline-block rotate-180 text-[11px] font-black tracking-wide text-white/85 whitespace-nowrap"
                >
                  {theme.name}
                </span>
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

/* =========================================================================
 * 13. ASCII ANIMATION (Looping Multi-Mode Tactical Arena Ticker)
 * ========================================================================= */
const ASCII_MODES = {
  clash: [
    '  [YOU]  ===>>   (VS)   <<===  [RIVAL]  | SYNC: 12ms',
    '  [YOU]   ===>>  (VS)  <<===   [RIVAL]  | SYNC: 11ms',
    '  [YOU]    ===>> (VS) <<===    [RIVAL]  | MATCH LOCK',
    '  [YOU]     ===> *VS* <===     [RIVAL]  | RESOLVED  ',
  ],
  queue: [
    '  [RADAR ◐] SEARCHING FOR RIVAL...  | PING: 14ms | REGION: AUTO',
    '  [RADAR ◓] SCANNING 10 GAME QUEUES | PING: 14ms | FAIR-PLAY ON',
    '  [RADAR ◑] MATCHING SKILL TIER...  | PING: 13ms | READY       ',
    '  [RADAR ◒] PAIRING OPPONENT...     | BOT FALLBACK AT 15s     ',
  ],
  chess: [
    '  [0x88] 1.e4 e5  | DEPTH: 6 | TT: 131K | EVAL: +0.3 ',
    '  [0x88] 2.Nf3..  | DEPTH: 7 | Q-SEARCH | EVAL: +0.6 ',
    '  [0x88] 3.Bb5 a6 | PRUNED   | CLOCK 2+1| EVAL: +0.8 ',
    '  [0x88] CHECKMATE| STROKE   | VICTORY! | +1 PT     ',
  ],
  matrix: [
    '  0101 1100 [SOCKET READY] 0011 1010 | PORT :3001 OK ',
    '  1100 0101 [ZOD VERIFIED] 1010 0011 | 3s GRACE LIVE ',
    '  1010 1001 [VIEW PROJECT] 0110 1100 | 0 LEAKS       ',
    '  0011 0110 [ACTIVE ROOMS] 1101 0101 | 60FPS READY   ',
  ],
};

export function AsciiArenaBanner({
  className = '',
  mode = 'clash',
}: {
  className?: string;
  mode?: keyof typeof ASCII_MODES;
}) {
  const [frame, setFrame] = useState(0);
  const reducedMotion = useReducedMotion();
  const frames = ASCII_MODES[mode];

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setFrame((f) => (f + 1) % frames.length);
    }, 450);
    return () => window.clearInterval(id);
  }, [reducedMotion, frames.length]);

  return (
    <pre
      aria-label="Live ASCII duel telemetry"
      className={`font-mono text-[11px] sm:text-xs text-[#32E6C5] bg-[#0B100F] border border-[#222A28] rounded-[12px] px-3 py-2 overflow-x-auto select-none ${className}`}
    >
      {frames[frame % frames.length]}
    </pre>
  );
}

/* =========================================================================
 * 14. DITHER EXPLOSION + INTERACTIVE CLICK-ANYWHERE CANVAS
 * ========================================================================= */
export function DitherExplosion({
  trigger,
  color = '#32E6C5',
  className = '',
}: {
  trigger: number;
  color?: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!trigger || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const particles = Array.from({ length: 44 }, (_, i) => {
      const ang = (i / 44) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 2.2 + Math.random() * 4.5;
      return {
        x: w / 2,
        y: h / 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: i % 2 === 0 ? 4 : 3,
        life: 1,
        c: i % 3 === 0 ? '#E8A838' : color,
      };
    });

    let rafId = 0;
    const step = () => {
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= 0.032;
        if (p.life > 0) {
          alive = true;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.c;
          ctx.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, p.size, p.size);
        }
      }
      ctx.globalAlpha = 1;
      if (alive) {
        rafId = window.requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [trigger, color, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={160}
      className={`pointer-events-none ${className}`}
    />
  );
}

export function InteractiveDitherCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<
    { x: number; y: number; vx: number; vy: number; size: number; life: number; c: string }[]
  >([]);
  const reducedMotion = useReducedMotion();

  const detonate = useCallback(
    (x: number, y: number) => {
      if (reducedMotion) return;
      const colors = ['#32E6C5', '#E8A838', '#F26457', '#C084FC'];
      const chosen = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 48; i++) {
        const ang = (i / 48) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = 1.8 + Math.random() * 5.2;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: i % 2 === 0 ? 4 : 3,
          life: 1,
          c: i % 4 === 0 ? '#F3F6F5' : chosen,
        });
      }
    },
    [reducedMotion]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= 0.025;
        if (p.life <= 0) {
          list.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.c;
        ctx.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative rounded-xl border border-[#222A28] bg-[#0B100F] overflow-hidden h-32 flex items-center justify-center">
      <canvas
        ref={canvasRef}
        width={420}
        height={130}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          detonate(
            ((e.clientX - rect.left) / rect.width) * 420,
            ((e.clientY - rect.top) / rect.height) * 130
          );
        }}
        className="w-full h-full cursor-crosshair"
      />
      <span className="pointer-events-none absolute text-[11px] font-mono font-bold text-[#8C9895]">
        Click anywhere inside canvas for Pixel Dither Explosion
      </span>
    </div>
  );
}

/* =========================================================================
 * 15. SWIPE ACTION CHALLENGE CARD (Tinder-style Swipe Left/Right Action)
 * ========================================================================= */
export function SwipeActionCard({
  onSwipeAction,
}: {
  onSwipeAction: (decision: 'accept' | 'ban') => void;
}) {
  const [cardIdx, setCardIdx] = useState(0);
  const cards = [
    { name: 'Blitz Chess (2+1)', tag: '0x88 Alpha-Beta' },
    { name: 'Clash of Pantheons', tag: '54 Deities + 14 Relics' },
    { name: 'Wordle Race', tag: '2:00 Speed Word' },
  ];
  const current = cards[cardIdx % cards.length];

  return (
    <div className="relative h-24 rounded-2xl border border-[#222A28] bg-[#0B100F] overflow-hidden flex items-center justify-between px-4 select-none">
      <span className="text-[11px] font-mono font-extrabold text-[#F26457]">← SWIPE BAN</span>
      <span className="text-[11px] font-mono font-extrabold text-[#32E6C5]">ACCEPT SWIPE →</span>

      <motion.div
        key={cardIdx}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.45}
        onDragEnd={(_, info) => {
          if (info.offset.x > 65) {
            onSwipeAction('accept');
            setCardIdx((i) => i + 1);
          } else if (info.offset.x < -65) {
            onSwipeAction('ban');
            setCardIdx((i) => i + 1);
          }
        }}
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="absolute inset-x-10 inset-y-2 rounded-xl bg-[#141918] border border-[#32E6C5]/45 px-4 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-xl"
      >
        <div className="font-grotesk text-xs sm:text-sm font-black text-[#F3F6F5]">
          {current.name}
        </div>
        <div className="text-[10px] font-mono text-[#8C9895]">{current.tag}</div>
      </motion.div>
    </div>
  );
}

/* =========================================================================
 * 16. HOLD FOR SHORTCUT BUTTON (Tap = primary, Hold 550ms = shortcut)
 * ========================================================================= */
export function HoldForShortcutButton({
  onTap,
  onHold,
  holdMs = 550,
  children,
  className = '',
  title,
}: {
  onTap: () => void;
  onHold: () => void;
  holdMs?: number;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const heldRef = useRef(false);

  const clearHold = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  };

  return (
    <button
      type="button"
      title={title}
      onPointerDown={() => {
        heldRef.current = false;
        setHolding(true);
        timerRef.current = window.setTimeout(() => {
          heldRef.current = true;
          setHolding(false);
          onHold();
        }, holdMs);
      }}
      onPointerUp={() => {
        clearHold();
        if (!heldRef.current) onTap();
      }}
      onPointerLeave={clearHold}
      onPointerCancel={clearHold}
      className={`relative overflow-hidden ${className}`}
    >
      {holding && (
        <motion.span
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: holdMs / 1000, ease: 'linear' }}
          style={{ transformOrigin: 'left' }}
          className="pointer-events-none absolute inset-0 bg-[#E8A838]/25"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

/* =========================================================================
 * 17. SKELETON CARD & EMPTY STATE TEACH
 * ========================================================================= */
export function SkeletonCard({ className = '' }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <div
      className={`relative overflow-hidden rounded-[16px] bg-[#141918] border border-[#2C3734] p-4 space-y-3 ${className}`}
    >
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          animate={{ x: ['-100%', '200%'] }}
          transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#32E6C5]/15 to-transparent"
        />
      )}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/15 animate-pulse" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-2/3 rounded bg-white/15 animate-pulse" />
          <div className="h-2.5 w-1/2 rounded bg-white/10 animate-pulse" />
        </div>
      </div>
      <div className="h-14 rounded-xl bg-white/[0.08] animate-pulse" />
    </div>
  );
}

export function EmptyStateTeach({
  icon,
  title,
  hint,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-[18px] bg-[#101413] border border-dashed border-[#2A3532] p-6 text-center space-y-2.5">
      <div className="w-10 h-10 rounded-xl bg-[#141918] border border-[#252D2B] text-[#32E6C5] flex items-center justify-center mx-auto">
        {icon}
      </div>
      <div className="font-grotesk text-sm font-extrabold text-[#F3F6F5]">{title}</div>
      <p className="text-xs text-[#8C9895] max-w-sm mx-auto leading-relaxed">{hint}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-4 py-1.5 rounded-full bg-[#102320] hover:bg-[#193832] border border-[#246E61] text-xs font-bold text-[#32E6C5] transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
