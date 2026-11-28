import React, { useMemo, useState } from 'react';
import {
  Check,
  Heart,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHINESE_FOODS,
  FOOD_CATEGORY_LABELS,
  searchFoodDatabase,
} from '../../data/chineseFoods';
import { useApp } from '../../context/AppContext';
import {
  calculateHealthScore,
  dishFromFoodDB,
  isOilAdjustableCategory,
  recalculateDishItem,
  recalculateMealTotals,
} from '../../services/nutritionCalc';
import type {
  AIAnalysisResult,
  CookingOilLevel,
  DishItem,
  FoodCategory,
  FoodDBItem,
} from '../../types';
import { NumericInput } from '../common/NumericInput';

interface FoodSearchCaptureProps {
  onReviewBasket: (result: AIAnalysisResult) => void;
  onQuickSaveBasket: (items: DishItem[]) => Promise<void>;
}

type CategoryFilter = 'all' | 'favorites' | 'custom' | Exclude<FoodCategory, 'custom'>;

const OIL_OPTIONS: Array<{ value: CookingOilLevel; label: string }> = [
  { value: 'light', label: '少油' },
  { value: 'normal', label: '正常' },
  { value: 'heavy', label: '偏油' },
];

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'favorites', label: '常吃收藏' },
  { id: 'custom', label: '自定义' },
  { id: 'staple', label: FOOD_CATEGORY_LABELS.staple },
  { id: 'breakfast', label: FOOD_CATEGORY_LABELS.breakfast },
  { id: 'home_dish', label: FOOD_CATEGORY_LABELS.home_dish },
  { id: 'noodle_soup', label: FOOD_CATEGORY_LABELS.noodle_soup },
  { id: 'hotpot_bbq', label: FOOD_CATEGORY_LABELS.hotpot_bbq },
  { id: 'western_jp_kr', label: FOOD_CATEGORY_LABELS.western_jp_kr },
  { id: 'fast_food', label: FOOD_CATEGORY_LABELS.fast_food },
  { id: 'meat', label: FOOD_CATEGORY_LABELS.meat },
  { id: 'vegetable', label: FOOD_CATEGORY_LABELS.vegetable },
  { id: 'drink', label: FOOD_CATEGORY_LABELS.drink },
  { id: 'fruit', label: FOOD_CATEGORY_LABELS.fruit },
  { id: 'baking_dessert', label: FOOD_CATEGORY_LABELS.baking_dessert },
  { id: 'sauce_oil', label: FOOD_CATEGORY_LABELS.sauce_oil },
  { id: 'snack', label: FOOD_CATEGORY_LABELS.snack },
];

