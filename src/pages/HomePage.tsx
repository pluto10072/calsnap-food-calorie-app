import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Flame,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AI_PROVIDER_PRESETS,
  calculateStreakDays,
  GOAL_MODE_LABELS,
} from '../services/nutritionCalc';
import DateStrip from '../components/home/DateStrip';
import CalorieHeroCard from '../components/home/CalorieHeroCard';
import MacroRingCards from '../components/home/MacroRingCards';
import WaterCard from '../components/home/WaterCard';
import MealTimeline from '../components/home/MealTimeline';
import MealDetailModal from '../components/home/MealDetailModal';

const HomePage: React.FC = () => {
  const {
    profile,
    aiConfig,
    settings,
    resolvedTheme,
    meals,
    selectedDate,
    setSelectedDate,
    setActiveTab,
    openCapture,
    setEditingMeal,
    addWater,
    getWaterForDate,
    getMealsForDate,
    updateSettings,
    triggerHaptic,
  } = useApp();

  const [dismissedSetup, setDismissedSetup] = useState(false);

  const dayMeals = useMemo(
    () => getMealsForDate(selectedDate),
    [getMealsForDate, selectedDate]
  );

  const dayTotals = useMemo(() => {
    let calories = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    for (const meal of dayMeals) {
      calories += meal.totalCalories;
      protein += meal.totalProtein;
      carbs += meal.totalCarbs;
      fat += meal.totalFat;
    }
    return { calories, protein, carbs, fat };
  }, [dayMeals]);

  const waterMl = getWaterForDate(selectedDate);
  const streakDays = useMemo(() => calculateStreakDays(meals), [meals]);

  const aiChipLabel = useMemo(() => {
    if (aiConfig.provider === 'demo') {
      return '演示模式 · 配免费Key';
    }
    const modelName = aiConfig.model?.trim();
    if (modelName) {
      return modelName.length > 22 ? `${modelName.slice(0, 20)}…` : modelName;
    }
    return AI_PROVIDER_PRESETS[aiConfig.provider]?.shortName ?? 'AI 已就绪';
  }, [aiConfig.model, aiConfig.provider]);

  const handleToggleTheme = () => {
    triggerHaptic(6);
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    void updateSettings({ theme: nextTheme });
  };

  return (
    <div className="px-4 pt-3 pb-4 space-y-4">
      {/* Top Header */}
      <header className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* Brand Mark */}
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-[12px] flex items-center justify-center relative shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <Flame
                className="w-[19px] h-[19px]"
                strokeWidth={2.3}
                style={{ color: 'var(--emerald)' }}
              />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <h1 className="text-[20px] font-extrabold tracking-tight leading-none text-[var(--text)]">
                  食刻
                </h1>
                <span className="text-[11px] font-semibold tracking-wider uppercase text-[var(--text-tertiary)]">
                  CalSnap
                </span>
              </div>
            </div>
          </div>

          {/* Right Controls: Streak Pill + Theme Toggle */}
          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center gap-1 rounded-full px-3 h-8 text-[12px] font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                boxShadow: 'var(--shadow-card)',
              }}
              aria-label={`连续打卡 ${streakDays} 天`}
            >
              <Flame
                className="w-3.5 h-3.5"
                strokeWidth={2.4}
                style={{
                  color: streakDays > 0 ? 'var(--carbs)' : 'var(--text-tertiary)',
                }}
              />
              <span>连续 {streakDays} 天</span>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={resolvedTheme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
              className="press-scale w-8 h-8 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4" strokeWidth={2.1} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={2.1} />
              )}
            </button>
          </div>
        </div>

        {/* Interactive AI Status Chip + Current Goal Mode */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(6);
              setActiveTab('settings');
            }}
            className="press-scale inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-2 py-1 text-[11px] font-semibold max-w-[68%]"
            style={{
              backgroundColor:
                aiConfig.provider === 'demo'
                  ? 'color-mix(in srgb, var(--carbs) 13%, var(--surface))'
                  : 'color-mix(in srgb, var(--emerald) 13%, var(--surface))',
              border:
                aiConfig.provider === 'demo'
                  ? '1px solid color-mix(in srgb, var(--carbs) 26%, transparent)'
                  : '1px solid color-mix(in srgb, var(--emerald) 26%, transparent)',
              color:
                aiConfig.provider === 'demo' ? 'var(--carbs)' : 'var(--emerald)',
            }}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span className="truncate">{aiChipLabel}</span>
            <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
          </button>

          <span
            className="text-[11px] font-medium tabular-nums shrink-0"
            style={{ color: 'var(--text-tertiary)' }}
          >
            {GOAL_MODE_LABELS[profile.goalMode]} · {profile.dailyCalories} kcal
          </span>
        </div>
      </header>

      {/* Interactive 7-Day Date Strip */}
      <DateStrip
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        meals={meals}
        dailyCalorieGoal={profile.dailyCalories}
        onHaptic={() => triggerHaptic(6)}
      />

      {/* Subtle Dismissible First-Time Setup Card */}
      {!profile.onboarded && !dismissedSetup && (
        <section
          aria-label="个性化目标设置引导"
          className="card-surface rounded-[20px] p-3.5 flex items-center gap-3 animate-fade-in"
        >
          <div
            className="w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
              color: 'var(--emerald)',
            }}
          >
            <SlidersHorizontal className="w-4 h-4" strokeWidth={2.2} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-bold text-[var(--text)] leading-snug">
              定制你的专属热量与营养目标
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
              按身高体重自动计算 BMR / TDEE
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setActiveTab('settings');
              }}
              className="press-scale rounded-full px-3 h-7 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              去设置
            </button>
            <button
              type="button"
              onClick={() => setDismissedSetup(true)}
              aria-label="暂时关闭提示"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-tertiary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Hero Calorie Ring Card */}
      <CalorieHeroCard
        consumed={dayTotals.calories}
        target={profile.dailyCalories}
        mealCount={dayMeals.length}
      />

      {/* 3 Macro Ring Cards */}
      <MacroRingCards
        protein={dayTotals.protein}
        carbs={dayTotals.carbs}
        fat={dayTotals.fat}
        targetProtein={profile.dailyProtein}
        targetCarbs={profile.dailyCarbs}
        targetFat={profile.dailyFat}
      />

      {/* Compact Hydration Tracker */}
      <WaterCard
        amountMl={waterMl}
        targetMl={profile.dailyWaterMl}
        onAddWater={(delta) => void addWater(delta, selectedDate)}
      />

      {/* Today's / Selected Date Meal Timeline */}
      <MealTimeline
        selectedDate={selectedDate}
        meals={dayMeals}
        showHealthScore={settings.showHealthScore}
        onSelectMeal={(meal) => setEditingMeal(meal)}
        onOpenCapture={openCapture}
        onHaptic={() => triggerHaptic(6)}
      />

      {/* Meal Detail & Live Portion Editor Bottom Sheet */}
      <MealDetailModal />
    </div>
  );
};

export default HomePage;
