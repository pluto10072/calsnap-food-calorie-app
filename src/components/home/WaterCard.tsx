import React from 'react';
import { Check, Droplets, Minus, Plus } from 'lucide-react';

interface WaterCardProps {
  amountMl: number;
  targetMl: number;
  onAddWater: (deltaMl: number) => void;
}

export const WaterCard: React.FC<WaterCardProps> = ({
  amountMl,
  targetMl,
  onAddWater,
}) => {
  const safeTarget = Math.max(500, Math.round(targetMl));
  const safeAmount = Math.max(0, Math.round(amountMl));
  const pct = Math.min(100, Math.round((safeAmount / safeTarget) * 100));
  const isGoalReached = safeAmount >= safeTarget;

  return (
    <section
      aria-label="今日饮水记录"
      className="card-surface rounded-[24px] p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-[13px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--water) 14%, transparent)',
              color: 'var(--water)',
            }}
          >
            <Droplets className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-semibold text-[var(--text)]">
                饮水追踪
              </span>
              {isGoalReached && (
                <span
                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                    color: 'var(--emerald)',
                  }}
                >
                  <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  达标
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
              <span className="text-[16px] font-bold text-[var(--text)] leading-none">
                {safeAmount}
              </span>
              <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
                / {safeTarget} ml
              </span>
            </div>
          </div>
        </div>

        <span
          className="tabular-nums text-[12px] font-semibold shrink-0"
          style={{ color: isGoalReached ? 'var(--emerald)' : 'var(--water)' }}
        >
          {pct}%
        </span>
      </div>

      {/* Sleek thin progress bar */}
      <div
        className="mt-3 h-1.5 w-full rounded-full overflow-hidden"
        style={{ backgroundColor: 'var(--surface-subtle)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-400 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: isGoalReached ? 'var(--emerald)' : 'var(--water)',
          }}
        />
      </div>

      {/* Tactile quick-adjust buttons */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onAddWater(-250)}
          disabled={safeAmount <= 0}
          className="press-scale h-8 rounded-full flex items-center justify-center gap-1 text-[12px] font-semibold tabular-nums transition-opacity disabled:opacity-35"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={2.4} />
          <span>250</span>
        </button>

        <button
          type="button"
          onClick={() => onAddWater(250)}
          className="press-scale h-8 rounded-full flex items-center justify-center gap-1 text-[12px] font-semibold tabular-nums"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--water) 14%, transparent)',
            color: 'var(--water)',
          }}
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
          <span>250ml</span>
        </button>

        <button
          type="button"
          onClick={() => onAddWater(500)}
          className="press-scale h-8 rounded-full flex items-center justify-center gap-1 text-[12px] font-semibold tabular-nums"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--water) 20%, transparent)',
            color: 'var(--water)',
          }}
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
          <span>500ml</span>
        </button>
      </div>
    </section>
  );
};

export default WaterCard;
