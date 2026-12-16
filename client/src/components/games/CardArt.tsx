import { memo, useEffect, useState } from 'react';
import { GodCard, GodClass, GodTrait, RelicCard } from '@tworivals/shared';

export const CLASS_META: Record<
  GodClass,
  {
    bg: string;
    accent: string;
    glow: string;
    ring: string;
    beats: string;
    weak: string;
    label: string;
  }
> = {
  cosmic: {
    bg: '#EAE6F7',
    accent: '#8B7AE8',
    glow: 'rgba(139, 122, 232, 0.5)',
    ring: '#8B7AE8',
    beats: 'Mystic',
    weak: 'Elemental',
    label: 'Cosmic',
  },
  mystic: {
    bg: '#BCEADB',
    accent: '#32E6C5',
    glow: 'rgba(50, 230, 197, 0.5)',
    ring: '#32E6C5',
    beats: 'Villain',
    weak: 'Cosmic',
    label: 'Mystic',
  },
  villain: {
    bg: '#E3E0E6',
    accent: '#C084FC',
    glow: 'rgba(192, 132, 252, 0.5)',
    ring: '#C084FC',
    beats: 'Warrior',
    weak: 'Mystic',
    label: 'Villain',
  },
  warrior: {
    bg: '#F7DADA',
    accent: '#F26457',
    glow: 'rgba(242, 100, 87, 0.5)',
    ring: '#F26457',
    beats: 'Beast',
    weak: 'Villain',
    label: 'Warrior',
  },
  beast: {
    bg: '#D6EEF8',
    accent: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.5)',
    ring: '#38BDF8',
    beats: 'Elemental',
    weak: 'Warrior',
    label: 'Beast',
  },
  elemental: {
    bg: '#F8C998',
    accent: '#E8A838',
    glow: 'rgba(232, 168, 56, 0.5)',
    ring: '#E8A838',
    beats: 'Cosmic',
    weak: 'Beast',
    label: 'Elemental',
  },
};

const FALLBACK_TEXT_ACCENT: Record<GodClass, string> = {
  cosmic: '#4C3B9C',
  mystic: '#1F6B57',
  villain: '#6B2436',
  warrior: '#A12626',
  beast: '#1C5F84',
  elemental: '#B34712',
};

