import React, { useMemo } from 'react';
import type { MealRecord, UserProfile } from '../../types';
import { getDateRangeStrings, getLocalDateStr } from '../../services/nutritionCalc';

interface MacroSplitCardProps {
  days: 7 | 30;
  meals: MealRecord[];
  profile: UserProfile;
}

interface MacroSlice {
  key: 'protein' | 'carbs' | 'fat';
  label: string;
  color: string;
  actualPct: number;
  targetPct: number;
  avgGrams: number;
  targetGrams: number;
}

export const MacroSplitCard: React.FC<MacroSplitCardProps> = ({
  days,
  meals,
  profile,
}) => {
  const analysis = useMemo(() => {
    const validDates = new Set(getDateRangeStrings(getLocalDateStr(), days));
    const loggedDates = new Set<string>();

    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;
    let totalCalories = 0;

    for (const meal of meals) {
      if (!validDates.has(meal.date)) continue;
      loggedDates.add(meal.date);
      totalProtein += meal.totalProtein;
      totalCarbs += meal.totalCarbs;
      totalFat += meal.totalFat;
      totalCalories += meal.totalCalories;
    }

    const activeDays = loggedDates.size;
    const pKcal = totalProtein * 4;
    const cKcal = totalCarbs * 4;
    const fKcal = totalFat * 9;
    const macroTotalKcal = pKcal + cKcal + fKcal;

    const targetPKcal = Math.max(0, profile.dailyProtein) * 4;
    const targetCKcal = Math.max(0, profile.dailyCarbs) * 4;
    const targetFKcal = Math.max(0, profile.dailyFat) * 9;
    const targetMacroKcal = Math.max(1, targetPKcal + targetCKcal + targetFKcal);

    const targetPPct = Math.round((targetPKcal / targetMacroKcal) * 100);
    const targetCPct = Math.round((targetCKcal / targetMacroKcal) * 100);
    const targetFPct = Math.max(0, 100 - targetPPct - targetCPct);

    let actualPPct = 0;
    let actualCPct = 0;
    let actualFPct = 0;

    if (macroTotalKcal > 0) {
      actualPPct = Math.round((pKcal / macroTotalKcal) * 100);
      actualCPct = Math.min(100 - actualPPct, Math.round((cKcal / macroTotalKcal) * 100));
      actualFPct = Math.max(0, 100 - actualPPct - actualCPct);
    }

    const slices: MacroSlice[] = [
      {
        key: 'protein',
        label: '蛋白质',
        color: 'var(--protein)',
        actualPct: actualPPct,
        targetPct: targetPPct,
        avgGrams: activeDays > 0 ? Math.round(totalProtein / activeDays) : 0,
        targetGrams: Math.round(profile.dailyProtein),
      },
      {
        key: 'carbs',
        label: '碳水',
        color: 'var(--carbs)',
        actualPct: actualCPct,
        targetPct: targetCPct,
        avgGrams: activeDays > 0 ? Math.round(totalCarbs / activeDays) : 0,
        targetGrams: Math.round(profile.dailyCarbs),
      },
      {
        key: 'fat',
        label: '脂肪',
        color: 'var(--fat)',
        actualPct: actualFPct,
        targetPct: targetFPct,
        avgGrams: activeDays > 0 ? Math.round(totalFat / activeDays) : 0,
        targetGrams: Math.round(profile.dailyFat),
      },
    ];

    return {
      hasData: macroTotalKcal > 0,
      activeDays,
      avgCalories: activeDays > 0 ? Math.round(totalCalories / activeDays) : 0,
      slices,
    };
  }, [days, meals, profile]);

  // SVG Donut Geometry
  const size = 124;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const arcSegments = useMemo(() => {
    if (!analysis.hasData) return [];
    const nonZero = analysis.slices.filter((s) => s.actualPct > 0);
    const gapPx = nonZero.length > 1 ? 3.5 : 0;

    let cumulativeLength = 0;
    return nonZero.map((slice) => {
      const rawLength = (slice.actualPct / 100) * circumference;
      const visibleLength = Math.max(2, rawLength - gapPx);
      const offset = -cumulativeLength;
      cumulativeLength += rawLength;
      return {
        ...slice,
        dashArray: `${visibleLength} ${circumference - visibleLength}`,
        dashOffset: offset,
      };
    });
  }, [analysis.hasData, analysis.slices, circumference]);

  return (
    <section
      aria-label="三大营养素供能占比"
      className="card-surface rounded-[24px] p-4"
    >
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div>
          <h2 className="text-[15px] font-bold text-[var(--text)]">三大营养素占比</h2>
          <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
            按热量权重计算（蛋白4 · 碳水4 · 脂肪9 kcal/g）
          </p>
        </div>
        {analysis.activeDays > 0 && (
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums shrink-0"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            统计 {analysis.activeDays} 天
          </span>
        )}
      </div>

      <div className="flex items-center gap-4">
        {/* Custom SVG Donut Chart */}
        <div
          className="relative shrink-0 inline-flex items-center justify-center"
          style={{ width: size, height: size }}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90 block"
            role="img"
            aria-label="营养素热量供能环形图"
          >
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="var(--surface-subtle)"
              strokeWidth={strokeWidth}
            />
            {arcSegments.map((seg) => (
              <circle
                key={seg.key}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="butt"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                style={{
                  transition:
                    'stroke-dasharray 500ms cubic-bezier(0.22, 1, 0.36, 1), stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            ))}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            {analysis.hasData ? (
              <>
                <span className="tabular-nums text-[19px] font-bold leading-none text-[var(--text)]">
                  {analysis.avgCalories}
                </span>
                <span className="text-[10px] font-medium text-[var(--text-tertiary)] mt-1">
                  日均 kcal
                </span>
              </>
            ) : (
              <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
                暂无记录
              </span>
            )}
          </div>
        </div>

        {/* Macro Breakdown Legend + Target Comparison */}
        <div className="flex-1 min-w-0 space-y-3">
          {analysis.slices.map((slice) => (
            <div key={slice.key}>
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  {slice.label}
                </span>
                <div className="tabular-nums flex items-baseline gap-1.5">
                  <span className="font-bold text-[var(--text)]">
                    {analysis.hasData ? `${slice.actualPct}%` : '—'}
                  </span>
                  <span className="text-[10px] text-[var(--text-tertiary)]">
                    目标 {slice.targetPct}%
                  </span>
                </div>
              </div>

              {/* Comparison Track with Target Marker */}
              <div
                className="relative mt-1.5 h-1.5 rounded-full overflow-visible"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${analysis.hasData ? slice.actualPct : 0}%`,
                    backgroundColor: slice.color,
                  }}
                />
                <span
                  title={`目标占比 ${slice.targetPct}%`}
                  className="absolute top-1/2 -translate-y-1/2 w-[2px] h-2.5 rounded-full"
                  style={{
                    left: `${Math.min(98, Math.max(2, slice.targetPct))}%`,
                    backgroundColor: 'var(--text-secondary)',
                    opacity: 0.7,
                  }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between text-[10px] tabular-nums text-[var(--text-tertiary)]">
                <span>日均 {slice.avgGrams}g</span>
                <span>目标 {slice.targetGrams}g/天</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default MacroSplitCard;
