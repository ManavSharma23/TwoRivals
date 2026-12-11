import { useState } from 'react';
import { GodClass, RelicId } from '@tworivals/shared';

const CLASS_GRADIENT: Record<GodClass, [string, string, string]> = {
  cosmic: ['#1e1b4b', '#312e81', '#fbbf24'],
  elemental: ['#0f172a', '#334155', '#22d3ee'],
  warrior: ['#1c1917', '#450a0a', '#f43f5e'],
  mystic: ['#020617', '#2e1065', '#34d399'],
};

/** SVG crest used when a god portrait is missing or fails to load. */
function GodFallback({ godClass, name }: { godClass: GodClass; name: string }) {
  const [from, to, accent] = CLASS_GRADIENT[godClass];
  const gid = `g-${godClass}`;
  return (
    <svg viewBox="0 0 90 120" className="w-full h-full" role="img" aria-label={name}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={to} />
          <stop offset="100%" stopColor={from} />
        </linearGradient>
      </defs>
      <rect width="90" height="120" fill={`url(#${gid})`} />
      <g fill="none" stroke={accent} strokeWidth="2" opacity="0.85">
        {godClass === 'cosmic' && <circle cx="45" cy="52" r="20" />}
        {godClass === 'elemental' && <polygon points="45,28 68,72 22,72" />}
        {godClass === 'warrior' && <polygon points="45,26 66,52 45,78 24,52" />}
        {godClass === 'mystic' && <rect x="27" y="34" width="36" height="36" rx="6" />}
      </g>
      <text x="45" y="102" textAnchor="middle" fontSize="20" fontWeight="800" fill={accent} opacity="0.9">
        {name.charAt(0)}
      </text>
    </svg>
  );
}

function RelicFallback({ relicId }: { relicId: RelicId }) {
  return (
    <svg viewBox="0 0 90 120" className="w-full h-full" role="img" aria-label={relicId}>
      <rect width="90" height="120" fill="#0b0716" />
      <ellipse cx="45" cy="98" rx="24" ry="5" fill="#1f1235" />
      <polygon points="45,30 60,58 45,86 30,58" fill="none" stroke="#a855f7" strokeWidth="2" />
      <circle cx="45" cy="58" r="6" fill="#fbbf24" opacity="0.85" />
    </svg>
  );
}

interface ArtProps {
  src: string;
  alt: string;
  className?: string;
}

export function GodArt({ src, alt, godClass, className = '' }: ArtProps & { godClass: GodClass }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`aspect-[3/4] overflow-hidden rounded-lg bg-slate-900 ${className}`}>
      {failed ? (
        <GodFallback godClass={godClass} name={alt} />
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
    </div>
  );
}

export function RelicArt({ src, alt, relicId, className = '' }: ArtProps & { relicId: RelicId }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`aspect-[3/4] overflow-hidden rounded-md bg-slate-950 ${className}`}>
      {failed ? (
        <RelicFallback relicId={relicId} />
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
    </div>
  );
}
