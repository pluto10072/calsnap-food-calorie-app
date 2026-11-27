import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { MealRecord } from '../../types';
import { getDateRangeStrings, getLocalDateStr } from '../../services/nutritionCalc';

interface DateStripProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  meals: MealRecord[];
  dailyCalorieGoal: number;
  onHaptic?: () => void;
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'];

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2025, (m || 1) - 1, d || 1, 12, 0, 0);
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return getLocalDateStr(d);
}

function daysBetween(fromStr: string, toStr: string): number {
  const a = parseLocalDate(fromStr).getTime();
  const b = parseLocalDate(toStr).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function formatMonthLabel(dates: string[]): string {
  if (dates.length === 0) return '';
  const first = parseLocalDate(dates[0]);
  const last = parseLocalDate(dates[dates.length - 1]);
  const fMonth = first.getMonth() + 1;
  const lMonth = last.getMonth() + 1;
  if (fMonth === lMonth) {
    return `${last.getFullYear()}年${lMonth}月`;
  }
  return `${fMonth}月 – ${lMonth}月`;
}

export const DateStrip: React.FC<DateStripProps> = ({
  selectedDate,
  onSelectDate,
  meals,
  dailyCalorieGoal,
  onHaptic,
}) => {
  const today = getLocalDateStr();
  // Window end date: defaults to today so the 7-day strip shows the past 6 days + today
  const [windowEndDate, setWindowEndDate] = useState<string>(today);
  const prevSelectedDateRef = useRef<string>(selectedDate);

  // Only re-center the 7-day window when selectedDate itself changes externally
  // so browsing earlier weeks with `<` / `>` never snaps back.
  useEffect(() => {
    if (prevSelectedDateRef.current === selectedDate) return;
    prevSelectedDateRef.current = selectedDate;

    setWindowEndDate((currEnd) => {
      const diffFromEnd = daysBetween(selectedDate, currEnd);
      if (diffFromEnd >= 0 && diffFromEnd <= 6) {
        return currEnd;
      }
      const targetEnd = selectedDate > today ? today : selectedDate;
      const daysToToday = daysBetween(targetEnd, today);
      return daysToToday <= 6 ? today : targetEnd;
    });
  }, [selectedDate, today]);

  const dates = useMemo(() => getDateRangeStrings(windowEndDate, 7), [windowEndDate]);

  const caloriesByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const meal of meals) {
      map.set(meal.date, (map.get(meal.date) ?? 0) + meal.totalCalories);
    }
    return map;
  }, [meals]);

  const canGoNext = windowEndDate < today;
  const showBackToToday = selectedDate !== today || windowEndDate !== today;

  const handlePrevWeek = () => {
    onHaptic?.();
    const nextEnd = shiftDateStr(windowEndDate, -7);
    setWindowEndDate(nextEnd);
  };

  const handleNextWeek = () => {
    if (!canGoNext) return;
    onHaptic?.();
    const candidate = shiftDateStr(windowEndDate, 7);
    setWindowEndDate(candidate > today ? today : candidate);
  };

  const handleBackToToday = () => {
    onHaptic?.();
    setWindowEndDate(today);
    onSelectDate(today);
  };

  return (
    <section aria-label="日期选择" className="select-none">
      {/* Subtle month + week navigation row */}
      <div className="flex items-center justify-between mb-2 px-0.5">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-semibold tracking-wide text-[var(--text-secondary)]">
            {formatMonthLabel(dates)}
          </span>
          {showBackToToday && (
            <button
              type="button"
              onClick={handleBackToToday}
              className="press-scale inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
              }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>回到今天</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevWeek}
            aria-label="上一周"
            className="press-scale w-7 h-7 rounded-full flex items-center justify-center transition-colors"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNextWeek}
            disabled={!canGoNext}
            aria-label="下一周"
            className="press-scale w-7 h-7 rounded-full flex items-center justify-center transition-opacity disabled:opacity-30"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 7-day interactive pill strip */}
      <div className="grid grid-cols-7 gap-1.5">
        {dates.map((dateStr) => {
          const d = parseLocalDate(dateStr);
          const weekday = WEEKDAY_CN[d.getDay()];
          const dayNum = d.getDate();
          const isSelected = dateStr === selectedDate;
          const isToday = dateStr === today;
          const dayCal = caloriesByDate.get(dateStr) ?? 0;
          const hasMeals = dayCal > 0;
          const isOver = hasMeals && dailyCalorieGoal > 0 && dayCal > dailyCalorieGoal * 1.08;

          const dotColor = isSelected
            ? isOver
              ? 'var(--danger)'
              : 'var(--emerald)'
            : isOver
              ? 'var(--danger)'
              : 'var(--emerald)';

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => {
                onHaptic?.();
                onSelectDate(dateStr);
              }}
              aria-pressed={isSelected}
              aria-label={`${d.getMonth() + 1}月${dayNum}日 周${weekday}${isToday ? ' 今天' : ''}`}
              className="press-scale flex flex-col items-center justify-center py-2 rounded-[18px] transition-all relative"
              style={{
                backgroundColor: isSelected ? 'var(--accent)' : 'var(--surface)',
                color: isSelected ? 'var(--accent-fg)' : 'var(--text)',
                border: isSelected
                  ? '1px solid transparent'
                  : isToday
                    ? '1px solid var(--border-strong)'
                    : '1px solid var(--border)',
                boxShadow: isSelected ? 'var(--shadow-card)' : 'none',
              }}
            >
              <span
                className="text-[11px] font-medium leading-none mb-1.5"
                style={{
                  color: isSelected
                    ? 'var(--accent-fg)'
                    : isToday
                      ? 'var(--text)'
                      : 'var(--text-tertiary)',
                  opacity: isSelected ? 0.78 : 1,
                }}
              >
                {isToday ? '今' : weekday}
              </span>
              <span className="tabular-nums text-[15px] font-bold leading-none">
                {dayNum}
              </span>
              <div className="h-2.5 flex items-center justify-center mt-1">
                {hasMeals ? (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: dotColor }}
                  />
                ) : (
                  <span
                    className="w-1 h-1 rounded-full"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--accent-fg)'
                        : 'var(--border-strong)',
                      opacity: isSelected ? 0.25 : 0.4,
                    }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default DateStrip;
