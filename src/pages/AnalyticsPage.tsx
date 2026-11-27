import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateStreakDays,
  getDateRangeStrings,
  getLocalDateStr,
} from '../services/nutritionCalc';
import CalorieTrendChart from '../components/analytics/CalorieTrendChart';
import MacroSplitCard from '../components/analytics/MacroSplitCard';
import WeightTrendCard from '../components/analytics/WeightTrendCard';

type RangeDays = 7 | 30;

const AnalyticsPage: React.FC = () => {
  const {
    profile,
    meals,
    weights,
    logWeight,
    showToast,
    triggerHaptic,
  } = useApp();

  const [rangeDays, setRangeDays] = useState<RangeDays>(7);

  const summary = useMemo(() => {
    const dateList = getDateRangeStrings(getLocalDateStr(), rangeDays);
    const dateSet = new Set(dateList);
    const dailyCalories = new Map<string, number>();

    let healthSum = 0;
    let mealCount = 0;

    for (const meal of meals) {
      if (!dateSet.has(meal.date)) continue;
      dailyCalories.set(
        meal.date,
        (dailyCalories.get(meal.date) ?? 0) + meal.totalCalories
      );
      healthSum += meal.healthScore;
      mealCount += 1;
    }

    const loggedDays = dailyCalories.size;
    let totalCal = 0;
    let onTargetDays = 0;

    const target = Math.max(100, profile.dailyCalories);
    dailyCalories.forEach((cal) => {
      totalCal += cal;
      if (profile.goalMode === 'gain') {
        if (cal >= target * 0.9 && cal <= target * 1.15) {
          onTargetDays += 1;
        }
      } else {
        if (cal >= target * 0.6 && cal <= target * 1.05) {
          onTargetDays += 1;
        }
      }
    });

    const avgCalories = loggedDays > 0 ? Math.round(totalCal / loggedDays) : 0;
    const avgHealthScore =
      mealCount > 0 ? Math.round((healthSum / mealCount) * 10) / 10 : null;
    const streakDays = calculateStreakDays(meals);

    return {
      loggedDays,
      avgCalories,
      onTargetDays,
      streakDays,
      avgHealthScore,
    };
  }, [meals, profile.dailyCalories, profile.goalMode, rangeDays]);

  return (
    <div className="px-4 pt-3 pb-4 space-y-4">
      {/* Header + Segmented Range Switch */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--text)] leading-tight">
            饮食趋势
          </h1>
          <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
            热量节律、营养配比与体重变化
          </p>
        </div>

        <div
          role="tablist"
          aria-label="统计周期"
          className="inline-flex items-center rounded-full p-1 shrink-0"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {([7, 30] as RangeDays[]).map((d) => {
            const active = rangeDays === d;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic(6);
                  setRangeDays(d);
                }}
                className="press-scale rounded-full px-3 h-7 text-[12px] font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                近 {d} 天
              </button>
            );
          })}
        </div>
      </header>

      {/* 4-Metric Summary Grid */}
      <section aria-label="核心统计指标" className="grid grid-cols-2 gap-2.5">
        {/* 1. 日均摄入 */}
        <div className="card-surface rounded-[22px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              日均摄入
            </span>
            <Flame className="w-4 h-4" style={{ color: 'var(--carbs)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-[26px] font-bold leading-none text-[var(--text)]">
              {summary.loggedDays > 0 ? summary.avgCalories : '—'}
            </span>
            {summary.loggedDays > 0 && (
              <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
                kcal
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-tertiary)] tabular-nums">
            已记录 {summary.loggedDays} / {rangeDays} 天
          </p>
        </div>

        {/* 2. 热量达标天数 */}
        <div className="card-surface rounded-[22px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              热量达标天数
            </span>
            <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-[26px] font-bold leading-none text-[var(--text)]">
              {summary.onTargetDays}
            </span>
            <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
              天
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-tertiary)] tabular-nums">
            目标 {profile.dailyCalories} kcal/天
          </p>
        </div>

        {/* 3. 连续打卡 */}
        <div className="card-surface rounded-[22px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              连续打卡
            </span>
            <Award className="w-4 h-4" style={{ color: 'var(--protein)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-[26px] font-bold leading-none text-[var(--text)]">
              {summary.streakDays}
            </span>
            <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
              天
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-tertiary)]">
            {summary.streakDays > 0 ? '状态稳定，继续保持' : '今天记一餐开启打卡'}
          </p>
        </div>

        {/* 4. 平均健康分 */}
        <div className="card-surface rounded-[22px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              平均健康分
            </span>
            <Sparkles className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-[26px] font-bold leading-none text-[var(--text)]">
              {summary.avgHealthScore !== null ? summary.avgHealthScore.toFixed(1) : '—'}
            </span>
            {summary.avgHealthScore !== null && (
              <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
                / 10
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-tertiary)]">
            综合蛋白、蔬果与油量评分
          </p>
        </div>
      </section>

      {/* Calorie Intake Bar Chart */}
      <CalorieTrendChart
        days={rangeDays}
        meals={meals}
        targetCalories={profile.dailyCalories}
        onHaptic={() => triggerHaptic(6)}
      />

      {/* Macro Ratio Donut Card */}
      <MacroSplitCard days={rangeDays} meals={meals} profile={profile} />

      {/* Weight & BMI Trend Card */}
      <WeightTrendCard
        weights={weights}
        profile={profile}
        onLogWeight={logWeight}
        onToast={showToast}
      />
    </div>
  );
};

export default AnalyticsPage;
