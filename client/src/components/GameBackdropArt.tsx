import { GameId } from '@tworivals/shared';
import { GAME_THEMES } from '../lib/gameThemes';

export function GameBackdropArt({
  gameId,
  className = '',
}: {
  gameId: GameId;
  className?: string;
}) {
  const theme = GAME_THEMES[gameId];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 75% 22%, ${theme.glowRgba}, transparent 68%)`,
      }}
    >
      {gameId === 'chess' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-45" fill="none">
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3, 4, 5].map((c) =>
              (r + c) % 2 === 0 ? (
                <rect
                  key={`${r}-${c}`}
                  x={12 + c * 26}
                  y={8 + r * 26}
                  width="24"
                  height="24"
                  rx="3"
                  fill="#32E6C5"
                  fillOpacity="0.16"
                />
              ) : null
            )
          )}
          <path
            d="M118 96h36M122 86l4-16c-7-3-11-9-10-17.5.5-8 6-14 12-19l-1-8 8 4 6-4 1 7c9 2 16 10 16 21 0 8-4 14-10 19L150 86h-28Z"
            stroke="#32E6C5"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="#102320"
            fillOpacity="0.8"
          />
        </svg>
      )}

      {gameId === 'wordle_race' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          {[
            ['#4ADE80', '#1B2522', '#F5A623', '#1B2522', '#4ADE80'],
            ['#4ADE80', '#4ADE80', '#1B2522', '#4ADE80', '#F5A623'],
            ['#4ADE80', '#4ADE80', '#4ADE80', '#4ADE80', '#4ADE80'],
          ].map((row, r) =>
            row.map((color, c) => (
              <rect
                key={`${r}-${c}`}
                x={20 + c * 29}
                y={16 + r * 29}
                width="24"
                height="24"
                rx="5"
                fill={color}
                fillOpacity={color === '#1B2522' ? 0.5 : 0.35}
                stroke={color}
                strokeWidth="1.8"
              />
            ))
          )}
        </svg>
      )}

      {gameId === 'connect_4' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          <rect x="24" y="14" width="132" height="92" rx="12" fill="#0B1924" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="2" />
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3, 4].map((c) => {
              const isWin = r === 2 && c >= 1 && c <= 4;
              const isAlt = (r === 3 && (c === 1 || c === 3)) || (r === 1 && c === 4);
              return (
                <circle
                  key={`${r}-${c}`}
                  cx={46 + c * 22}
                  cy={30 + r * 20}
                  r="7.5"
                  fill={isWin ? '#38BDF8' : isAlt ? '#E8A838' : '#081016'}
                  fillOpacity={isWin ? 0.9 : isAlt ? 0.7 : 0.9}
                  stroke={isWin ? '#FFFFFF' : '#38BDF8'}
                  strokeOpacity={isWin ? 0.9 : 0.25}
                  strokeWidth="1.5"
                />
              );
            })
          )}
          <line x1="68" y1="70" x2="134" y2="70" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.85" />
        </svg>
      )}

      {gameId === 'mini_battleship' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          <circle cx="115" cy="58" r="44" stroke="#22D3EE" strokeOpacity="0.4" strokeWidth="1.6" />
          <circle cx="115" cy="58" r="28" stroke="#22D3EE" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="4 4" />
          <circle cx="115" cy="58" r="12" stroke="#22D3EE" strokeOpacity="0.7" strokeWidth="1.5" />
          <path d="M115 58 L149 28 A44 44 0 0 1 159 58 Z" fill="#22D3EE" fillOpacity="0.22" />
          <rect x="26" y="48" width="54" height="18" rx="9" fill="#0E2228" stroke="#22D3EE" strokeWidth="2" />
          <circle cx="38" cy="57" r="3" fill="#22D3EE" />
          <circle cx="53" cy="57" r="3" fill="#F26457" />
          <circle cx="68" cy="57" r="3" fill="#22D3EE" />
        </svg>
      )}

      {gameId === 'dots_and_boxes' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          <rect x="46" y="24" width="38" height="36" rx="4" fill="#C084FC" fillOpacity="0.28" stroke="#C084FC" strokeWidth="2.5" />
          <rect x="84" y="60" width="38" height="36" rx="4" fill="#32E6C5" fillOpacity="0.24" stroke="#32E6C5" strokeWidth="2.5" />
          <line x1="84" y1="24" x2="122" y2="24" stroke="#C084FC" strokeWidth="2.5" strokeOpacity="0.5" />
          {[24, 60, 96].map((y) =>
            [46, 84, 122].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="#F3F6F5" />)
          )}
        </svg>
      )}

      {gameId === 'greed_dice' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          <g transform="rotate(-10 66 64)">
            <rect x="38" y="34" width="54" height="54" rx="12" fill="#26160C" stroke="#F97316" strokeWidth="2.5" />
            <circle cx="52" cy="48" r="4" fill="#F97316" />
            <circle cx="78" cy="48" r="4" fill="#F97316" />
            <circle cx="65" cy="61" r="4" fill="#F97316" />
            <circle cx="52" cy="74" r="4" fill="#F97316" />
            <circle cx="78" cy="74" r="4" fill="#F97316" />
          </g>
          <g transform="rotate(12 122 58)">
            <rect x="94" y="28" width="52" height="52" rx="12" fill="#F3F6F5" fillOpacity="0.9" stroke="#F97316" strokeWidth="2.5" />
            {[42, 66].map((x) =>
              [40, 54, 68].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" fill="#0D1110" />)
            )}
          </g>
        </svg>
      )}

      {gameId === 'matching_fruit' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-60" fill="none">
          <g transform="rotate(-8 68 62)">
            <rect x="36" y="24" width="54" height="72" rx="10" fill="#281319" stroke="#FB7185" strokeWidth="2.2" />
            <circle cx="56" cy="66" r="10" fill="#FB7185" fillOpacity="0.8" />
            <circle cx="72" cy="70" r="9" fill="#F43F5E" fillOpacity="0.85" />
            <path d="M58 56 L66 36 L72 60" stroke="#4ADE80" strokeWidth="2.4" strokeLinecap="round" />
          </g>
          <g transform="rotate(8 118 62)">
            <rect x="90" y="24" width="54" height="72" rx="10" fill="#1F1220" stroke="#FB7185" strokeWidth="2.2" />
            <circle cx="110" cy="66" r="10" fill="#FB7185" fillOpacity="0.8" />
            <circle cx="126" cy="70" r="9" fill="#F43F5E" fillOpacity="0.85" />
            <path d="M112 56 L120 36 L126 60" stroke="#4ADE80" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </svg>
      )}

      {gameId === 'rps' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          <circle cx="52" cy="60" r="22" fill="#26200D" stroke="#FACC15" strokeWidth="2.2" />
          <path d="M44 60 L50 67 L62 52" stroke="#FACC15" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="82" y="34" width="38" height="48" rx="6" fill="#26200D" stroke="#FACC15" strokeWidth="2" />
          <circle cx="132" cy="76" r="8" stroke="#32E6C5" strokeWidth="2.2" />
          <circle cx="152" cy="76" r="8" stroke="#32E6C5" strokeWidth="2.2" />
          <path d="M135 68 L151 36 M149 68 L133 36" stroke="#32E6C5" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      )}

      {gameId === 'tic_tac_toe' && (
        <svg viewBox="0 0 180 120" className="w-full h-full opacity-55" fill="none">
          <path d="M72 18v84M108 18v84M38 46h104M38 74h104" stroke="#2DD4BF" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M47 25l16 16m0-16L47 41" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M82 52l16 16m0-16L82 68" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M117 80l16 16m0-16l-16 16" stroke="#2DD4BF" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="125" cy="33" r="9" stroke="#E8A838" strokeWidth="3" />
          <circle cx="55" cy="88" r="9" stroke="#E8A838" strokeWidth="3" />
          <line x1="45" y1="23" x2="135" y2="98" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.85" />
        </svg>
      )}

      {gameId === 'gods_trump_clash' && (
        <img
          src="/cards/karna.webp"
          alt=""
          className="w-full h-full object-cover object-top opacity-45"
          loading="lazy"
        />
      )}
    </div>
  );
}