export function ClassSymbolSvg({
  godClass,
  color,
  className = 'w-16 h-16',
}: {
  godClass: GodClass;
  color: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <circle cx="32" cy="32" r="24" stroke={color} strokeWidth="3" fill="#ffffff" fillOpacity="0.45" />
      {godClass === 'cosmic' && (
        <>
          <circle cx="32" cy="32" r="10" stroke={color} strokeWidth="3" />
          <ellipse cx="32" cy="32" rx="20" ry="7" transform="rotate(-24 32 32)" stroke={color} strokeWidth="2.5" />
        </>
      )}
      {godClass === 'mystic' && (
        <>
          <path d="M14 32c5-9 12-13 18-13s13 4 18 13c-5 9-12 13-18 13s-13-4-18-13Z" stroke={color} strokeWidth="3" />
          <circle cx="32" cy="32" r="5" fill={color} />
        </>
      )}
      {godClass === 'villain' && (
        <path
          d="M18 22l4 18c2 5 6 7 10 7s8-2 10-7l4-18-7 5-7-6-7 6-7-5Z"
          stroke={color}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}
      {godClass === 'warrior' && (
        <path
          d="M20 44L44 20M44 20h-7M44 20v7M44 44L20 20M20 20h7M20 20v7"
          stroke={color}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
      {godClass === 'beast' && (
        <path
          d="M21 19l6 26M32 16l2 30M43 19l-4 26"
          stroke={color}
          strokeWidth="3.4"
          strokeLinecap="round"
        />
      )}
      {godClass === 'elemental' && (
        <path
          d="M33 14c7 8 11 14 11 21a12 12 0 0 1-24 0c0-5 3-10 7-14l2 7 4-14Z"
          stroke={color}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/** Rich indie-comic 2:3 fallback card rendered ONLY when an illustration fails to load. */
export function IndieComicGodFallback({
  card,
  activeTrait,
}: {
  card: GodCard;
  activeTrait?: GodTrait;
}) {
  const m = CLASS_META[card.godClass];
  const inkAccent = FALLBACK_TEXT_ACCENT[card.godClass];
  const stats: { id: GodTrait; icon: string; val: number }[] = [
    { id: 'atk', icon: '⚔', val: card.atk },
    { id: 'def', icon: '🛡', val: card.def },
    { id: 'int', icon: '📖', val: card.int },
    { id: 'pwr', icon: '⚡', val: card.pwr },
  ];

  return (
    <div
      style={{ backgroundColor: m.bg }}
      className="w-full h-full rounded-xl border-[3px] border-[#141414] ring-2 ring-inset ring-[#E8A838] p-2 flex flex-col justify-between text-[#141414] select-none"
    >
      <div>
        <div className="flex items-center justify-between text-[9px] font-extrabold tracking-tight border-b border-[#141414]/25 pb-0.5">
          <span>{m.label}</span>
          <span>+8 vs {m.beats}</span>
        </div>
        <div className="flex items-center justify-between gap-1 mt-1">
          <span className="font-grotesk font-black text-[11px] uppercase leading-none truncate">
            {card.name}
          </span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#B91C1C] text-white text-[7px] font-bold shrink-0">
            Weak: {m.weak}
          </span>
        </div>
      </div>

      <div className="flex-1 my-1.5 rounded-lg border-2 border-[#141414] bg-gradient-to-b from-white/55 to-black/10 flex flex-col items-center justify-center">
        <ClassSymbolSvg godClass={card.godClass} color={inkAccent} />
        <span className="mt-1 text-[8px] font-bold uppercase tracking-wider text-[#141414]/65">
          {card.mythology}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1 text-[9px] font-black tabular-nums">
        {stats.map((s) => {
          const isHot = activeTrait ? activeTrait === s.id : s.id === 'pwr';
          return (
            <div
              key={s.id}
              className={`rounded-full border border-[#141414] px-1 py-0.5 text-center ${
                isHot ? 'bg-[#F5B922]' : 'bg-[#D8E2EE]'
              }`}
            >
              {s.icon} {s.val}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Ornate obsidian + mint/amber celestial tabletop Card Back in 2:3 trading card proportions. */
export function CardBack({
  className = '',
  variant = 'default',
}: {
  className?: string;
  variant?: 'default' | 'mint' | 'amber';
}) {
  const palette =
    variant === 'mint'
      ? {
          outerBorder: 'border-[#32E6C5]',
          innerBorder: 'border-[#32E6C5]/45',
          glow: 'shadow-[0_0_24px_-4px_rgba(50,230,197,0.55)]',
          sigil: 'text-[#32E6C5]',
          dot: '#32E6C5',
        }
      : variant === 'amber'
        ? {
            outerBorder: 'border-[#E8A838]',
            innerBorder: 'border-[#E8A838]/45',
            glow: 'shadow-[0_0_24px_-4px_rgba(232,168,56,0.55)]',
            sigil: 'text-[#E8A838]',
            dot: '#E8A838',
          }
        : {
            outerBorder: 'border-[#E8A838]/65',
            innerBorder: 'border-[#E8A838]/30',
            glow: 'shadow-xl',
            sigil: 'text-[#E8A838]',
            dot: '#E8A838',
          };

  return (
    <div
      className={`aspect-[2/3] w-full rounded-xl bg-gradient-to-br from-[#19211F] via-[#141918] to-[#0D1110] border-2 ${palette.outerBorder} p-1.5 ${palette.glow} select-none overflow-hidden ${className}`}
    >
      <div
        className={`w-full h-full rounded-lg border ${palette.innerBorder} bg-[#0F1413] flex items-center justify-center relative overflow-hidden`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: `radial-gradient(${palette.dot} 1px, transparent 1px)`,
            backgroundSize: '10px 10px',
          }}
        />
        <svg viewBox="0 0 80 120" className={`w-4/5 h-4/5 ${palette.sigil}`} fill="none">
          <rect x="6" y="6" width="68" height="108" rx="6" stroke="currentColor" strokeWidth="1.2" opacity="0.55" />
          <circle cx="40" cy="60" r="22" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
          <circle cx="40" cy="60" r="14" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
          <polygon
            points="40,32 45,55 68,60 45,65 40,88 35,65 12,60 35,55"
            stroke="currentColor"
            strokeWidth="1.3"
            fill="currentColor"
            fillOpacity="0.2"
          />
          <circle cx="40" cy="60" r="3.5" fill="currentColor" />
        </svg>
      </div>
    </div>
  );
}

/** Clean full-art 2:3 God Card with ZERO HTML overlays on artwork; falls back cleanly onError. */
export const GodArt = memo(function GodArt({
  card,
  activeTrait,
  className = '',
}: {
  card: GodCard;
  activeTrait?: GodTrait;
  className?: string;
}) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [card.imageUrl]);

  return (
    <div className={`aspect-[2/3] w-full rounded-xl overflow-hidden shadow-lg bg-[#141918] ${className}`}>
      {hasError ? (
        <IndieComicGodFallback card={card} activeTrait={activeTrait} />
      ) : (
        <img
          key={card.imageUrl}
          src={card.imageUrl}
          alt={card.name}
          loading="eager"
          decoding="async"
          draggable={false}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover rounded-xl select-none"
        />
      )}
    </div>
  );
});

/** Clean full-art 2:3 Relic Card; falls back cleanly onError. */
export const RelicArt = memo(function RelicArt({
  relic,
  className = '',
}: {
  relic: RelicCard;
  className?: string;
}) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [relic.imageUrl]);

  return (
    <div className={`aspect-[2/3] w-full rounded-xl overflow-hidden shadow-md bg-[#141918] ${className}`}>
      {hasError ? (
        <div className="w-full h-full rounded-xl border-2 border-[#E8A838] bg-[#141918] p-1.5 flex flex-col items-center justify-between text-center text-[#F3F6F5] select-none">
          <span className="text-[7px] font-bold uppercase text-[#E8A838]">Relic</span>
          <span className="text-lg text-[#E8A838]">✦</span>
          <span className="text-[9px] font-extrabold leading-tight line-clamp-2">{relic.name}</span>
        </div>
      ) : (
        <img
          key={relic.imageUrl}
          src={relic.imageUrl}
          alt={relic.name}
          loading="eager"
          decoding="async"
          draggable={false}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover rounded-xl select-none"
        />
      )}
    </div>
  );
});
