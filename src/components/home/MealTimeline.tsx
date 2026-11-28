import React, { useMemo, useState } from 'react';
import {
  Apple,
  Camera,
  ChevronRight,
  Clock,
  Coffee,
  MessageSquareText,
  Moon,
  Search,
  Soup,
  Sparkles,
  Utensils,
} from 'lucide-react';
import type { CaptureMode, MealRecord, MealType } from '../../types';
import { getLocalDateStr, MEAL_TYPE_LABELS } from '../../services/nutritionCalc';

interface MealTimelineProps {
  selectedDate: string;
  meals: MealRecord[];
  showHealthScore: boolean;
  onSelectMeal: (meal: MealRecord) => void;
  onOpenCapture: (mode: CaptureMode, date: string) => void;
  onHaptic?: () => void;
}

type MealFilter = 'all' | MealType;

const FILTER_OPTIONS: Array<{ id: MealFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
  { id: 'snack', label: '加餐' },
  { id: 'late_night', label: '夜宵' },
];

function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatDateHeading(dateStr: string): string {
  const today = getLocalDateStr();
  if (dateStr === today) return '今日饮食';
  const [, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return `${m}月${d}日 饮食`;
}

function getMealTileStyle(mealType: MealType): {
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tint: string;
} {
  switch (mealType) {
    case 'breakfast':
      return { Icon: Coffee, tint: 'var(--carbs)' };
    case 'lunch':
      return { Icon: Utensils, tint: 'var(--emerald)' };
    case 'dinner':
      return { Icon: Soup, tint: 'var(--protein)' };
    case 'snack':
      return { Icon: Apple, tint: 'var(--fat)' };
    case 'late_night':
      return { Icon: Moon, tint: 'var(--water)' };
  }
}

export const MealTimeline: React.FC<MealTimelineProps> = ({
  selectedDate,
  meals,
  showHealthScore,
  onSelectMeal,
  onOpenCapture,
  onHaptic,
}) => {
  const [filter, setFilter] = useState<MealFilter>('all');

  const counts = useMemo(() => {
    const map: Record<MealFilter, number> = {
      all: meals.length,
      breakfast: 0,
      lunch: 0,
      dinner: 0,
      snack: 0,
      late_night: 0,
    };
    for (const m of meals) {
      map[m.mealType] += 1;
    }
    return map;
  }, [meals]);

  const filteredMeals = useMemo(() => {
    if (filter === 'all') return meals;
    return meals.filter((m) => m.mealType === filter);
  }, [filter, meals]);

  const heading = formatDateHeading(selectedDate);

  return (
    <section aria-label={heading}>
      {/* Section Header */}
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-[17px] font-bold tracking-tight text-[var(--text)]">
            {heading}
          </h2>
          {meals.length > 0 && (
            <span
              className="tabular-nums text-[11px] font-semibold rounded-full px-2 py-0.5"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {meals.length} 餐
            </span>
          )}
        </div>

        {meals.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenCapture('camera', selectedDate)}
            className="press-scale inline-flex items-center gap-1 text-[12px] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>+ 记一餐</span>
          </button>
        )}
      </div>

      {/* Filter Pills */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-2.5 -mx-4 px-4">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const count = counts[opt.id];
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onHaptic?.();
                setFilter(opt.id);
              }}
              aria-pressed={active}
              className="press-scale shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                border: active ? '1px solid transparent' : '1px solid var(--border)',
              }}
            >
              <span>{opt.label}</span>
              {count > 0 && opt.id !== 'all' && (
                <span
                  className="tabular-nums text-[10px]"
                  style={{ opacity: active ? 0.8 : 0.65 }}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Empty States or Meal Cards */}
      {meals.length === 0 ? (
        <div className="card-surface rounded-[24px] px-5 py-7 text-center animate-fade-in">
          <div
            className="mx-auto w-12 h-12 rounded-[16px] flex items-center justify-center mb-3"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
            }}
          >
            <Utensils className="w-5 h-5" strokeWidth={2} />
          </div>
          <h3 className="text-[15px] font-bold text-[var(--text)]">
            还没有记录饮食
          </h3>
          <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
            拍一张餐盘照或输入菜名，自动拆分中餐热量与三大营养素
          </p>

          <button
            type="button"
            onClick={() => onOpenCapture('camera', selectedDate)}
            className="press-scale mt-4 w-full h-11 rounded-full inline-flex items-center justify-center gap-2 text-[14px] font-semibold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <Camera className="w-[18px] h-[18px]" strokeWidth={2.2} />
            <span>拍照识别这一餐</span>
          </button>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenCapture('search', selectedDate)}
              className="press-scale h-9 rounded-full inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
              }}
            >
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              <span>搜中餐食库</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCapture('text', selectedDate)}
              className="press-scale h-9 rounded-full inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
              }}
            >
              <MessageSquareText className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              <span>一句话速记</span>
            </button>
          </div>
        </div>
      ) : filteredMeals.length === 0 ? (
        <div className="card-surface rounded-[22px] p-5 text-center animate-fade-in">
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            当前筛选「{FILTER_OPTIONS.find((f) => f.id === filter)?.label}」暂无记录
          </p>
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="press-scale rounded-full px-3.5 py-1.5 text-[12px] font-semibold"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
              }}
            >
              查看全部
            </button>
            <button
              type="button"
              onClick={() => onOpenCapture('camera', selectedDate)}
              className="press-scale rounded-full px-3.5 py-1.5 text-[12px] font-semibold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              添加记录
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredMeals.map((meal) => {
            const tile = getMealTileStyle(meal.mealType);
            const TileIcon = tile.Icon;
            const dishSummary = meal.items.map((item) => item.name).join(' · ');

            return (
              <button
                key={meal.id}
                type="button"
                onClick={() => {
                  onHaptic?.();
                  onSelectMeal(meal);
                }}
                className="card-surface press-scale w-full rounded-[22px] p-3 text-left flex items-center gap-3 transition-shadow"
              >
                {/* Photo thumbnail or styled food tile */}
                {meal.imageThumb ? (
                  <div
                    className="w-[72px] h-[72px] rounded-[16px] shrink-0 overflow-hidden"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <img
                      src={meal.imageThumb}
                      alt={meal.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className="w-[72px] h-[72px] rounded-[16px] shrink-0 flex flex-col items-center justify-center gap-1"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${tile.tint} 12%, var(--surface-subtle))`,
                      color: tile.tint,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <TileIcon className="w-6 h-6" strokeWidth={2} />
                    <span className="text-[10px] font-semibold opacity-90">
                      {MEAL_TYPE_LABELS[meal.mealType]}
                    </span>
                  </div>
                )}

                {/* Meal metadata & macros */}
                <div className="flex-1 min-w-0">
                  {/* Title + kcal */}
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-[var(--text)] truncate leading-snug">
                      {meal.title}
                    </h3>
                    <div className="shrink-0 flex items-baseline gap-0.5 tabular-nums">
                      <span className="text-[16px] font-bold text-[var(--text)] leading-none">
                        {Math.round(meal.totalCalories)}
                      </span>
                      <span className="text-[10px] font-medium text-[var(--text-tertiary)]">
                        kcal
                      </span>
                    </div>
                  </div>

                  {/* Time + mealType pill + health score badge */}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] tabular-nums"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      <Clock className="w-3 h-3" />
                      {formatTime(meal.timestamp)}
                    </span>

                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {MEAL_TYPE_LABELS[meal.mealType]}
                    </span>

                    {showHealthScore && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--emerald) 14%, transparent)',
                          color: 'var(--emerald)',
                        }}
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        健康分 {meal.healthScore}/10
                      </span>
                    )}
                  </div>

                  {/* Recognized dishes summary */}
                  {dishSummary && (
                    <p className="mt-1.5 text-[12px] text-[var(--text-secondary)] truncate leading-snug">
                      {dishSummary}
                    </p>
                  )}

                  {/* Compact P / C / F dots + grams */}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--protein)' }}
                        />
                        蛋白 {Math.round(meal.totalProtein)}g
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--carbs)' }}
                        />
                        碳水 {Math.round(meal.totalCarbs)}g
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--fat)' }}
                        />
                        脂肪 {Math.round(meal.totalFat)}g
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[var(--text-tertiary)]" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default MealTimeline;
