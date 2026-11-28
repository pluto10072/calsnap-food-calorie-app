import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  Flame,
  Loader2,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { CHINESE_FOODS, searchFoodDatabase } from '../../data/chineseFoods';
import { useApp } from '../../context/AppContext';
import { refineMealAnalysis } from '../../services/aiVision';
import {
  calculateHealthScore,
  dishFromFoodDB,
  getEffectiveApiKey,
  getLocalDateStr,
  isOilAdjustableCategory,
  MEAL_TYPE_LABELS,
  recalculateDishItem,
  recalculateMealTotals,
  suggestMealTypeByTime,
  ZHIPU_DEFAULT_BASE_URL,
  ZHIPU_DEFAULT_MODEL,
} from '../../services/nutritionCalc';
import type {
  AIAnalysisResult,
  CookingOilLevel,
  DishItem,
  FoodDBItem,
  MealRecord,
  MealType,
} from '../../types';
import { NumericInput } from '../common/NumericInput';
import DishEditModal from './DishEditModal';

interface MealReviewEditorProps {
  initialAnalysis: AIAnalysisResult;
  imagePreview?: string;
  imageThumb?: string;
  source: MealRecord['source'];
  onGoSettings: () => void;
  onSaved: () => void;
}

const MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const OIL_OPTIONS: Array<{ value: CookingOilLevel; label: string }> = [
  { value: 'light', label: '少油' },
  { value: 'normal', label: '正常' },
  { value: 'heavy', label: '偏油' },
];

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'late_night'];

const FIX_SUGGESTIONS = [
  '米饭只吃了一半',
  '炒菜比较清淡少油',
  '加一个水煮蛋',
  '外卖比较偏油',
];

