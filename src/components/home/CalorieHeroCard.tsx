import React from 'react';
import { Flame } from 'lucide-react';
import CircularRing from './CircularRing';

interface CalorieHeroCardProps {
  consumed: number;
  target: number;
  mealCount: number;
}

export const CalorieHeroCard: React.FC<CalorieHeroCardProps> = ({
  consumed,
  target,
  mealCount,
}) => {
  const safeTarget = Math.max(1, Math.round(target));
  const safeConsumed = Math.max(0, Math.round(consumed));
  const diff = safeTarget - safeConsumed;
  const isOver = diff < 0;
  const overAmount = Math.abs(diff);
  const progress = safeConsumed / safeTarget;
  const pct = Math.round(progress * 100);

  const ringColor = isOver
    ? 'var(--danger)'
    : progress >= 0.85
      ? 'var(--emerald)'
      : 'var(--accent)';

  return (
    <section
      aria-label="今日热量总览"
      className="card-surface rounded-[24px] p-5 flex items-center justify-between gap-4"
    >
      <div className="min-w-0 flex-1">
        {/* Eyebrow status label */}
        <div className="flex items-center gap-2 mb-1.5">
          {isOver ? (
            <span
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold"
              style={{ color: 'var(--danger)' }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: 'var(--danger)' }}
              />
              超出 {overAmount} 千卡
            </span>
          ) : (
            <span
              className="text-[13px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              剩余热量
            </span>
          )}
        </div>

        {/* Hero numeric readout */}
        <div className="flex items-baseline gap-1.5">
          <span
            className="tabular-nums text-[44px] font-bold leading-none tracking-[-0.03em]"
            style={{ color: isOver ? 'var(--danger)' : 'var(--text)' }}
          >
            {isOver ? `+${overAmount}` : diff}
          </span>
          <span
            className="text-[13px] font-medium"
            style={{ color: 'var(--text-tertiary)' }}
          >
            kcal
          </span>
        </div>

        {/* Sub-row: Target & Consumed */}
        <div
          className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] tabular-nums"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>
            目标 <strong className="font-semibold text-[var(--text)]">{safeTarget}</strong>
          </span>
          <span style={{ color: 'var(--text-tertiary)' }}>·</span>
          <span>
            已摄入 <strong className="font-semibold text-[var(--text)]">{safeConsumed}</strong> kcal
          </span>
        </div>

        {mealCount > 0 && (
          <div className="mt-2">
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              已记 {mealCount} 餐
            </span>
          </div>
        )}
      </div>

      {/* Right 108px signature SVG Ring */}
      <CircularRing
        progress={Math.min(1, progress)}
        size={108}
        strokeWidth={9}
        color={ringColor}
      >
        <Flame
          className="w-5 h-5 mb-0.5"
          strokeWidth={2.2}
          style={{
            color: isOver
              ? 'var(--danger)'
              : safeConsumed > 0
                ? 'var(--carbs)'
                : 'var(--text-tertiary)',
          }}
        />
        <span
          className="tabular-nums text-[16px] font-bold leading-none"
          style={{ color: isOver ? 'var(--danger)' : 'var(--text)' }}
        >
          {pct}%
        </span>
        <span
          className="text-[10px] mt-0.5 font-medium"
          style={{ color: 'var(--text-tertiary)' }}
        >
          {isOver ? '已超标' : '已达成'}
        </span>
      </CircularRing>
    </section>
  );
};

export default CalorieHeroCard;
