import { GameId } from '@tworivals/shared';

interface Props {
  gameId: GameId;
  className?: string;
  animated?: boolean;
}

export function GameSvgIcon({ gameId, className = 'w-9 h-9', animated = false }: Props) {
  const animCls = animated
    ? 'transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3'
    : '';

  switch (gameId) {
    case 'chess':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <path
            d="M11 29h14M12 26l1.5-5.5c-2.5-.8-4-2.8-3.8-5.5.2-2.6 2.3-4.7 4.3-6.5l-.5-2.5 2.8 1.4 2-1.4.4 2.4c3 .6 5.3 3.2 5.3 6.8 0 2.7-1.2 4.9-3.1 6.3L22 26H12Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16.5" cy="12" r="1.1" fill="currentColor" />
        </svg>
      );
    case 'connect_4':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <rect x="6" y="7" width="24" height="21" rx="3" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="12" cy="13" r="2.1" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="18" cy="13" r="2.1" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="24" cy="13" r="2.1" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="12" cy="19" r="2.1" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="18" cy="19" r="2.1" fill="currentColor" opacity="0.85" />
          <circle cx="24" cy="19" r="2.1" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="12" cy="24.5" r="1.9" fill="currentColor" opacity="0.55" />
          <circle cx="18" cy="24.5" r="1.9" fill="currentColor" opacity="0.85" />
          <circle cx="24" cy="24.5" r="1.9" fill="currentColor" opacity="0.85" />
        </svg>
      );
    case 'mini_battleship':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <circle cx="18" cy="18" r="10.5" stroke="currentColor" strokeWidth="1.7" />
          <circle
            cx="18"
            cy="18"
            r="5.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeDasharray="2.5 2.5"
            className={animated ? 'motion-safe:animate-[spin_8s_linear_infinite] origin-center' : ''}
          />
          <circle cx="18" cy="18" r="2" fill="currentColor" />
          <path d="M18 4.5v5M18 26.5v5M4.5 18h5M26.5 18h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'wordle_race':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <rect
                key={`${r}-${c}`}
                x={7 + c * 8}
                y={7 + r * 8}
                width="6"
                height="6"
                rx="1.2"
                stroke="currentColor"
                strokeWidth="1.5"
                fill={(r === 1 && c === 1) || (r === 2 && c === 0) ? 'currentColor' : 'none'}
                fillOpacity={r === 1 && c === 1 ? 0.55 : r === 2 && c === 0 ? 0.28 : 0}
              />
            ))
          )}
        </svg>
      );
    case 'gods_trump_clash':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <rect
            x="7"
            y="9"
            width="13"
            height="18"
            rx="2"
            transform="rotate(-8 13.5 18)"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <rect
            x="15.5"
            y="8"
            width="13"
            height="18"
            rx="2"
            transform="rotate(6 22 17)"
            fill="#101413"
            stroke="currentColor"
            strokeWidth="1.7"
          />
          <path d="M22 13l1.8 2.4-1.8 2.4-1.8-2.4L22 13Z" fill="currentColor" />
        </svg>
      );
    case 'tic_tac_toe':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <path d="M14 7v22M22 7v22M7 14h22M7 22h22" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
          <path d="M8.5 8.5l3 3m0-3l-3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="18" cy="18" r="2.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M24.5 24.5l3 3m0-3l-3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'matching_fruit':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <path d="M18 11c0-3 3-5 6-5-1 3-3 5-6 5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M18 11c-2.2-2.2-5-2.5-6-1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="13" cy="22" r="5" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="23" cy="23.5" r="4.5" stroke="currentColor" strokeWidth="1.7" />
          <path d="M14.5 17.3L18 11l4 8.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'dots_and_boxes':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <path d="M9 9h9v9H9V9Zm9 9h9v9h-9" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          {[9, 18, 27].map((y) =>
            [9, 18, 27].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="currentColor" />)
          )}
        </svg>
      );
    case 'rps':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <circle cx="12" cy="23" r="3" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="24" cy="23" r="3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M14 20.5L22 9M22 20.5L14 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'greed_dice':
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" className={`${className} ${animCls}`} aria-hidden="true">
          <rect x="7" y="7" width="22" height="22" rx="4.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="13" cy="13" r="1.8" fill="currentColor" />
          <circle cx="23" cy="13" r="1.8" fill="currentColor" />
          <circle cx="18" cy="18" r="1.8" fill="currentColor" />
          <circle cx="13" cy="23" r="1.8" fill="currentColor" />
          <circle cx="23" cy="23" r="1.8" fill="currentColor" />
        </svg>
      );
  }
}
