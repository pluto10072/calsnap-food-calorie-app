import React, { useEffect, useMemo, useState } from 'react';
import type { MealRecord } from '../../types';
import { getDateRangeStrings, getLocalDateStr } from '../../services/nutritionCalc';

interface CalorieTrendChartProps {
  days: 7 | 30;
  meals: MealRecord[];
  targetCalories: number;
  onHaptic?: () => void;
}

interface DayBucket {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealCount: number;
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'];

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2025, (m || 1) - 1, d || 1, 12, 0, 0);
}

function formatFullDateLabel(dateStr: string, today: string): string {
  const d = parseLocalDate(dateStr);
  const label = `${d.getMonth() + 1}月${d.getDate()}日 周${WEEKDAY_CN[d.getDay()]}`;
  return dateStr === today ? `${label} · 今天` : label;
}

function formatAxisLabel(dateStr: string, days: 7 | 30, today: string): string {
  if (dateStr === today) return '今';
  const d = parseLocalDate(dateStr);
  if (days === 7) {
    return WEEKDAY_CN[d.getDay()];
  }
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export const CalorieTrendChart: React.FC<CalorieTrendChartProps> = ({
  days,
  meals,
  targetCalories,
  onHaptic,
}) => {
  const today = getLocalDateStr();
  const safeTarget = Math.max(100, Math.round(targetCalories));

  const buckets = useMemo<DayBucket[]>(() => {
    const dates = getDateRangeStrings(today, days);
    const agg = new Map<string, DayBucket>();
    for (const date of dates) {
      agg.set(date, {
        date,
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        mealCount: 0,
      });
    }

    for (const meal of meals) {
      const bucket = agg.get(meal.date);
      if (bucket) {
        bucket.calories += meal.totalCalories;
        bucket.protein += meal.totalProtein;
        bucket.carbs += meal.totalCarbs;
        bucket.fat += meal.totalFat;
        bucket.mealCount += 1;
      }
    }

    return dates.map((d) => {
      const b = agg.get(d)!;
      return {
        ...b,
        calories: Math.round(b.calories),
        protein: Math.round(b.protein * 10) / 10,
        carbs: Math.round(b.carbs * 10) / 10,
        fat: Math.round(b.fat * 10) / 10,
      };
    });
  }, [days, meals, today]);

  const defaultSelectedDate = useMemo(() => {
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (buckets[i].calories > 0) return buckets[i].date;
    }
    return buckets[buckets.length - 1]?.date ?? today;
  }, [buckets, today]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultSelectedDate);

  useEffect(() => {
    if (!buckets.some((b) => b.date === selectedDate)) {
      setSelectedDate(defaultSelectedDate);
    }
  }, [buckets, defaultSelectedDate, selectedDate]);

  const activeBucket =
    buckets.find((b) => b.date === selectedDate) ?? buckets[buckets.length - 1];

  const maxDayCal = useMemo(
    () => buckets.reduce((max, b) => Math.max(max, b.calories), 0),
    [buckets]
  );

  // Nice Y-axis ceiling so target line & tallest bar both have breathing room
  const yMax = useMemo(() => {
    const raw = Math.max(safeTarget * 1.25, maxDayCal * 1.15, 600);
    return Math.ceil(raw / 200) * 200;
  }, [maxDayCal, safeTarget]);

  // SVG Coordinate System (dedicated right gutter keeps target label clear of bars)
  const svgWidth = 340;
  const svgHeight = 166;
  const padLeft = 6;
  const padRight = 58;
  const padTop = 18;
  const padBottom = 24;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const targetY = padTop + plotHeight * (1 - Math.min(1, safeTarget / yMax));
  const colWidth = plotWidth / buckets.length;
  const barWidth = days === 7 ? Math.min(26, colWidth * 0.56) : Math.max(5.5, colWidth * 0.64);
  const barRadius = days === 7 ? 7 : 3;

  const tickIndices = useMemo(() => {
    if (days === 7) return new Set([0, 1, 2, 3, 4, 5, 6]);
    return new Set([0, 7, 14, 21, buckets.length - 1]);
  }, [buckets.length, days]);

  const diffFromTarget = activeBucket ? activeBucket.calories - safeTarget : 0;

  return (
    <section
      aria-label="每日热量摄入柱状图"
      className="card-surface rounded-[24px] p-4"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-[15px] font-bold text-[var(--text)]">热量摄入趋势</h2>
          <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
            点击柱状条查看当日明细
          </p>
        </div>

        <div className="flex items-center gap-2.5 text-[10px] font-medium text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: 'var(--emerald)' }}
            />
            达标
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: 'var(--danger)' }}
            />
            超标
          </span>
        </div>
      </div>

      {/* Interactive Selected Day Callout */}
      {activeBucket && (
        <div
          className="rounded-[16px] px-3.5 py-2.5 mb-3 flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--surface-subtle)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {formatFullDateLabel(activeBucket.date, today)}
              </span>
              {activeBucket.mealCount > 0 && (
                <span className="text-[10px] text-[var(--text-tertiary)] tabular-nums">
                  ({activeBucket.mealCount} 餐)
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--protein)' }}
                />
                蛋白 {Math.round(activeBucket.protein)}g
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--carbs)' }}
                />
                碳水 {Math.round(activeBucket.carbs)}g
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--fat)' }}
                />
                脂肪 {Math.round(activeBucket.fat)}g
              </span>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            {activeBucket.calories > 0 ? (
              <>
                <div className="flex items-baseline justify-end gap-0.5">
                  <span className="text-[18px] font-bold leading-none text-[var(--text)]">
                    {activeBucket.calories}
                  </span>
                  <span className="text-[10px] font-medium text-[var(--text-tertiary)]">
                    kcal
                  </span>
                </div>
                <span
                  className="text-[10px] font-semibold block mt-0.5"
                  style={{
                    color:
                      diffFromTarget > safeTarget * 0.05
                        ? 'var(--danger)'
                        : 'var(--emerald)',
                  }}
                >
                  {diffFromTarget > 0
                    ? `超目标 +${diffFromTarget}`
                    : `余 ${Math.abs(diffFromTarget)} kcal`}
                </span>
              </>
            ) : (
              <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
                当日未记录
              </span>
            )}
          </div>
        </div>
      )}

      {/* Responsive SVG Bar Chart */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`近 ${days} 天每日热量摄入柱状图`}
        >
          {/* Baseline & subtle mid gridline */}
          <line
            x1={padLeft}
            x2={svgWidth - padRight}
            y1={padTop + plotHeight}
            y2={padTop + plotHeight}
            stroke="var(--border-strong)"
            strokeWidth={1}
          />
          <line
            x1={padLeft}
            x2={svgWidth - padRight}
            y1={padTop + plotHeight * 0.5}
            y2={padTop + plotHeight * 0.5}
            stroke="var(--border)"
            strokeWidth={1}
          />

          {/* Dashed Target Reference Line + Gutter Badge */}
          <line
            x1={padLeft}
            x2={svgWidth - padRight}
            y1={targetY}
            y2={targetY}
            stroke="var(--text-tertiary)"
            strokeWidth={1.1}
            strokeDasharray="4 4"
            opacity={0.75}
          />
          <g>
            <rect
              x={svgWidth - padRight + 3}
              y={Math.min(padTop + plotHeight - 18, Math.max(2, targetY - 9))}
              width={53}
              height={18}
              rx={9}
              fill="var(--surface-subtle)"
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text
              x={svgWidth - padRight + 29.5}
              y={Math.min(padTop + plotHeight - 5.5, Math.max(14.5, targetY + 3.5))}
              textAnchor="middle"
              fill="var(--text-secondary)"
              fontSize="8.8"
              fontWeight="600"
              className="tabular-nums"
            >
              目标 {safeTarget}
            </text>
          </g>

          {/* Bars + Generous Touch Hit Areas */}
          {buckets.map((bucket, idx) => {
            const colX = padLeft + idx * colWidth;
            const centerX = colX + colWidth / 2;
            const barX = centerX - barWidth / 2;
            const isSelected = bucket.date === activeBucket?.date;
            const hasValue = bucket.calories > 0;
            const isOver = bucket.calories > safeTarget * 1.05;

            const rawHeight = hasValue
              ? Math.max(6, (bucket.calories / yMax) * plotHeight)
              : 4;
            const barHeight = Math.min(plotHeight, rawHeight);
            const barY = padTop + plotHeight - barHeight;

            const fillColor = !hasValue
              ? 'var(--surface-subtle)'
              : isOver
                ? 'var(--danger)'
                : 'var(--emerald)';

            const barOpacity = !hasValue
              ? isSelected
                ? 1
                : 0.75
              : isSelected
                ? 1
                : 0.48;

            return (
              <g
                key={bucket.date}
                onClick={() => {
                  onHaptic?.();
                  setSelectedDate(bucket.date);
                }}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${bucket.date} 摄入 ${bucket.calories} 千卡`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onHaptic?.();
                    setSelectedDate(bucket.date);
                  }
                }}
              >
                {/* Invisible full-column touch target */}
                <rect
                  x={colX}
                  y={padTop - 4}
                  width={colWidth}
                  height={plotHeight + padBottom + 4}
                  fill="transparent"
                />

                {/* Active column soft highlight */}
                {isSelected && (
                  <rect
                    x={barX - (days === 7 ? 3 : 1.5)}
                    y={padTop}
                    width={barWidth + (days === 7 ? 6 : 3)}
                    height={plotHeight}
                    rx={barRadius + 2}
                    fill="var(--surface-subtle)"
                    opacity={0.7}
                  />
                )}

                {/* Bar body */}
                <rect
                  x={barX}
                  y={barY}
                  width={barWidth}
                  height={barHeight}
                  rx={barRadius}
                  fill={fillColor}
                  opacity={barOpacity}
                  style={{
                    transition: 'y 320ms ease, height 320ms ease, opacity 180ms ease',
                  }}
                />

                {/* Selected top dot indicator for crisp feedback */}
                {isSelected && hasValue && (
                  <circle
                    cx={centerX}
                    cy={Math.max(padTop + 3, barY - 5)}
                    r={days === 7 ? 2.6 : 2}
                    fill={fillColor}
                  />
                )}

                {/* X-axis tick labels */}
                {tickIndices.has(idx) && (
                  <text
                    x={centerX}
                    y={svgHeight - 6}
                    textAnchor="middle"
                    fill={isSelected ? 'var(--text)' : 'var(--text-tertiary)'}
                    fontSize="10"
                    fontWeight={isSelected ? '700' : '500'}
                    className="tabular-nums"
                  >
                    {formatAxisLabel(bucket.date, days, today)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

export default CalorieTrendChart;
