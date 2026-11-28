import React, { useEffect, useMemo, useState } from 'react';
import { Check, Flame, Heart, Loader2, Minus, Plus, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  calculateHealthScore,
  dishFromFoodDB,
  getLocalDateStr,
  isOilAdjustableCategory,
  MEAL_TYPE_LABELS,
  recalculateDishItem,
  suggestMealTypeByTime,
} from '../../services/nutritionCalc';
import type { CookingOilLevel, FoodDBItem, MealRecord, MealType } from '../../types';
import { NumericInput } from '../common/NumericInput';

interface QuickLogFoodSheetProps {
  food: FoodDBItem | null;
  onClose: () => void;
}

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'late_night'];

const OIL_OPTIONS: Array<{ value: CookingOilLevel; label: string }> = [
  { value: 'light', label: '少油' },
  { value: 'normal', label: '正常' },
  { value: 'heavy', label: '偏油' },
];

const QuickLogFoodSheet: React.FC<QuickLogFoodSheetProps> = ({ food, onClose }) => {
  const {
    selectedDate,
    favoriteFoodIds,
    toggleFavoriteFood,
    addMeal,
    showToast,
    triggerHaptic,
  } = useApp();

  const [mealType, setMealType] = useState<MealType>(() => suggestMealTypeByTime());
  const [grams, setGrams] = useState(150);
  const [portionLabel, setPortionLabel] = useState('');
  const [oilLevel, setOilLevel] = useState<CookingOilLevel>('normal');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!food) return;
    setMealType(suggestMealTypeByTime());
    setGrams(food.defaultPortion.grams);
    setPortionLabel(food.defaultPortion.label);
    setOilLevel(food.defaultOilLevel ?? 'normal');
  }, [food]);

  useEffect(() => {
    if (!food) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [food]);

  const dishPreview = useMemo(() => {
    if (!food) return null;
    const base = dishFromFoodDB(food, grams, portionLabel || `${grams}g`);
    return recalculateDishItem({ ...base, oilLevel });
  }, [food, grams, oilLevel, portionLabel]);

  if (!food || !dishPreview) return null;

  const isFavorite = favoriteFoodIds.includes(food.id);
  const maxSliderGrams = Math.max(500, Math.round(food.defaultPortion.grams * 3));
  const isToday = selectedDate === getLocalDateStr();

  const handleLog = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const healthScore = calculateHealthScore(
        {
          calories: dishPreview.calories,
          protein: dishPreview.protein,
          carbs: dishPreview.carbs,
          fat: dishPreview.fat,
          fiber: dishPreview.fiber ?? 0,
        },
        [dishPreview]
      );

      const record: MealRecord = {
        id: `meal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        date: selectedDate || getLocalDateStr(),
        timestamp: Date.now(),
        mealType,
        title: food.name,
        items: [dishPreview],
        totalCalories: dishPreview.calories,
        totalProtein: dishPreview.protein,
        totalCarbs: dishPreview.carbs,
        totalFat: dishPreview.fat,
        totalFiber: dishPreview.fiber ?? 0,
        healthScore,
        source: 'quick',
      };

      await addMeal(record);
      showToast(
        `已记入${isToday ? '今日' : selectedDate.slice(5)}${MEAL_TYPE_LABELS[mealType]} · ${dishPreview.calories} kcal`,
        'success'
      );
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '记录失败，请重试', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center animate-fade-in"
      style={{ backgroundColor: 'var(--backdrop)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`记录 ${food.name}`}
    >
      <div
        className="w-full max-w-[430px] max-h-[88dvh] rounded-t-[30px] flex flex-col overflow-hidden animate-sheet-up"
        style={{
          backgroundColor: 'var(--surface)',
          boxShadow: 'var(--shadow-float)',
          borderTop: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        {/* Header */}
        <div className="px-5 pt-1 pb-3 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[19px] font-bold text-[var(--text)] leading-tight truncate">
              {food.name}
            </h3>
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
              每 100g：{food.caloriesPer100g} kcal · 蛋 {food.proteinPer100g}g · 碳{' '}
              {food.carbsPer100g}g · 脂 {food.fatPer100g}g
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void toggleFavoriteFood(food.id)}
              aria-label={isFavorite ? '取消收藏' : '收藏常吃'}
              className="press-scale w-9 h-9 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: isFavorite ? 'var(--protein)' : 'var(--text-secondary)',
              }}
            >
              <Heart className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="press-scale w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-4 space-y-4">
          {/* Live Macro Summary Hero */}
          <div
            className="rounded-[22px] p-4 space-y-3"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <Flame className="w-5 h-5 text-[var(--carbs)] self-center" />
                <span className="text-[34px] leading-none font-bold text-[var(--text)]">
                  {dishPreview.calories}
                </span>
                <span className="text-[13px] text-[var(--text-secondary)] font-medium">kcal</span>
              </div>
              <span
                className="text-[12px] font-semibold px-2.5 py-1 rounded-full tabular-nums"
                style={{
                  backgroundColor: 'var(--surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                {dishPreview.portionGrams}g
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '蛋白质', val: dishPreview.protein, color: 'var(--protein)' },
                { label: '碳水', val: dishPreview.carbs, color: 'var(--carbs)' },
                { label: '脂肪', val: dishPreview.fat, color: 'var(--fat)' },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl px-2.5 py-2 tabular-nums"
                  style={{ backgroundColor: 'var(--surface)' }}
                >
                  <div className="flex items-center gap-1">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: m.color }}
                    />
                    <span className="text-[11px] text-[var(--text-secondary)]">{m.label}</span>
                  </div>
                  <p className="text-[15px] font-bold text-[var(--text)] mt-0.5">
                    {m.val}
                    <span className="text-[11px] font-normal text-[var(--text-tertiary)] ml-0.5">
                      g
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Meal Type Selector */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
              记录到餐别（{isToday ? '今日' : selectedDate}）
            </span>
            <div
              className="grid grid-cols-5 gap-1 p-1 rounded-2xl"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              {MEAL_TYPES.map((mt) => {
                const active = mealType === mt;
                return (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => {
                      triggerHaptic(5);
                      setMealType(mt);
                    }}
                    className="press-scale min-h-[38px] rounded-xl px-1 text-[12.5px] font-semibold whitespace-nowrap transition-all"
                    style={{
                      backgroundColor: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--text)' : 'var(--text-secondary)',
                      boxShadow: active ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    {MEAL_TYPE_LABELS[mt]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Portion Unit Chips */}
          <div className="space-y-2">
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
              常见中式分量
            </span>
            <div className="flex flex-wrap gap-2">
              {food.portions.map((unit) => {
                const active = grams === unit.grams && portionLabel === unit.label;
                return (
                  <button
                    key={`${unit.label}-${unit.grams}`}
                    type="button"
                    onClick={() => {
                      triggerHaptic(5);
                      setGrams(unit.grams);
                      setPortionLabel(unit.label);
                    }}
                    className="press-scale min-h-[38px] rounded-xl px-3.5 text-[13px] font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                      color: active ? 'var(--accent-fg)' : 'var(--text)',
                    }}
                  >
                    {unit.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Grams Slider & Input */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                精确克重微调
              </span>
              <div
                className="flex items-center gap-1 rounded-xl p-1"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(4);
                    const next = Math.max(5, grams - 20);
                    setGrams(next);
                    setPortionLabel(`${next}g`);
                  }}
                  aria-label="减少 20g"
                  className="press-scale w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text)]"
                  style={{ backgroundColor: 'var(--surface)' }}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center px-1.5">
                  <NumericInput
                    value={grams}
                    allowDecimal={false}
                    min={5}
                    max={2000}
                    fallbackOnEmpty={food.defaultPortion.grams}
                    onValueChange={(val) => {
                      const safe = Math.max(5, Math.min(2000, Math.round(val)));
                      setGrams(safe);
                      setPortionLabel(`${safe}g`);
                    }}
                    aria-label="精确克重"
                    className="w-14 text-center bg-transparent text-[14px] font-bold tabular-nums outline-none text-[var(--text)]"
                  />
                  <span className="text-[12px] text-[var(--text-tertiary)]">g</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(4);
                    const next = Math.min(2000, grams + 20);
                    setGrams(next);
                    setPortionLabel(`${next}g`);
                  }}
                  aria-label="增加 20g"
                  className="press-scale w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text)]"
                  style={{ backgroundColor: 'var(--surface)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <input
              type="range"
              min={10}
              max={maxSliderGrams}
              step={5}
              value={Math.min(maxSliderGrams, grams)}
              onChange={(e) => {
                const next = parseInt(e.target.value, 10);
                setGrams(next);
                setPortionLabel(`${next}g`);
              }}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>

          {/* Chinese Oil Level Toggle */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
              中餐用油修正
            </span>
            {isOilAdjustableCategory(food.category) ? (
              <div
                className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                {OIL_OPTIONS.map((opt) => {
                  const active = oilLevel === opt.value;
                  const color =
                    opt.value === 'light'
                      ? 'var(--emerald)'
                      : opt.value === 'heavy'
                        ? 'var(--carbs)'
                        : 'var(--text)';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        setOilLevel(opt.value);
                      }}
                      className="press-scale min-h-[38px] rounded-xl text-[13px] font-semibold transition-all"
                      style={{
                        backgroundColor: active ? 'var(--surface)' : 'transparent',
                        color: active ? color : 'var(--text-secondary)',
                        boxShadow: active ? 'var(--shadow-card)' : 'none',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                className="rounded-2xl px-4 py-2.5 text-[12.5px] font-medium text-[var(--text-tertiary)]"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                本类无需调油
              </div>
            )}
          </div>
        </div>

        {/* Sticky Primary Action */}
        <div
          className="px-5 pt-3 pb-4 pb-safe shrink-0"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleLog()}
            className="press-scale w-full min-h-[52px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            {isSaving ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Check className="w-5 h-5" strokeWidth={2.5} />
                <span>记入饮食（{dishPreview.calories} kcal）</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuickLogFoodSheet;
