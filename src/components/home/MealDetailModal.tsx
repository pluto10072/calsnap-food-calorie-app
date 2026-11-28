import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CookingOilLevel, DishItem, FoodDBItem, MealRecord, MealType } from '../../types';
import { useApp } from '../../context/AppContext';
import { CHINESE_FOODS, searchFoodDatabase } from '../../data/chineseFoods';
import {
  calculateHealthScore,
  dishFromFoodDB,
  isOilAdjustableCategory,
  MEAL_TYPE_LABELS,
  recalculateDishItem,
  recalculateMealTotals,
} from '../../services/nutritionCalc';
import NumericInput from '../common/NumericInput';
import DishEditModal from '../capture/DishEditModal';

const MULTIPLIER_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const OIL_OPTIONS: Array<{ value: CookingOilLevel; label: string }> = [
  { value: 'light', label: '少油' },
  { value: 'normal', label: '正常' },
  { value: 'heavy', label: '偏油' },
];

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'late_night'];

export const MealDetailModal: React.FC = () => {
  const {
    editingMeal,
    setEditingMeal,
    updateMeal,
    deleteMeal,
    customFoods,
    favoriteFoodIds,
    showToast,
    triggerHaptic,
  } = useApp();

  const [title, setTitle] = useState('');
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [items, setItems] = useState<DishItem[]>([]);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [foodQuery, setFoodQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingDish, setEditingDish] = useState<DishItem | null>(null);

  // Sync local editable draft whenever a meal is opened
  useEffect(() => {
    if (!editingMeal) return;
    setTitle(editingMeal.title);
    setMealType(editingMeal.mealType);
    setItems(editingMeal.items.map((dish) => recalculateDishItem({ ...dish })));
    setShowAddPicker(false);
    setFoodQuery('');
    setConfirmDelete(false);
    setIsSaving(false);
    setEditingDish(null);
  }, [editingMeal]);

  // Lock background scroll & handle Escape key while modal is visible
  useEffect(() => {
    if (!editingMeal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editingDish) {
        setEditingMeal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [editingDish, editingMeal, setEditingMeal]);

  const allFoods = useMemo<FoodDBItem[]>(
    () => [...customFoods, ...CHINESE_FOODS],
    [customFoods]
  );

  const searchResults = useMemo(() => {
    if (!showAddPicker) return [];
    const results = searchFoodDatabase(foodQuery, allFoods, 'all', favoriteFoodIds);
    if (!foodQuery.trim() && favoriteFoodIds.length > 0) {
      const favSet = new Set(favoriteFoodIds);
      const favs = results.filter((f) => favSet.has(f.id));
      const rest = results.filter((f) => !favSet.has(f.id));
      return [...favs, ...rest].slice(0, 12);
    }
    return results.slice(0, 12);
  }, [allFoods, favoriteFoodIds, foodQuery, showAddPicker]);

  const totals = useMemo(() => recalculateMealTotals(items), [items]);

  const liveHealthScore = useMemo(
    () =>
      calculateHealthScore(
        {
          calories: totals.totalCalories,
          protein: totals.totalProtein,
          carbs: totals.totalCarbs,
          fat: totals.totalFat,
          fiber: totals.totalFiber,
        },
        items
      ),
    [items, totals]
  );

  if (!editingMeal) return null;

  const handleClose = () => {
    setEditingMeal(null);
  };

  const handleMultiplierChange = (dishId: string, multiplier: number) => {
    triggerHaptic(6);
    setItems((prev) =>
      prev.map((dish) =>
        dish.id === dishId ? recalculateDishItem({ ...dish, multiplier }) : dish
      )
    );
  };

  const handleStepGrams = (dishId: string, deltaGrams: number) => {
    triggerHaptic(6);
    setItems((prev) =>
      prev.map((dish) => {
        if (dish.id !== dishId) return dish;
        const safeBase = Math.max(1, dish.baseGrams || dish.portionGrams || 100);
        const targetGrams = Math.max(10, dish.portionGrams + deltaGrams);
        let nextMultiplier = Math.round((targetGrams / safeBase) * 100) / 100;
        nextMultiplier = Math.min(10, Math.max(0.1, nextMultiplier));
        // Guarantee single tap always visibly moves grams when rounding collides
        const projected = Math.max(1, Math.round(safeBase * nextMultiplier));
        if (projected === dish.portionGrams && targetGrams !== dish.portionGrams) {
          nextMultiplier = Math.min(
            10,
            Math.max(0.1, Math.round((nextMultiplier + (deltaGrams > 0 ? 0.02 : -0.02)) * 100) / 100)
          );
        }
        return recalculateDishItem({ ...dish, multiplier: nextMultiplier });
      })
    );
  };

  const handleSetGrams = (dishId: string, grams: number) => {
    if (!Number.isFinite(grams) || grams <= 0) return;
    const targetGrams = Math.max(1, Math.min(3000, Math.round(grams)));
    setItems((prev) =>
      prev.map((dish) => {
        if (dish.id !== dishId) return dish;
        const safeBase = Math.max(1, dish.baseGrams || dish.portionGrams || 100);
        const nextMultiplier = Math.min(10, Math.max(0.1, targetGrams / safeBase));
        const recalculated = recalculateDishItem({ ...dish, multiplier: nextMultiplier });
        const clampedTarget = Math.min(
          Math.floor(safeBase * 10),
          Math.max(Math.ceil(safeBase * 0.1), targetGrams)
        );
        return {
          ...recalculated,
          portionGrams: clampedTarget,
        };
      })
    );
  };

  const handleReplaceDish = (updatedDish: DishItem) => {
    if (!editingDish) return;
    const targetId = editingDish.id;
    setItems((prev) =>
      prev.map((dish) => (dish.id === targetId ? recalculateDishItem(updatedDish) : dish))
    );
    setEditingDish(null);
    triggerHaptic(8);
    showToast(`已更新为「${updatedDish.name}」`, 'success');
  };

  const handleOilChange = (dishId: string, oilLevel: CookingOilLevel) => {
    triggerHaptic(6);
    setItems((prev) =>
      prev.map((dish) =>
        dish.id === dishId ? recalculateDishItem({ ...dish, oilLevel }) : dish
      )
    );
  };

  const handleRemoveDish = (dishId: string) => {
    triggerHaptic(8);
    setItems((prev) => prev.filter((dish) => dish.id !== dishId));
  };

  const handleAddFood = (food: FoodDBItem) => {
    triggerHaptic(8);
    const newDish = dishFromFoodDB(food);
    setItems((prev) => [...prev, newDish]);
    setFoodQuery('');
    setShowAddPicker(false);
    showToast(`已添加「${food.name}」`, 'info');
  };

  const handleSave = async () => {
    if (items.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const cleanedTitle =
        title.trim() || items.map((d) => d.name).slice(0, 2).join(' + ') || '饮食记录';
      const updated: MealRecord = {
        ...editingMeal,
        title: cleanedTitle,
        mealType,
        items,
        totalCalories: totals.totalCalories,
        totalProtein: totals.totalProtein,
        totalCarbs: totals.totalCarbs,
        totalFat: totals.totalFat,
        totalFiber: totals.totalFiber,
        healthScore: liveHealthScore,
      };
      await updateMeal(updated);
      setEditingMeal(null);
      showToast('已保存饮食修改', 'success');
    } catch {
      showToast('保存失败，请重试', 'error');
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      triggerHaptic(8);
      setConfirmDelete(true);
      return;
    }
    try {
      await deleteMeal(editingMeal.id);
      setEditingMeal(null);
      showToast('已删除该餐记录', 'info');
    } catch {
      showToast('删除失败，请重试', 'error');
    }
  };

  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-label="餐次详情与份量微调"
      className="shell-fixed inset-0 z-40 flex flex-col justify-end"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="关闭弹窗"
        onClick={handleClose}
        className="absolute inset-0 animate-fade-in border-0 p-0 cursor-default"
        style={{ backgroundColor: 'var(--backdrop)' }}
      />

      {/* Bottom Sheet */}
      <div
        className="relative z-10 w-full max-h-[92dvh] rounded-t-[28px] flex flex-col overflow-hidden animate-sheet-up"
        style={{
          backgroundColor: 'var(--bg)',
          borderTop: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        {/* Drag Indicator + Header */}
        <div
          className="shrink-0 pt-2.5 pb-3 px-4 flex flex-col gap-2"
          style={{
            backgroundColor: 'var(--surface)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div
            className="mx-auto w-9 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-bold text-[var(--text)] leading-tight">
                餐次详情 · 份量微调
              </h2>
              <p className="text-[11px] text-[var(--text-tertiary)] tabular-nums mt-0.5">
                {editingMeal.date} · {items.length} 道菜品
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="关闭"
              className="press-scale w-8 h-8 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 no-scrollbar">
          {/* Meal Photo Banner (if present) */}
          {editingMeal.imageThumb && (
            <div
              className="relative w-full h-44 rounded-[20px] overflow-hidden"
              style={{ border: '1px solid var(--border)' }}
            >
              <img
                src={editingMeal.imageThumb}
                alt={title}
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-x-0 bottom-0 h-16 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(to top, rgba(0,0,0,0.62), rgba(0,0,0,0))',
                }}
              />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.24)',
                    color: '#FFFFFF',
                  }}
                >
                  <Sparkles className="w-3 h-3" />
                  健康分 {liveHealthScore}/10
                </span>
                {editingMeal.isDemoResult && (
                  <span
                    className="rounded-full px-2.5 py-1 text-[10px] font-medium backdrop-blur-md"
                    style={{
                      backgroundColor: 'rgba(0, 0, 0, 0.48)',
                      color: '#FFFFFF',
                    }}
                  >
                    演示识别结果
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Live Totals Summary Bar */}
          <div className="card-surface rounded-[20px] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  本餐总热量（实时重算）
                </span>
                <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
                  <span className="text-[30px] font-bold text-[var(--text)] leading-none tracking-tight">
                    {totals.totalCalories}
                  </span>
                  <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
                    kcal
                  </span>
                </div>
              </div>

              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                  color: 'var(--emerald)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                健康分 {liveHealthScore}/10
              </span>
            </div>

            <div
              className="mt-3 pt-3 grid grid-cols-3 gap-2 text-center"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <div>
                <span className="text-[11px] text-[var(--text-tertiary)]">蛋白质</span>
                <p
                  className="mt-0.5 text-[14px] font-bold tabular-nums"
                  style={{ color: 'var(--protein)' }}
                >
                  {totals.totalProtein}g
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-tertiary)]">碳水</span>
                <p
                  className="mt-0.5 text-[14px] font-bold tabular-nums"
                  style={{ color: 'var(--carbs)' }}
                >
                  {totals.totalCarbs}g
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-tertiary)]">脂肪</span>
                <p
                  className="mt-0.5 text-[14px] font-bold tabular-nums"
                  style={{ color: 'var(--fat)' }}
                >
                  {totals.totalFat}g
                </p>
              </div>
            </div>
          </div>

          {/* Editable Title + Meal Type Pills */}
          <div className="card-surface rounded-[20px] p-4 space-y-3">
            <div>
              <label
                htmlFor="meal-title-input"
                className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                餐次名称
              </label>
              <input
                id="meal-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：宫保鸡丁配米饭"
                className="w-full h-10 rounded-[12px] px-3 text-[14px] font-semibold outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              />
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                餐别分类
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {MEAL_TYPES.map((type) => {
                  const active = mealType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setMealType(type);
                      }}
                      className="press-scale h-8 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface-subtle)',
                        color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {MEAL_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* AI Summary Note */}
          {editingMeal.aiSummary && (
            <div
              className="rounded-[18px] px-3.5 py-3 flex items-start gap-2.5"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 10%, var(--surface))',
                border: '1px solid color-mix(in srgb, var(--emerald) 22%, transparent)',
              }}
            >
              <Sparkles
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--emerald)' }}
              />
              <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
                {editingMeal.aiSummary}
              </p>
            </div>
          )}

          {/* Interactive Dish List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[13px] font-bold text-[var(--text)]">
                菜品明细与油量调节
              </h3>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  setShowAddPicker((prev) => !prev);
                }}
                className="press-scale inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold"
                style={{
                  backgroundColor: showAddPicker
                    ? 'var(--accent)'
                    : 'var(--surface-subtle)',
                  color: showAddPicker ? 'var(--accent-fg)' : 'var(--text)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加菜品</span>
              </button>
            </div>

            {/* Inline Quick Food Picker */}
            {showAddPicker && (
              <div className="card-surface rounded-[20px] p-3.5 space-y-2.5 animate-fade-in">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    type="text"
                    value={foodQuery}
                    onChange={(e) => setFoodQuery(e.target.value)}
                    placeholder="搜索中餐食库（如：米饭、鸡胸肉、拿铁）"
                    autoFocus
                    className="w-full h-9 rounded-[12px] pl-9 pr-8 text-[13px] outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                  {foodQuery && (
                    <button
                      type="button"
                      onClick={() => setFoodQuery('')}
                      aria-label="清空搜索"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1 no-scrollbar">
                  {searchResults.length === 0 ? (
                    <p className="py-4 text-center text-[12px] text-[var(--text-tertiary)]">
                      未找到匹配菜品，试试换个关键词
                    </p>
                  ) : (
                    searchResults.map((food) => {
                      const defaultKcal = Math.round(
                        (food.caloriesPer100g * food.defaultPortion.grams) / 100
                      );
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => handleAddFood(food)}
                          className="press-scale w-full rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors"
                          style={{ backgroundColor: 'var(--surface-subtle)' }}
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[var(--text)] truncate">
                              {food.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-tertiary)] tabular-nums">
                              {food.defaultPortion.label} · 蛋白{' '}
                              {Math.round(
                                (food.proteinPer100g * food.defaultPortion.grams) / 100
                              )}
                              g
                            </p>
                          </div>
                          <div className="shrink-0 flex items-center gap-2">
                            <span className="text-[12px] font-bold tabular-nums text-[var(--text)]">
                              {defaultKcal} kcal
                            </span>
                            <span
                              className="w-6 h-6 rounded-full flex items-center justify-center"
                              style={{
                                backgroundColor: 'var(--accent)',
                                color: 'var(--accent-fg)',
                              }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Dish Items */}
            {items.length === 0 ? (
              <div className="card-surface rounded-[18px] p-5 text-center">
                <p className="text-[13px] text-[var(--text-secondary)]">
                  当前没有菜品，请点击「+ 添加菜品」或删除此餐记录
                </p>
              </div>
            ) : (
              items.map((dish) => {
                const safeBase = Math.max(1, dish.baseGrams || dish.portionGrams || 100);
                const minGrams = Math.max(5, Math.ceil(safeBase * 0.1));
                const maxGrams = Math.min(3000, Math.floor(safeBase * 10));

                return (
                <div
                  key={dish.id}
                  className="card-surface rounded-[20px] p-3.5 space-y-3"
                >
                  {/* Dish header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setEditingDish(dish);
                          }}
                          className="press-scale text-left text-[14px] font-bold text-[var(--text)] truncate max-w-full hover:opacity-80"
                          title="点击更换食材或编辑营养"
                        >
                          {dish.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setEditingDish(dish);
                          }}
                          className="press-scale shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--emerald) 14%, transparent)',
                            color: 'var(--emerald)',
                          }}
                        >
                          <ArrowLeftRight className="w-2.5 h-2.5" strokeWidth={2.4} />
                          <span>换食材</span>
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] tabular-nums text-[var(--text-secondary)]">
                        蛋白 {dish.protein}g · 碳水 {dish.carbs}g · 脂肪 {dish.fat}g
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <span className="text-[15px] font-bold tabular-nums text-[var(--text)]">
                        {dish.calories}
                        <span className="text-[10px] font-medium text-[var(--text-tertiary)] ml-0.5">
                          kcal
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDish(dish.id)}
                        aria-label={`移除 ${dish.name}`}
                        className="press-scale w-7 h-7 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          color: 'var(--text-tertiary)',
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Portion Multiplier Chips */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {MULTIPLIER_PRESETS.map((preset) => {
                      const isActive = Math.abs(dish.multiplier - preset) < 0.02;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleMultiplierChange(dish.id, preset)}
                          className="press-scale rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors"
                          style={{
                            backgroundColor: isActive
                              ? 'var(--accent)'
                              : 'var(--surface-subtle)',
                            color: isActive
                              ? 'var(--accent-fg)'
                              : 'var(--text-secondary)',
                          }}
                        >
                          {preset}x
                        </button>
                      );
                    })}
                  </div>

                  {/* Grams Stepper (with direct NumericInput) + Chinese Cooking Oil Toggle */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {/* Grams Stepper */}
                    <div
                      className="inline-flex items-center rounded-full p-0.5 gap-1"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleStepGrams(dish.id, -15)}
                        disabled={dish.portionGrams <= minGrams}
                        aria-label="减少克重"
                        className="press-scale w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-35"
                        style={{
                          backgroundColor: 'var(--surface)',
                          color: 'var(--text)',
                        }}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="inline-flex items-center justify-center px-1">
                        <NumericInput
                          value={dish.portionGrams}
                          onValueChange={(next) => handleSetGrams(dish.id, next)}
                          allowDecimal={false}
                          min={minGrams}
                          max={maxGrams}
                          fallbackOnEmpty={dish.portionGrams}
                          aria-label={`${dish.name} 克重`}
                          className="w-[44px] bg-transparent text-center text-[12px] font-semibold tabular-nums text-[var(--text)] outline-none"
                        />
                        <span className="text-[11px] font-medium text-[var(--text-tertiary)] -ml-0.5 pr-1">
                          g
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStepGrams(dish.id, 15)}
                        disabled={dish.portionGrams >= maxGrams}
                        aria-label="增加克重"
                        className="press-scale w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-35"
                        style={{
                          backgroundColor: 'var(--surface)',
                          color: 'var(--text)',
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Oil Level Segmented Control (category-aware) */}
                    {isOilAdjustableCategory(dish.category) ? (
                      <div
                        className="inline-flex items-center rounded-full p-0.5"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        {OIL_OPTIONS.map((opt) => {
                          const active = dish.oilLevel === opt.value;
                          const activeBg =
                            opt.value === 'light'
                              ? 'color-mix(in srgb, var(--emerald) 18%, var(--surface))'
                              : opt.value === 'heavy'
                                ? 'color-mix(in srgb, var(--danger) 18%, var(--surface))'
                                : 'var(--accent)';
                          const activeFg =
                            opt.value === 'light'
                              ? 'var(--emerald)'
                              : opt.value === 'heavy'
                                ? 'var(--danger)'
                                : 'var(--accent-fg)';
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleOilChange(dish.id, opt.value)}
                              className="press-scale rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                              style={{
                                backgroundColor: active ? activeBg : 'transparent',
                                color: active ? activeFg : 'var(--text-secondary)',
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span
                        className="inline-flex items-center rounded-full px-3 h-7 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          color: 'var(--text-tertiary)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        无需调油
                      </span>
                    )}
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div
          className="shrink-0 px-4 pt-3 pb-safe"
          style={{
            backgroundColor: 'var(--surface)',
            borderTop: '1px solid var(--border)',
          }}
        >
          <div className="pb-3 flex items-center gap-2.5">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="press-scale h-11 px-4 rounded-full text-[13px] font-semibold"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="press-scale flex-1 h-11 rounded-full inline-flex items-center justify-center gap-1.5 text-[14px] font-semibold"
                  style={{
                    backgroundColor: 'var(--danger)',
                    color: '#FFFFFF',
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>确认删除这条记录</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="press-scale h-11 px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold shrink-0"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
                    color: 'var(--danger)',
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>删除记录</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={items.length === 0 || isSaving}
                  className="press-scale flex-1 h-11 rounded-full inline-flex items-center justify-center gap-1.5 text-[14px] font-semibold transition-opacity disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  <Check className="w-4 h-4" strokeWidth={2.5} />
                  <span>{isSaving ? '保存中...' : '保存修改'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>

    {editingDish && (
      <DishEditModal
        dish={editingDish}
        onSave={handleReplaceDish}
        onClose={() => setEditingDish(null)}
      />
    )}
    </>
  );
};

export default MealDetailModal;
