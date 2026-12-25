import { useState } from 'react';
import { Check, Copy, Play, RotateCcw, ShieldCheck } from 'lucide-react';
import { RELIC_CARDS } from '@tworivals/shared';
import { getStudioItem, StudioControlsState, StudioItemId } from './studioConfig';

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#9BA8A4] font-medium">{label}</span>
        <span className="font-mono font-bold text-[#32E6C5] tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#32E6C5] cursor-pointer"
      />
    </div>
  );
}

export function StudioInspector({
  activeId,
  controls,
  speed,
  reducedMotion,
  muted,
  onUpdateControls,
  onReplay,
  onReset,
}: {
  activeId: StudioItemId;
  controls: StudioControlsState;
  speed: number;
  reducedMotion: boolean;
  muted: boolean;
  onUpdateControls: (patch: Partial<StudioControlsState>) => void;
  onReplay: () => void;
  onReset: () => void;
}) {
  const [copiedJson, setCopiedJson] = useState(false);
  const item = getStudioItem(activeId);

  const tunedConfig = {
    item: activeId,
    playbackSpeed: speed,
    reducedMotion,
    soundMuted: muted,
    timings: {
      revealHoldMs: controls.revealHoldMs,
      relicHoldMs: controls.relicHoldMs,
      cardFallSpeed: controls.cardFallSpeed,
    },
    spring: {
      type: 'spring',
      stiffness: controls.springStiffness,
      damping: controls.springDamping,
    },
    scenario: {
      outcome: controls.outcome,
      potCount: controls.potCount,
      classAdv: controls.classAdv,
      seriesMode: controls.seriesMode,
      selectedRelicId: controls.selectedRelicId,
    },
  };

  const handleCopyJson = () => {
    try {
      navigator.clipboard?.writeText(JSON.stringify(tunedConfig, null, 2));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1600);
    } catch {
      /* ignore clipboard unavailability */
    }
  };

  return (
    <aside className="w-[320px] shrink-0 border-l border-white/10 bg-[#0C1110] overflow-y-auto p-4 flex flex-col gap-4">
      {/* 1. Primary Action: Replay + Reset */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 font-bold">
          Inspector · #{String(item.num).padStart(2, '0')}
        </div>
        <div className="font-grotesk text-sm font-extrabold text-[#F3F6F5]">{item.title}</div>
        <p className="text-[11px] text-[#8C9895] leading-relaxed">{item.subtitle}</p>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onReplay}
            style={{
              clipPath: 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)',
            }}
            className="flex-1 h-10 bg-[#32E6C5] hover:bg-[#52efd1] text-[#081311] text-xs font-black tracking-wide uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Replay Animation</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Reset State & Controls"
            aria-label="Reset state and controls"
            className="h-10 px-3 rounded-lg bg-[#141918] hover:bg-[#1D2422] border border-white/10 text-[#DCE5E2] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
        <div className="text-[10px] font-mono text-[#8C9895] text-right">Hotkey: Spacebar</div>
      </div>

      {/* 2. Contextual Controls & Sliders */}
      <div className="rounded-xl bg-[#121817] border border-white/10 p-3.5 space-y-3.5">
        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#32E6C5]">
          Contextual Controls
        </div>

        {(activeId === 'game_clash' ||
          activeId === 'game_rps' ||
          activeId === 'draft_ban_slash') && (
          <>
            <SliderRow
              label="Reveal Hold"
              value={controls.revealHoldMs}
              min={600}
              max={4000}
              step={100}
              unit="ms"
              onChange={(v) => onUpdateControls({ revealHoldMs: v })}
            />
            <SliderRow
              label="Relic Hold"
              value={controls.relicHoldMs}
              min={800}
              max={4200}
              step={100}
              unit="ms"
              onChange={(v) => onUpdateControls({ relicHoldMs: v })}
            />
          </>
        )}

        <SliderRow
          label="Spring Stiffness"
          value={controls.springStiffness}
          min={140}
          max={520}
          step={10}
          onChange={(v) => onUpdateControls({ springStiffness: v })}
        />
        <SliderRow
          label="Spring Damping"
          value={controls.springDamping}
          min={12}
          max={44}
          step={1}
          onChange={(v) => onUpdateControls({ springDamping: v })}
        />

        {/* Quick State Toggles */}
        {(activeId === 'game_clash' || activeId === 'game_rps') && (
          <div className="space-y-1.5 pt-1 border-t border-white/10">
            <div className="text-[11px] text-[#9BA8A4] font-medium">Outcome</div>
            <div className="grid grid-cols-3 gap-1 bg-[#0B100F] p-1 rounded-lg border border-white/10">
              {(['win', 'loss', 'tie'] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => onUpdateControls({ outcome: o })}
                  className={`py-1 rounded text-[11px] font-bold uppercase cursor-pointer ${
                    controls.outcome === o
                      ? 'bg-[#32E6C5] text-[#081311]'
                      : 'text-[#8C9895] hover:text-[#F3F6F5]'
                  }`}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeId === 'game_clash' && (
          <>
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9BA8A4] font-medium">Pot</div>
              <div className="grid grid-cols-4 gap-1 bg-[#0B100F] p-1 rounded-lg border border-white/10">
                {([0, 1, 2, 3] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onUpdateControls({ potCount: p })}
                    className={`py-1 rounded text-[11px] font-mono font-bold cursor-pointer ${
                      controls.potCount === p
                        ? 'bg-[#F5A623] text-[#141008]'
                        : 'text-[#8C9895] hover:text-[#F3F6F5]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[#9BA8A4] font-medium">Class Advantage (+8)</span>
              <button
                type="button"
                onClick={() => onUpdateControls({ classAdv: !controls.classAdv })}
                className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${
                  controls.classAdv
                    ? 'bg-[#102320] border-[#32E6C5] text-[#32E6C5]'
                    : 'bg-[#141918] border-white/15 text-[#8C9895]'
                }`}
              >
                {controls.classAdv ? 'On (+8)' : 'Off'}
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="studio-relic-select" className="block text-[11px] text-[#9BA8A4] font-medium">
                Active Relic
              </label>
              <select
                id="studio-relic-select"
                value={controls.selectedRelicId}
                onChange={(e) => onUpdateControls({ selectedRelicId: e.target.value as StudioControlsState['selectedRelicId'] })}
                className="w-full rounded-lg bg-[#0B100F] border border-white/15 focus:border-[#32E6C5] focus:ring-2 focus:ring-[#32E6C5]/35 outline-none px-2.5 py-2 text-xs text-[#F3F6F5] font-semibold cursor-pointer"
              >
                {RELIC_CARDS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.shortTag})
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {activeId === 'social_country_banners' && (
          <>
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="text-[11px] text-[#9BA8A4] font-medium">Connection Banner</div>
              <div className="grid grid-cols-3 gap-1 bg-[#0B100F] p-1 rounded-lg border border-white/10">
                {(['connecting', 'waking', 'reconnecting'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onUpdateControls({ bannerState: b })}
                    className={`py-1 rounded text-[10px] font-bold capitalize cursor-pointer ${
                      controls.bannerState === b
                        ? 'bg-[#32E6C5] text-[#081311]'
                        : 'text-[#8C9895] hover:text-[#F3F6F5]'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9BA8A4] font-medium">Social State</div>
              <div className="grid grid-cols-2 gap-1 bg-[#0B100F] p-1 rounded-lg border border-white/10">
                {(['forfeit', 'rematch'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdateControls({ disconnectMode: d })}
                    className={`py-1 rounded text-[11px] font-bold capitalize cursor-pointer ${
                      controls.disconnectMode === d
                        ? 'bg-[#32E6C5] text-[#081311]'
                        : 'text-[#8C9895] hover:text-[#F3F6F5]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 3. UX & Performance Checklist Card */}
      <div className="rounded-xl bg-[#121817] border border-white/10 p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#E8A838]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>UX &amp; Performance Spec</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {item.checklist.map((tag) => (
            <span
              key={tag}
              className="px-2 py-1 rounded-md bg-[#0B100F] border border-white/10 text-[10px] font-mono text-[#DCE5E2]"
            >
              ✓ {tag}
            </span>
          ))}
        </div>
      </div>

      {/* 4. Bottom Sticky Copy Config JSON */}
      <div className="mt-auto pt-3 sticky bottom-0 bg-[#0C1110] border-t border-white/10">
        <button
          type="button"
          onClick={handleCopyJson}
          className="w-full h-10 rounded-xl bg-[#141918] hover:bg-[#1C2321] border border-white/15 text-xs font-bold text-[#F3F6F5] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {copiedJson ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#32E6C5]" />
              <span className="text-[#32E6C5]">✓ Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#32E6C5]" />
              <span>📋 Copy Tuned Config JSON</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