const FoodSearchCapture: React.FC<FoodSearchCaptureProps> = ({
  onReviewBasket,
  onQuickSaveBasket,
}) => {
  const { customFoods, favoriteFoodIds, triggerHaptic } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [basket, setBasket] = useState<DishItem[]>([]);
  const [basketExpanded, setBasketExpanded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Active food portion picker state
  const [selectedFood, setSelectedFood] = useState<FoodDBItem | null>(null);
  const [grams, setGrams] = useState(150);
  const [portionLabel, setPortionLabel] = useState('');
  const [oilLevel, setOilLevel] = useState<CookingOilLevel>('normal');

  const allFoods = useMemo(() => [...customFoods, ...CHINESE_FOODS], [customFoods]);
  const favSet = useMemo(() => new Set(favoriteFoodIds), [favoriteFoodIds]);

  const filteredFoods = useMemo(() => {
    if (category === 'custom') {
      return searchFoodDatabase(query, customFoods, 'all', favoriteFoodIds);
    }
    return searchFoodDatabase(query, allFoods, category, favoriteFoodIds);
  }, [allFoods, category, customFoods, favoriteFoodIds, query]);

  const basketTotals = useMemo(() => recalculateMealTotals(basket), [basket]);

  const previewDish = useMemo(() => {
    if (!selectedFood) return null;
    const base = dishFromFoodDB(selectedFood, grams, portionLabel || `${grams}g`);
    return recalculateDishItem({ ...base, oilLevel });
  }, [grams, oilLevel, portionLabel, selectedFood]);

  const openPicker = (food: FoodDBItem) => {
    triggerHaptic(6);
    setSelectedFood(food);
    setGrams(food.defaultPortion.grams);
    setPortionLabel(food.defaultPortion.label);
    setOilLevel(food.defaultOilLevel ?? 'normal');
  };

  const handleAddToBasket = () => {
    if (!previewDish) return;
    triggerHaptic(10);
    setBasket((prev) => [...prev, previewDish]);
    setSelectedFood(null);
  };

  const handleRemoveFromBasket = (id: string) => {
    triggerHaptic(6);
    setBasket((prev) => prev.filter((item) => item.id !== id));
  };

  const handleGoReview = () => {
    if (basket.length === 0) return;
    triggerHaptic(10);
    const totals = recalculateMealTotals(basket);
    const healthScore = calculateHealthScore(
      {
        calories: totals.totalCalories,
        protein: totals.totalProtein,
        carbs: totals.totalCarbs,
        fat: totals.totalFat,
        fiber: totals.totalFiber,
      },
      basket
    );
    const title =
      basket.length === 1
        ? basket[0].name
        : `${basket[0].name} + ${basket[1].name}${basket.length > 2 ? ` 等${basket.length}项` : ''}`;

    onReviewBasket({
      title,
      items: basket,
      healthScore,
      aiSummary: `已从食库自选 ${basket.length} 项食物，共 ${totals.totalCalories} 千卡（蛋白质 ${totals.totalProtein}g · 碳水 ${totals.totalCarbs}g · 脂肪 ${totals.totalFat}g）。`,
      providerUsed: 'zhipu',
      isDemoResult: false,
    });
  };

  const handleDirectSave = async () => {
    if (basket.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      await onQuickSaveBasket(basket);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Sticky Search & Category Tabs */}
      <div className="px-4 pt-1 pb-2.5 space-y-2.5 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜菜名、饮品或拼音（如 米饭、naicha）"
            className="w-full min-h-[44px] rounded-2xl pl-10 pr-9 text-[14px] outline-none"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic(4);
                  setCategory(tab.id);
                }}
                className="press-scale shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Portion Selector when a food is tapped */}
      {selectedFood && previewDish && (
        <div
          className="mx-4 mb-3 rounded-[22px] p-4 space-y-3.5 animate-fade-in shrink-0"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[16px] font-bold text-[var(--text)]">{selectedFood.name}</p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                {selectedFood.caloriesPer100g} kcal / 100g
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFood(null)}
              aria-label="关闭份量选择"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Household portion unit pills */}
          <div className="flex flex-wrap gap-1.5">
            {selectedFood.portions.map((unit) => {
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
                  className="press-scale rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors"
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

          {/* Custom Grams & Oil Level */}
          <div className="grid grid-cols-2 gap-2.5">
            <div
              className="rounded-xl px-3 py-2 flex items-center justify-between"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <span className="text-[12px] text-[var(--text-secondary)]">克重</span>
              <div className="flex items-center gap-1">
                <NumericInput
                  value={grams}
                  allowDecimal={false}
                  min={5}
                  max={2000}
                  fallbackOnEmpty={selectedFood.defaultPortion.grams}
                  onValueChange={(v) => {
                    const safe = Math.max(5, Math.min(2000, Math.round(v)));
                    setGrams(safe);
                    setPortionLabel(`${safe}g`);
                  }}
                  aria-label="克重"
                  className="w-16 text-right bg-transparent text-[14px] font-semibold tabular-nums outline-none text-[var(--text)]"
                />
                <span className="text-[12px] text-[var(--text-tertiary)]">g</span>
              </div>
            </div>

            {isOilAdjustableCategory(selectedFood.category) ? (
              <div
                className="rounded-xl p-1 flex items-center gap-1"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                {OIL_OPTIONS.map((opt) => {
                  const active = oilLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        triggerHaptic(4);
                        setOilLevel(opt.value);
                      }}
                      className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--surface)' : 'transparent',
                        color: active ? 'var(--text)' : 'var(--text-secondary)',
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
                className="rounded-xl px-3 py-2 flex items-center justify-center text-[11.5px] font-medium text-[var(--text-tertiary)]"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                本类无需调油
              </div>
            )}
          </div>

          {/* Live macro preview + Add button */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="tabular-nums">
              <div className="flex items-baseline gap-1">
                <span className="text-[22px] font-bold text-[var(--text)]">
                  {previewDish.calories}
                </span>
                <span className="text-[12px] text-[var(--text-secondary)]">kcal</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] mt-0.5">
                <span style={{ color: 'var(--protein)' }}>蛋 {previewDish.protein}g</span>
                <span style={{ color: 'var(--carbs)' }}>碳 {previewDish.carbs}g</span>
                <span style={{ color: 'var(--fat)' }}>脂 {previewDish.fat}g</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddToBasket}
              className="press-scale min-h-[44px] px-5 rounded-xl text-[14px] font-semibold flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              <Plus className="w-4 h-4" />
              <span>加入餐盘</span>
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Food List */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-4 space-y-1.5">
        {filteredFoods.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <p className="text-[14px] font-medium text-[var(--text-secondary)]">
              {category === 'favorites'
                ? '还没有收藏常吃食物'
                : category === 'custom'
                  ? '还没有创建自定义食物'
                  : '未找到匹配食物'}
            </p>
            <p className="text-[12px] text-[var(--text-tertiary)]">
              {category === 'favorites'
                ? '在「食库」点击爱心即可收藏常用菜品'
                : '可切换「一句话记」直接输入文字估算'}
            </p>
          </div>
        ) : (
          filteredFoods.slice(0, 80).map((food) => {
            const defaultKcal = Math.round(
              (food.caloriesPer100g * food.defaultPortion.grams) / 100
            );
            const isFav = favSet.has(food.id);
            const isSelected = selectedFood?.id === food.id;
            return (
              <button
                key={food.id}
                type="button"
                onClick={() => openPicker(food)}
                className="press-scale w-full text-left rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                style={{
                  backgroundColor: isSelected ? 'var(--surface-subtle)' : 'var(--surface)',
                  border: `1px solid ${isSelected ? 'var(--border-strong)' : 'var(--border)'}`,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-semibold text-[var(--text)] truncate">
                      {food.name}
                    </span>
                    {isFav && (
                      <Heart
                        className="w-3.5 h-3.5 shrink-0 text-[var(--protein)]"
                        fill="currentColor"
                      />
                    )}
                    {food.isCustom && (
                      <span
                        className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-md"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        自建
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[12px] text-[var(--text-secondary)] tabular-nums">
                    <span className="truncate">{food.defaultPortion.label}</span>
                    <span>·</span>
                    <span className="text-[var(--text-tertiary)]">
                      P {Math.round((food.proteinPer100g * food.defaultPortion.grams) / 100)}g
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right tabular-nums">
                    <span className="text-[15px] font-bold text-[var(--text)]">{defaultKcal}</span>
                    <span className="text-[11px] text-[var(--text-tertiary)] ml-0.5">kcal</span>
                  </div>
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                    }}
                  >
                    <Plus className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Sticky Meal Basket Footer */}
      {basket.length > 0 && (
        <div
          className="shrink-0 px-4 pt-3 pb-4 pb-safe space-y-2.5"
          style={{
            backgroundColor: 'var(--surface)',
            borderTop: '1px solid var(--border-strong)',
          }}
        >
          {basketExpanded && (
            <div className="max-h-40 overflow-y-auto space-y-1.5 pb-1">
              {basket.map((dish) => (
                <div
                  key={dish.id}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px]"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--text)]">{dish.name}</span>
                    <span className="text-[12px] text-[var(--text-secondary)] ml-1.5 tabular-nums">
                      {dish.portionGrams}g · {dish.calories} kcal
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFromBasket(dish.id)}
                    aria-label={`移除 ${dish.name}`}
                    className="p-1 text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setBasketExpanded((v) => !v)}
              className="flex items-center gap-2 text-left"
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center relative"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                }}
              >
                <ShoppingBag className="w-4 h-4" />
                <span
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums"
                  style={{
                    backgroundColor: 'var(--emerald)',
                    color: '#FFFFFF',
                  }}
                >
                  {basket.length}
                </span>
              </div>
              <div className="tabular-nums">
                <p className="text-[15px] font-bold text-[var(--text)] leading-tight">
                  {basketTotals.totalCalories} kcal
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  已选 {basket.length} 项 · 点击{basketExpanded ? '收起' : '明细'}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGoReview}
                className="press-scale min-h-[44px] px-3.5 rounded-xl text-[13px] font-semibold flex items-center gap-1"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>完成并核对</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleDirectSave()}
                className="press-scale min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center gap-1 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Check className="w-4 h-4" />
                <span>直接保存</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FoodSearchCapture;
