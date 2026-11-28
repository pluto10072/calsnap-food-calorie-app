import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Check,
  Loader2,
  Pencil,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CHINESE_FOODS,
  FOOD_CATEGORY_LABELS,
  searchFoodDatabase,
} from '../../data/chineseFoods';
import { useApp } from '../../context/AppContext';
import { lookupSingleDishNutrition } from '../../services/aiVision';
import {
  dishFromFoodDB,
  isOilAdjustableCategory,
  recalculateDishItem,
  ZHIPU_DEFAULT_BASE_URL,
  ZHIPU_DEFAULT_MODEL,
} from '../../services/nutritionCalc';
import type { CookingOilLevel, DishItem, FoodDBItem } from '../../types';
import { NumericInput } from '../common/NumericInput';

export interface DishEditModalProps {
  dish: DishItem;
  onSave: (updated: DishItem) => void;
  onClose: () => void;
}

type EditTab = 'replace' | 'custom';

const QUICK_REPLACE_CHIPS = [
  '金枪鱼',
  '鸡胸肉',
  '温泉蛋',
  '肥牛卷',
  '羊肉串',
  '肉酱焗饭',
  '伯牙绝弦',
  '生椰拿铁',
  '油醋汁',
  '白米饭',
];

const OIL_OPTIONS: Array<{ value: CookingOilLevel; label: string }> = [
  { value: 'light', label: '少油' },
  { value: 'normal', label: '正常' },
  { value: 'heavy', label: '偏油' },
];

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Back-normalizes baseMacros against oilLevel so recalculateDishItem yields the
 * exact values entered by the user while subsequent oil/multiplier toggles remain smooth.
 */
function buildEditedDish(
  original: DishItem,
  name: string,
  grams: number,
  oilLevel: CookingOilLevel,
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number
): DishItem {
  const safeGrams = Math.max(5, Math.min(2000, Math.round(grams || original.portionGrams || 100)));
  const safeCal = Math.max(0, Math.round(calories));
  const safeP = round1(Math.max(0, protein));
  const safeC = round1(Math.max(0, carbs));
  const safeF = round1(Math.max(0, fat));
  const safeFiber = round1(Math.max(0, fiber));

  const oilAdjustable = isOilAdjustableCategory(original.category);
  const effectiveOil: CookingOilLevel = oilAdjustable ? oilLevel : 'normal';
  const portionRatio = safeGrams / 150;
  let baseCal = safeCal;
  let baseFat = safeF;

  if (oilAdjustable && effectiveOil === 'heavy') {
    const extraFat = 6 * portionRatio;
    const extraCal = 54 * portionRatio;
    if (safeF >= extraFat + 0.5 && safeCal >= extraCal + 10) {
      baseFat = safeF - extraFat;
      baseCal = safeCal - extraCal;
    }
  } else if (oilAdjustable && effectiveOil === 'light' && safeF > 0) {
    const maxCap = (35 / 9) * portionRatio;
    const restoredFat = Math.min(safeF / 0.85 - safeF, maxCap);
    baseFat = safeF + restoredFat;
    baseCal = safeCal + restoredFat * 9;
  }

  const draft: DishItem = {
    ...original,
    id: original.id,
    name: name.trim() || original.name,
    portionGrams: safeGrams,
    baseGrams: safeGrams,
    portionLabel: `${safeGrams}g`,
    multiplier: 1,
    oilLevel: effectiveOil,
    baseMacros: {
      calories: round1(baseCal),
      protein: safeP,
      carbs: safeC,
      fat: round1(safeF === 0 ? 0 : baseFat),
      fiber: safeFiber,
    },
    calories: safeCal,
    protein: safeP,
    carbs: safeC,
    fat: safeF,
    fiber: safeFiber,
    notes: '已手动编辑',
  };

  return recalculateDishItem(draft);
}

