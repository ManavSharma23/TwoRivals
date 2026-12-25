import { STUDIO_GROUPS, StudioItemId } from './studioConfig';
import { GAME_THEMES } from '../../lib/gameThemes';
import { GameSvgIcon } from '../GameSvgIcon';

export function StudioNav({
  activeId,
  onSelect,
}: {
  activeId: StudioItemId;
  onSelect: (id: StudioItemId) => void;
}) {
  return (
    <aside className="w-[272px] shrink-0 border-r border-white/10 bg-[#0C1110] overflow-y-auto p-3 select-none">
      <nav aria-label="Design System and Motion Studio navigation" className="space-y-1">
        {STUDIO_GROUPS.map((group) => (
          <div key={group.groupLabel}>
            <div className="sticky top-0 z-10 bg-[#0C1110]/95 backdrop-blur-sm text-[11px] font-black tracking-[0.14em] text-white/45 uppercase px-2.5 pt-3.5 pb-1.5">
              {group.groupLabel}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.id === activeId;
                const theme = item.gameId ? GAME_THEMES[item.gameId] : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    className={`relative w-full text-left px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-2 ${
                      active
                        ? 'bg-emerald-400/12 text-white font-black'
                        : 'text-[#A6B3AF] hover:text-white hover:bg-white/[0.04] font-semibold'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r"
                        style={{ backgroundColor: theme?.hex ?? '#32E6C5' }}
                      />
                    )}
                    {theme ? (
                      <span
                        className="w-5 h-5 rounded-md bg-[#121817] border border-white/10 flex items-center justify-center shrink-0"
                        style={{ color: theme.hex }}
                      >
                        <GameSvgIcon gameId={theme.id} className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] opacity-55 w-5 text-center shrink-0">
                        {String(item.num).padStart(2, '0')}
                      </span>
                    )}
                    <span className="truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