function createMealId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `meal_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `meal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const MealReviewEditor: React.FC<MealReviewEditorProps> = ({
  initialAnalysis,
  imagePreview,
  imageThumb,
  source,
  onGoSettings,
  onSaved,
}) => {
  const {
    aiConfig,
    settings,
    customFoods,
    favoriteFoodIds,
    captureTargetDate,
    addMeal,
    showToast,
    triggerHaptic,
  } = useApp();

  const [title, setTitle] = useState(initialAnalysis.title);
  const [items, setItems] = useState<DishItem[]>(initialAnalysis.items);
  const [aiSummary, setAiSummary] = useState(initialAnalysis.aiSummary);
  const [baseHealthScore, setBaseHealthScore] = useState(initialAnalysis.healthScore);
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [providerUsed, setProviderUsed] = useState(initialAnalysis.providerUsed);
  const [mealType, setMealType] = useState<MealType>(() => suggestMealTypeByTime());

  // Add missed dish inline drawer
  const [showAddDish, setShowAddDish] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState('');

  // Per-dish ingredient replacement & nutrition edit modal
  const [editingDish, setEditingDish] = useState<DishItem | null>(null);

  // Fix Result (AI refinement) box
  const [showFixBox, setShowFixBox] = useState(false);
  const [fixInput, setFixInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);

  const totals = useMemo(() => recalculateMealTotals(items), [items]);

  const displayedHealthScore = useMemo(() => {
    if (!hasManualEdits) return baseHealthScore;
    return calculateHealthScore(
      {
        calories: totals.totalCalories,
        protein: totals.totalProtein,
        carbs: totals.totalCarbs,
        fat: totals.totalFat,
        fiber: totals.totalFiber,
      },
      items
    );
  }, [baseHealthScore, hasManualEdits, items, totals]);

  const allFoods = useMemo(() => [...customFoods, ...CHINESE_FOODS], [customFoods]);

  const quickAddMatches = useMemo(() => {
    return searchFoodDatabase(addSearchQuery, allFoods, 'all', favoriteFoodIds).slice(0, 12);
  }, [addSearchQuery, allFoods, favoriteFoodIds]);

  const updateDish = (dishId: string, updater: (dish: DishItem) => DishItem) => {
    setHasManualEdits(true);
    setItems((prev) =>
      prev.map((dish) => (dish.id === dishId ? recalculateDishItem(updater(dish)) : dish))
    );
  };

  const handleMultiplierChange = (dishId: string, mult: number) => {
    triggerHaptic(5);
    updateDish(dishId, (dish) => ({
      ...dish,
      multiplier: mult,
    }));
  };

  const handleGramsChange = (dishId: string, nextGrams: number) => {
    const safeGrams = Math.max(5, Math.min(2000, Math.round(nextGrams)));
    updateDish(dishId, (dish) => {
      const nextMult = safeGrams / Math.max(1, dish.baseGrams);
      return {
        ...dish,
        multiplier: nextMult,
        portionLabel: `${safeGrams}g`,
      };
    });
  };

  const handleOilChange = (dishId: string, oilLevel: CookingOilLevel) => {
    triggerHaptic(5);
    updateDish(dishId, (dish) => ({
      ...dish,
      oilLevel,
    }));
  };

  const handleDeleteDish = (dishId: string) => {
    triggerHaptic(8);
    setHasManualEdits(true);
    setItems((prev) => prev.filter((d) => d.id !== dishId));
  };

  const handleReplaceDish = (updated: DishItem) => {
    setHasManualEdits(true);
    setItems((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleAppendFood = (food: FoodDBItem) => {
    triggerHaptic(10);
    const newDish = dishFromFoodDB(food);
    setHasManualEdits(true);
    setItems((prev) => [...prev, newDish]);
    setAddSearchQuery('');
    setShowAddDish(false);
    showToast(`已添加「${food.name}」`, 'success');
  };

  const handleRefine = async (overrideInstruction?: string) => {
    const instruction = (overrideInstruction ?? fixInput).trim();
    if (!instruction || isRefining) return;

    setRefineError(null);
    setIsRefining(true);
    triggerHaptic(10);

    try {
      const currentSnapshot: AIAnalysisResult = {
        title,
        items,
        healthScore: displayedHealthScore,
        aiSummary,
        providerUsed,
        isDemoResult: false,
      };
      const zhipuConfig = {
        provider: 'zhipu' as const,
        apiKey: aiConfig.apiKey.trim(),
        baseUrl: ZHIPU_DEFAULT_BASE_URL,
        model: ZHIPU_DEFAULT_MODEL,
        proxyUrl: '',
      };
      const refined = await refineMealAnalysis(
        currentSnapshot,
        instruction,
        imagePreview,
        zhipuConfig
      );
      setTitle(refined.title);
      setItems(refined.items);
      setAiSummary(refined.aiSummary);
      setBaseHealthScore(refined.healthScore);
      setHasManualEdits(false);
      setProviderUsed(refined.providerUsed);
      setFixInput('');
      setShowFixBox(false);
      showToast('已按你的说明重新核算热量', 'success');
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : '修正失败，请稍后重试');
    } finally {
      setIsRefining(false);
    }
  };

  const handleSaveMeal = async () => {
    if (items.length === 0 || isSaving) return;
    setIsSaving(true);

    try {
      const finalTitle =
        title.trim() ||
        (items.length === 1 ? items[0].name : `${items[0].name}等 ${items.length} 道菜`);

      const record: MealRecord = {
        id: createMealId(),
        date: captureTargetDate || getLocalDateStr(),
        timestamp: Date.now(),
        mealType,
        title: finalTitle,
        imageThumb: imageThumb || undefined,
        items,
        totalCalories: totals.totalCalories,
        totalProtein: totals.totalProtein,
        totalCarbs: totals.totalCarbs,
        totalFat: totals.totalFat,
        totalFiber: totals.totalFiber,
        healthScore: displayedHealthScore,
        aiSummary: aiSummary.trim() || undefined,
        source,
        providerUsed,
        isDemoResult: false,
      };

      await addMeal(record);
      showToast(`已记入${MEAL_TYPE_LABELS[mealType]} · ${totals.totalCalories} kcal`, 'success');
      onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败，请重试', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const isToday = captureTargetDate === getLocalDateStr();
  const saveButtonLabel = isToday
    ? '保存到今日饮食'
    : `保存到 ${captureTargetDate.slice(5)} 饮食`;

  const scoreColor =
    displayedHealthScore >= 8
      ? 'var(--emerald)'
      : displayedHealthScore >= 5
        ? 'var(--carbs)'
        : 'var(--danger)';

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pt-1 pb-6 space-y-4">
        {/* Photo Preview + Editable Title + Meal Type */}
        <div className="card-surface rounded-[24px] p-4 space-y-3.5">
          <div className="flex items-center gap-3">
            {imagePreview && (
              <img
                src={imagePreview}
                alt={title || '餐食预览'}
                className="w-16 h-16 rounded-2xl object-cover shrink-0"
                style={{ border: '1px solid var(--border)' }}
              />
            )}
            <div className="min-w-0 flex-1">
              <label className="block text-[11px] font-medium text-[var(--text-tertiary)] mb-1">
                餐食名称（点击可修改）
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="输入本餐名称"
                className="w-full text-[17px] font-bold bg-transparent outline-none text-[var(--text)] border-b border-transparent focus:border-[var(--border-strong)] pb-0.5"
              />
            </div>
          </div>

          {/* MealType 5-pill selector */}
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

        {/* Live Nutrition Summary Card */}
        <div className="card-surface rounded-[24px] p-4 space-y-3.5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                本餐预计总热量
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                <Flame className="w-5 h-5 text-[var(--carbs)] self-center" />
                <span className="text-[36px] leading-none font-bold tracking-tight text-[var(--text)]">
                  {totals.totalCalories}
                </span>
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">kcal</span>
              </div>
            </div>

            {settings.showHealthScore && (
              <div
                className="rounded-2xl px-3 py-2 text-right tabular-nums"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                }}
              >
                <p className="text-[10px] font-medium text-[var(--text-secondary)]">健康评分</p>
                <p className="text-[18px] font-bold leading-tight" style={{ color: scoreColor }}>
                  {displayedHealthScore}
                  <span className="text-[12px] font-medium text-[var(--text-tertiary)]">/10</span>
                </p>
              </div>
            )}
          </div>

          {/* Macros 3-column strip */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '蛋白质', val: totals.totalProtein, color: 'var(--protein)' },
              { label: '碳水', val: totals.totalCarbs, color: 'var(--carbs)' },
              { label: '脂肪', val: totals.totalFat, color: 'var(--fat)' },
            ].map((macro) => (
              <div
                key={macro.label}
                className="rounded-2xl px-3 py-2.5 tabular-nums"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: macro.color }}
                  />
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {macro.label}
                  </span>
                </div>
                <p className="text-[16px] font-bold text-[var(--text)] mt-1">
                  {macro.val}
                  <span className="text-[11px] font-normal text-[var(--text-tertiary)] ml-0.5">
                    g
                  </span>
                </p>
              </div>
            ))}
          </div>

          {/* AI Nutritionist Summary */}
          {aiSummary && (
            <div
              className="rounded-2xl px-3.5 py-2.5 flex items-start gap-2"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 8%, var(--surface-subtle))',
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0 text-[var(--emerald)] mt-0.5" />
              <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {aiSummary}
              </p>
            </div>
          )}
        </div>

        {/* AI Fix Result (修正识别) Expandable Section */}
        <div className="card-surface rounded-[22px] overflow-hidden">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(5);
              setShowFixBox((v) => !v);
            }}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Wand2 className="w-4 h-4 shrink-0 text-[var(--emerald)]" />
              <span className="text-[13.5px] font-semibold text-[var(--text)] truncate">
                AI 修正识别（改菜名、份量或用油）
              </span>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[12px] font-medium text-[var(--text-secondary)]">
              {showFixBox ? '收起' : '展开'}
            </span>
          </button>

          {showFixBox && (
            <div
              className="px-4 pb-4 pt-1 space-y-2.5 animate-fade-in"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              {!getEffectiveApiKey(aiConfig) && (
                <div
                  className="mt-2 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--carbs) 12%, transparent)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>需填入免费智谱 Key 才可使用 AI 自然语言修正</span>
                  <button
                    type="button"
                    onClick={onGoSettings}
                    className="press-scale shrink-0 whitespace-nowrap inline-flex items-center gap-0.5 font-semibold text-[var(--text)]"
                  >
                    <span>去填写</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  value={fixInput}
                  onChange={(e) => setFixInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleRefine();
                    }
                  }}
                  placeholder="例如：米饭换成糙米，减半份量，偏清淡"
                  className="flex-1 min-h-[44px] rounded-xl px-3.5 text-[13.5px] outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                />
                <button
                  type="button"
                  disabled={!fixInput.trim() || isRefining}
                  onClick={() => void handleRefine()}
                  className="press-scale min-h-[44px] px-4 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  {isRefining ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>修正</span>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {FIX_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isRefining}
                    onClick={() => {
                      setFixInput(chip);
                      void handleRefine(chip);
                    }}
                    className="press-scale rounded-full px-3 py-1 text-[11.5px] font-medium"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {refineError && (
                <p className="text-[12px] text-[var(--danger)]">{refineError}</p>
              )}
            </div>
          )}
        </div>

        {/* Multi-Dish Editable Cards */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[14px] font-bold text-[var(--text)]">
              菜品明细（{items.length} 项）
            </h3>
            <span className="text-[11.5px] text-[var(--text-tertiary)]">
              支持倍率、克重与中餐用油微调
            </span>
          </div>

          {items.length === 0 ? (
            <div
              className="rounded-2xl p-6 text-center space-y-2"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px dashed var(--border-strong)',
              }}
            >
              <p className="text-[14px] font-medium text-[var(--text-secondary)]">
                当前没有菜品项
              </p>
              <p className="text-[12px] text-[var(--text-tertiary)]">
                点击下方「+ 添加漏识别菜品」从食库补录
              </p>
            </div>
          ) : (
            items.map((dish) => (
              <div
                key={dish.id}
                className="card-surface rounded-[22px] p-4 space-y-3"
              >
                {/* Top row: dish name (tappable) + 换食材 + kcal + delete */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setEditingDish(dish);
                        }}
                        className="text-left text-[15.5px] font-bold text-[var(--text)] truncate max-w-full hover:underline"
                      >
                        {dish.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setEditingDish(dish);
                        }}
                        className="press-scale shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--emerald) 13%, var(--surface-subtle))',
                          color: 'var(--emerald)',
                        }}
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>换食材</span>
                      </button>
                      <span
                        className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {dish.portionGrams}g
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-[11.5px] tabular-nums">
                      <span style={{ color: 'var(--protein)' }}>蛋 {dish.protein}g</span>
                      <span style={{ color: 'var(--carbs)' }}>碳 {dish.carbs}g</span>
                      <span style={{ color: 'var(--fat)' }}>脂 {dish.fat}g</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <span className="text-[18px] font-bold text-[var(--text)]">
                        {dish.calories}
                      </span>
                      <span className="text-[11px] text-[var(--text-tertiary)] ml-0.5">
                        kcal
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteDish(dish.id)}
                      aria-label={`删除 ${dish.name}`}
                      className="press-scale w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                      style={{ backgroundColor: 'var(--surface-subtle)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Multiplier Pills */}
                <div className="grid grid-cols-6 gap-1">
                  {MULTIPLIERS.map((m) => {
                    const active = Math.abs(dish.multiplier - m) < 0.03;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleMultiplierChange(dish.id, m)}
                        className="press-scale min-h-[34px] rounded-xl text-[12px] font-semibold tabular-nums transition-colors"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent)'
                            : 'var(--surface-subtle)',
                          color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {m}x
                      </button>
                    );
                  })}
                </div>

                {/* Grams Stepper + Chinese Oil Level Toggle */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  {/* Fine-tune grams */}
                  <div
                    className="flex items-center gap-1 rounded-xl p-1"
                    style={{ backgroundColor: 'var(--surface-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(4);
                        handleGramsChange(dish.id, dish.portionGrams - 25);
                      }}
                      aria-label="减少 25 克"
                      className="press-scale w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text)]"
                      style={{ backgroundColor: 'var(--surface)' }}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center px-1">
                      <NumericInput
                        value={dish.portionGrams}
                        allowDecimal={false}
                        min={5}
                        max={2000}
                        fallbackOnEmpty={dish.portionGrams}
                        onValueChange={(parsed) => {
                          if (parsed > 0) {
                            handleGramsChange(dish.id, parsed);
                          }
                        }}
                        aria-label={`${dish.name} 克重`}
                        className="w-12 text-center bg-transparent text-[13px] font-semibold tabular-nums outline-none text-[var(--text)]"
                      />
                      <span className="text-[11px] text-[var(--text-tertiary)]">g</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(4);
                        handleGramsChange(dish.id, dish.portionGrams + 25);
                      }}
                      aria-label="增加 25 克"
                      className="press-scale w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text)]"
                      style={{ backgroundColor: 'var(--surface)' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Chinese Cooking Oil Level Toggle (only for oil-adjustable categories) */}
                  {isOilAdjustableCategory(dish.category) ? (
                    <div
                      className="flex items-center gap-0.5 rounded-xl p-1 flex-1 max-w-[175px]"
                      style={{ backgroundColor: 'var(--surface-subtle)' }}
                    >
                      {OIL_OPTIONS.map((opt) => {
                        const active = dish.oilLevel === opt.value;
                        const activeColor =
                          opt.value === 'light'
                            ? 'var(--emerald)'
                            : opt.value === 'heavy'
                              ? 'var(--carbs)'
                              : 'var(--text)';
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleOilChange(dish.id, opt.value)}
                            className="press-scale flex-1 min-h-[32px] rounded-lg text-[11.5px] font-semibold transition-all"
                            style={{
                              backgroundColor: active ? 'var(--surface)' : 'transparent',
                              color: active ? activeColor : 'var(--text-secondary)',
                              boxShadow: active ? 'var(--shadow-card)' : 'none',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span
                      className="rounded-xl px-3 min-h-[38px] inline-flex items-center justify-center text-[11.5px] font-medium text-[var(--text-tertiary)] shrink-0"
                      style={{ backgroundColor: 'var(--surface-subtle)' }}
                    >
                      本类无需调油
                    </span>
                  )}
                </div>

                {dish.notes && (
                  <p className="text-[11.5px] text-[var(--text-tertiary)] leading-snug">
                    {dish.notes}
                  </p>
                )}
              </div>
            ))
          )}

          {/* Add Missed Dish Inline Picker */}
          <div className="card-surface rounded-[22px] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setShowAddDish((v) => !v);
              }}
              className="w-full min-h-[48px] px-4 py-3 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-[var(--text)]"
            >
              {showAddDish ? (
                <>
                  <X className="w-4 h-4" />
                  <span>收起食库添加</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>添加漏识别菜品</span>
                </>
              )}
            </button>

            {showAddDish && (
              <div
                className="px-4 pb-4 pt-3 space-y-2.5 animate-fade-in"
                style={{ borderTop: '1px solid var(--border)' }}
              >
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addSearchQuery}
                    onChange={(e) => setAddSearchQuery(e.target.value)}
                    placeholder="搜菜名补录（如：卤蛋、白米饭、冰美式）"
                    className="w-full min-h-[42px] rounded-xl pl-9 pr-3 text-[13.5px] outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>
                <div className="max-h-52 overflow-y-auto no-scrollbar space-y-1.5">
                  {quickAddMatches.map((food) => {
                    const kcal = Math.round(
                      (food.caloriesPer100g * food.defaultPortion.grams) / 100
                    );
                    return (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => handleAppendFood(food)}
                        className="press-scale w-full rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 text-left"
                        style={{ backgroundColor: 'var(--surface-subtle)' }}
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[var(--text)] truncate">
                            {food.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {food.defaultPortion.label}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-[13px] font-bold text-[var(--text)]">
                            {kcal} kcal
                          </span>
                          <Plus className="w-4 h-4 text-[var(--emerald)]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Bottom Save Button */}
      <div
        className="shrink-0 px-4 pt-3 pb-4 pb-safe"
        style={{
          backgroundColor: 'var(--surface)',
          borderTop: '1px solid var(--border)',
        }}
      >
        <button
          type="button"
          disabled={items.length === 0 || isSaving}
          onClick={() => void handleSaveMeal()}
          className="press-scale w-full min-h-[52px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 transition-opacity disabled:opacity-45"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-fg)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {isSaving ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              <Check className="w-5 h-5" strokeWidth={2.5} />
              <span>
                {saveButtonLabel}（{totals.totalCalories} kcal）
              </span>
            </>
          )}
        </button>
      </div>

      {/* Per-Dish Ingredient Replacement & Nutrition Edit Modal */}
      {editingDish && (
        <DishEditModal
          dish={editingDish}
          onSave={handleReplaceDish}
          onClose={() => setEditingDish(null)}
        />
      )}
    </div>
  );
};

export default MealReviewEditor;