export const DishEditModal: React.FC<DishEditModalProps> = ({
  dish,
  onSave,
  onClose,
}) => {
  const { aiConfig, customFoods, favoriteFoodIds, showToast, triggerHaptic } = useApp();

  const [activeTab, setActiveTab] = useState<EditTab>('replace');

  // Tab 1: Replace from Food DB
  const [searchQuery, setSearchQuery] = useState('');
  const [keepCurrentGrams, setKeepCurrentGrams] = useState(true);

  // Tab 2: Custom name & nutrition + AI single-dish lookup
  const [customName, setCustomName] = useState(dish.name);
  const [customGrams, setCustomGrams] = useState(dish.portionGrams);
  const [customOil, setCustomOil] = useState<CookingOilLevel>(dish.oilLevel);
  const [customCalories, setCustomCalories] = useState(dish.calories);
  const [customProtein, setCustomProtein] = useState(dish.protein);
  const [customCarbs, setCustomCarbs] = useState(dish.carbs);
  const [customFat, setCustomFat] = useState(dish.fat);
  const [customFiber, setCustomFiber] = useState(dish.fiber ?? 0);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const allFoods = useMemo(() => [...customFoods, ...CHINESE_FOODS], [customFoods]);

  const matchedFoods = useMemo(() => {
    return searchFoodDatabase(searchQuery, allFoods, 'all', favoriteFoodIds).slice(0, 40);
  }, [allFoods, favoriteFoodIds, searchQuery]);

  const handleSelectFoodReplacement = (food: FoodDBItem) => {
    triggerHaptic(10);
    const targetGrams = keepCurrentGrams
      ? Math.max(5, Math.round(dish.portionGrams))
      : food.defaultPortion.grams;
    const targetLabel = keepCurrentGrams ? `${targetGrams}g` : food.defaultPortion.label;
    const rebuilt = dishFromFoodDB(food, targetGrams, targetLabel);
    const finalDish = recalculateDishItem({
      ...rebuilt,
      id: dish.id,
      multiplier: 1,
      notes: '已从食库替换',
    });
    onSave(finalDish);
    showToast(`已替换为「${food.name}」· ${finalDish.calories} kcal`, 'success');
    onClose();
  };

  const handleLookupByName = async () => {
    const trimmedName = customName.trim();
    if (!trimmedName || isLookingUp) return;

    setLookupError(null);
    setIsLookingUp(true);
    triggerHaptic(8);

    try {
      const zhipuConfig = {
        provider: 'zhipu' as const,
        apiKey: aiConfig.apiKey.trim(),
        baseUrl: ZHIPU_DEFAULT_BASE_URL,
        model: ZHIPU_DEFAULT_MODEL,
        proxyUrl: '',
      };
      const result = await lookupSingleDishNutrition(
        trimmedName,
        Math.max(5, Math.round(customGrams || dish.portionGrams)),
        customOil,
        zhipuConfig
      );
      setCustomCalories(result.calories);
      setCustomProtein(result.protein);
      setCustomCarbs(result.carbs);
      setCustomFat(result.fat);
      setCustomFiber(result.fiber ?? 0);
      showToast(`已按「${trimmedName}」重算热量与蛋白`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '重算失败，请手动输入或稍后重试';
      setLookupError(msg);
      showToast(msg, 'error');
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSaveCustom = () => {
    triggerHaptic(10);
    const updated = buildEditedDish(
      dish,
      customName,
      customGrams,
      customOil,
      customCalories,
      customProtein,
      customCarbs,
      customFat,
      customFiber
    );
    onSave(updated);
    showToast(`已更新「${updated.name}」`, 'success');
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center animate-fade-in"
      style={{ backgroundColor: 'var(--backdrop)' }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`修改菜品：${dish.name}`}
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
        <div className="px-5 pt-1 pb-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold text-[var(--text)] truncate">
              修改菜品：{dish.name}
            </h3>
            <p className="text-[11.5px] text-[var(--text-secondary)] tabular-nums mt-0.5">
              当前 {dish.portionGrams}g · {dish.calories} kcal · 蛋 {dish.protein}g
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭修改菜品"
            className="press-scale w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[var(--text-secondary)]"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Tab Switcher */}
        <div className="px-5 pb-3 shrink-0">
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-2xl"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setActiveTab('replace');
              }}
              className="press-scale min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all"
              style={{
                backgroundColor: activeTab === 'replace' ? 'var(--surface)' : 'transparent',
                color: activeTab === 'replace' ? 'var(--text)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'replace' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>换食材（食库秒替换）</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setActiveTab('custom');
              }}
              className="press-scale min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all"
              style={{
                backgroundColor: activeTab === 'custom' ? 'var(--surface)' : 'transparent',
                color: activeTab === 'custom' ? 'var(--text)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'custom' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>自定义名称与营养</span>
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'replace' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-5 pb-3 space-y-2.5 shrink-0">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜实际食材，如：金枪鱼、鸡胸肉、温泉蛋"
                  className="w-full min-h-[44px] rounded-2xl pl-10 pr-9 text-[14px] outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border-strong)',
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="清空搜索"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Weight Mode Toggle */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(4);
                    setKeepCurrentGrams(true);
                  }}
                  className="min-h-[34px] rounded-lg px-2 text-[12px] font-semibold transition-all tabular-nums"
                  style={{
                    backgroundColor: keepCurrentGrams ? 'var(--surface)' : 'transparent',
                    color: keepCurrentGrams ? 'var(--text)' : 'var(--text-secondary)',
                    boxShadow: keepCurrentGrams ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  保持当前克重 ({dish.portionGrams}g)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(4);
                    setKeepCurrentGrams(false);
                  }}
                  className="min-h-[34px] rounded-lg px-2 text-[12px] font-semibold transition-all"
                  style={{
                    backgroundColor: !keepCurrentGrams ? 'var(--surface)' : 'transparent',
                    color: !keepCurrentGrams ? 'var(--text)' : 'var(--text-secondary)',
                    boxShadow: !keepCurrentGrams ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  使用该食物标准份量
                </button>
              </div>

              {/* Quick-Pick Replacement Chips when query is empty */}
              {!searchQuery.trim() && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {QUICK_REPLACE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        triggerHaptic(4);
                        setSearchQuery(chip);
                      }}
                      className="press-scale shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Replacement Food List */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-6 pb-safe space-y-1.5">
              {matchedFoods.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <p className="text-[14px] font-medium text-[var(--text-secondary)]">
                    食库中未找到「{searchQuery}」
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomName(searchQuery.trim() || dish.name);
                      setActiveTab('custom');
                    }}
                    className="press-scale inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>去自定义名称并按 AI 重算</span>
                  </button>
                </div>
              ) : (
                matchedFoods.map((food) => {
                  const effGrams = keepCurrentGrams
                    ? Math.max(5, Math.round(dish.portionGrams))
                    : food.defaultPortion.grams;
                  const factor = effGrams / 100;
                  const previewCal = Math.round(food.caloriesPer100g * factor);
                  const previewP = round1(food.proteinPer100g * factor);
                  const previewC = round1(food.carbsPer100g * factor);
                  const previewF = round1(food.fatPer100g * factor);

                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => handleSelectFoodReplacement(food)}
                      className="press-scale w-full text-left rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14px] font-semibold text-[var(--text)] truncate">
                            {food.name}
                          </span>
                          <span
                            className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-md"
                            style={{
                              backgroundColor: 'var(--surface)',
                              color: 'var(--text-tertiary)',
                            }}
                          >
                            {FOOD_CATEGORY_LABELS[food.category]}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11.5px] tabular-nums">
                          <span className="text-[var(--text-secondary)]">
                            {keepCurrentGrams ? `${effGrams}g` : food.defaultPortion.label}
                          </span>
                          <span style={{ color: 'var(--protein)' }}>蛋 {previewP}g</span>
                          <span style={{ color: 'var(--carbs)' }}>碳 {previewC}g</span>
                          <span style={{ color: 'var(--fat)' }}>脂 {previewF}g</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <span className="text-[15.5px] font-bold text-[var(--text)]">
                          {previewCal}
                        </span>
                        <span className="text-[11px] text-[var(--text-tertiary)] ml-0.5">
                          kcal
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* Tab 2: Custom Name & Nutrition + Single-Dish Lookup */
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-4 space-y-4">
              {/* Name Input */}
              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  菜品名称
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    if (lookupError) setLookupError(null);
                  }}
                  placeholder="例如：水浸金枪鱼鱼泥、萨莉亚肉酱焗饭"
                  className="w-full min-h-[46px] rounded-2xl px-4 text-[14.5px] font-semibold outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border-strong)',
                  }}
                />
              </div>

              {/* Grams + Oil Level */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                    份量克重 (g)
                  </label>
                  <NumericInput
                    value={customGrams}
                    onValueChange={(v) => setCustomGrams(v)}
                    allowDecimal={false}
                    min={5}
                    max={2000}
                    fallbackOnEmpty={dish.portionGrams}
                    aria-label="份量克重"
                    className="w-full min-h-[44px] rounded-2xl px-3.5 text-[15px] font-bold tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                    烹调油度
                  </label>
                  {isOilAdjustableCategory(dish.category) ? (
                    <div
                      className="grid grid-cols-3 gap-1 p-1 rounded-2xl min-h-[44px]"
                      style={{ backgroundColor: 'var(--surface-subtle)' }}
                    >
                      {OIL_OPTIONS.map((opt) => {
                        const active = customOil === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              triggerHaptic(4);
                              setCustomOil(opt.value);
                            }}
                            className="rounded-xl text-[12px] font-semibold transition-all"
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
                      className="min-h-[44px] rounded-2xl px-3 flex items-center justify-center text-[12px] font-medium text-[var(--text-tertiary)]"
                      style={{ backgroundColor: 'var(--surface-subtle)' }}
                    >
                      本类无需调油
                    </div>
                  )}
                </div>
              </div>

              {/* 1-Tap Recalculate by New Name CTA */}
              <button
                type="button"
                disabled={!customName.trim() || isLookingUp}
                onClick={() => void handleLookupByName()}
                className="press-scale w-full min-h-[46px] rounded-2xl px-4 text-[13.5px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, var(--surface-subtle))',
                  color: 'var(--emerald)',
                  border: '1px solid color-mix(in srgb, var(--emerald) 30%, var(--border))',
                }}
              >
                {isLookingUp ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>正在按新名称重算营养…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>✨ 按新名称重算热量与蛋白</span>
                  </>
                )}
              </button>

              {lookupError && (
                <p className="text-[12px] text-[var(--danger)] px-1">{lookupError}</p>
              )}

              {/* Calories & Macros Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 col-span-2">
                  <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                    热量 (kcal)
                  </label>
                  <NumericInput
                    value={customCalories}
                    onValueChange={(v) => setCustomCalories(v)}
                    allowDecimal={false}
                    min={0}
                    max={5000}
                    fallbackOnEmpty={0}
                    aria-label="热量"
                    className="w-full min-h-[46px] rounded-2xl px-4 text-[16px] font-bold tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>

                {[
                  {
                    label: '蛋白质 (g)',
                    val: customProtein,
                    set: setCustomProtein,
                    color: 'var(--protein)',
                  },
                  {
                    label: '碳水 (g)',
                    val: customCarbs,
                    set: setCustomCarbs,
                    color: 'var(--carbs)',
                  },
                  {
                    label: '脂肪 (g)',
                    val: customFat,
                    set: setCustomFat,
                    color: 'var(--fat)',
                  },
                  {
                    label: '膳食纤维 (g)',
                    val: customFiber,
                    set: setCustomFiber,
                    color: 'var(--emerald)',
                  },
                ].map((field) => (
                  <div key={field.label} className="space-y-1">
                    <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: field.color }}
                      />
                      <span>{field.label}</span>
                    </label>
                    <NumericInput
                      value={field.val}
                      onValueChange={(v) => field.set(v)}
                      allowDecimal={true}
                      min={0}
                      max={500}
                      fallbackOnEmpty={0}
                      aria-label={field.label}
                      className="w-full min-h-[44px] rounded-2xl px-3.5 text-[14.5px] font-semibold tabular-nums outline-none"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Sticky Save Button */}
            <div
              className="px-5 pt-3 pb-4 pb-safe shrink-0"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <button
                type="button"
                disabled={!customName.trim() || isLookingUp}
                onClick={handleSaveCustom}
                className="press-scale w-full min-h-[50px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Check className="w-5 h-5" strokeWidth={2.5} />
                <span>保存本道菜修改</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
};

export default DishEditModal;
