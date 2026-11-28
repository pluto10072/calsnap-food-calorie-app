import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { FOOD_CATEGORY_LABELS } from '../../data/chineseFoods';
import { useApp } from '../../context/AppContext';
import { isOilAdjustableCategory } from '../../services/nutritionCalc';
import type { CookingOilLevel, FoodCategory, FoodDBItem } from '../../types';
import { sanitizeNumericDraft } from '../common/NumericInput';

interface AddCustomFoodModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type InputBasis = 'per100g' | 'perServing';

const CATEGORY_OPTIONS: FoodCategory[] = [
  'home_dish',
  'staple',
  'breakfast',
  'noodle_soup',
  'hotpot_bbq',
  'western_jp_kr',
  'fast_food',
  'meat',
  'vegetable',
  'drink',
  'fruit',
  'baking_dessert',
  'sauce_oil',
  'snack',
  'custom',
];

const OIL_OPTIONS: Array<{ value: CookingOilLevel; label: string }> = [
  { value: 'light', label: '少油' },
  { value: 'normal', label: '正常' },
  { value: 'heavy', label: '偏油' },
];

const AddCustomFoodModal: React.FC<AddCustomFoodModalProps> = ({ isOpen, onClose }) => {
  const { addCustomFood, showToast, triggerHaptic } = useApp();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('home_dish');
  const [unitName, setUnitName] = useState('1份');
  const [unitGrams, setUnitGrams] = useState('150');
  const [basis, setBasis] = useState<InputBasis>('per100g');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [oilLevel, setOilLevel] = useState<CookingOilLevel>('normal');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const parsedServingGrams = Math.max(1, parseFloat(unitGrams) || 100);

  const normalizedPer100g = useMemo(() => {
    const rawCal = Math.max(0, parseFloat(calories) || 0);
    const rawP = Math.max(0, parseFloat(protein) || 0);
    const rawC = Math.max(0, parseFloat(carbs) || 0);
    const rawF = Math.max(0, parseFloat(fat) || 0);
    const rawFiber = Math.max(0, parseFloat(fiber) || 0);

    const factor = basis === 'perServing' ? 100 / parsedServingGrams : 1;
    const round1 = (n: number) => Math.round(n * 10) / 10;

    return {
      caloriesPer100g: Math.round(rawCal * factor),
      proteinPer100g: round1(rawP * factor),
      carbsPer100g: round1(rawC * factor),
      fatPer100g: round1(rawF * factor),
      fiberPer100g: round1(rawFiber * factor),
    };
  }, [basis, calories, carbs, fat, fiber, parsedServingGrams, protein]);

  if (!isOpen) return null;

  const resetForm = () => {
    setName('');
    setCategory('home_dish');
    setUnitName('1份');
    setUnitGrams('150');
    setBasis('per100g');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setFiber('');
    setOilLevel('normal');
    setError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('请填写食物名称');
      return;
    }

    const calNum = parseFloat(calories);
    if (!Number.isFinite(calNum) || calNum < 0) {
      setError('请填写有效的热量数值');
      return;
    }

    const gramsNum = Math.max(1, Math.round(parsedServingGrams));
    const trimmedUnit = unitName.trim() || '1份';
    const defaultPortionLabel = `${trimmedUnit} (${gramsNum}g)`;

    const portions =
      gramsNum === 100
        ? [{ label: defaultPortionLabel, grams: 100 }]
        : [
            { label: defaultPortionLabel, grams: gramsNum },
            { label: `半份 (${Math.max(1, Math.round(gramsNum / 2))}g)`, grams: Math.max(1, Math.round(gramsNum / 2)) },
            { label: '100g', grams: 100 },
          ];

    const newFood: FoodDBItem = {
      id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      aliases: [trimmedName],
      category,
      caloriesPer100g: normalizedPer100g.caloriesPer100g,
      proteinPer100g: normalizedPer100g.proteinPer100g,
      carbsPer100g: normalizedPer100g.carbsPer100g,
      fatPer100g: normalizedPer100g.fatPer100g,
      fiberPer100g: normalizedPer100g.fiberPer100g,
      defaultPortion: portions[0],
      portions,
      defaultOilLevel: isOilAdjustableCategory(category) ? oilLevel : 'normal',
      isCustom: true,
    };

    setIsSaving(true);
    try {
      await addCustomFood(newFood);
      showToast(`已添加到自定义食库：「${trimmedName}」`, 'success');
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请重试');
    } finally {
      setIsSaving(false);
    }
  };

  const perServingPreviewCal = Math.round(
    (normalizedPer100g.caloriesPer100g * parsedServingGrams) / 100
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center animate-fade-in"
      style={{ backgroundColor: 'var(--backdrop)' }}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="添加自定义食物"
    >
      <div
        className="w-full max-w-[430px] max-h-[90dvh] rounded-t-[30px] flex flex-col overflow-hidden animate-sheet-up"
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

        <div className="px-5 py-2 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-[18px] font-bold text-[var(--text)]">添加自定义食物</h3>
            <p className="text-[12px] text-[var(--text-secondary)]">
              支持常吃私房菜、公司食堂或包装营养标签录入
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭"
            className="press-scale w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-3 space-y-4">
            {/* Food Name */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                食物名称 *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="例如：自制黑椒鸡胸肉、公司食堂红烧鱼块"
                className="w-full min-h-[46px] rounded-2xl px-4 text-[14.5px] outline-none"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              />
            </div>

            {/* Category Selector */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                所属分类
              </label>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {CATEGORY_OPTIONS.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        triggerHaptic(4);
                        setCategory(cat);
                      }}
                      className="press-scale shrink-0 rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {FOOD_CATEGORY_LABELS[cat]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Default Household Unit + Grams */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  常用单位名称
                </label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="1份 / 1碗 / 1个"
                  className="w-full min-h-[44px] rounded-2xl px-3.5 text-[14px] outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  单份克重 (g / ml)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={unitGrams}
                  onChange={(e) => setUnitGrams(sanitizeNumericDraft(e.target.value, false))}
                  placeholder="150"
                  className="w-full min-h-[44px] rounded-2xl px-3.5 text-[14px] tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                />
              </div>
            </div>

            {/* Basis Toggle: per 100g vs per serving */}
            <div className="space-y-2">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                营养数值填写基准
              </label>
              <div
                className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                {[
                  { id: 'per100g' as const, label: '按每 100g 填写' },
                  { id: 'perServing' as const, label: `按每份 (${Math.round(parsedServingGrams)}g)` },
                ].map((opt) => {
                  const active = basis === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        setBasis(opt.id);
                      }}
                      className="press-scale min-h-[38px] rounded-xl text-[12.5px] font-semibold transition-all"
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
            </div>

            {/* Nutrition Numbers */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  热量 (kcal) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={calories}
                  onChange={(e) => {
                    setCalories(sanitizeNumericDraft(e.target.value, true));
                    if (error) setError(null);
                  }}
                  placeholder={basis === 'per100g' ? '例如：165' : '例如：248'}
                  className="w-full min-h-[46px] rounded-2xl px-4 text-[16px] font-bold tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                />
              </div>

              {[
                { label: '蛋白质 (g)', val: protein, set: setProtein, color: 'var(--protein)' },
                { label: '碳水 (g)', val: carbs, set: setCarbs, color: 'var(--carbs)' },
                { label: '脂肪 (g)', val: fat, set: setFat, color: 'var(--fat)' },
                { label: '膳食纤维 (g 可选)', val: fiber, set: setFiber, color: 'var(--emerald)' },
              ].map((field) => (
                <div key={field.label} className="space-y-1">
                  <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: field.color }}
                    />
                    <span>{field.label}</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={field.val}
                    onChange={(e) => field.set(sanitizeNumericDraft(e.target.value, true))}
                    placeholder="0"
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

            {/* Default Oil Level */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                默认用油程度
              </label>
              {isOilAdjustableCategory(category) ? (
                <div
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl"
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
                        className="press-scale min-h-[36px] rounded-xl text-[12.5px] font-semibold"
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
                  className="rounded-2xl px-4 py-2.5 text-[12.5px] font-medium text-[var(--text-tertiary)]"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  本类无需调油（直接按标准营养数据计算）
                </div>
              )}
            </div>

            {/* Normalized Preview Strip */}
            <div
              className="rounded-2xl px-4 py-3 flex items-center justify-between text-[12px] tabular-nums"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <span className="text-[var(--text-secondary)]">
                折合每 100g：<strong className="text-[var(--text)]">{normalizedPer100g.caloriesPer100g}</strong> kcal
              </span>
              <span className="text-[var(--text-secondary)]">
                每份：<strong className="text-[var(--text)]">{perServingPreviewCal}</strong> kcal
              </span>
            </div>

            {error && (
              <p className="text-[13px] font-medium text-[var(--danger)] px-1">{error}</p>
            )}
          </div>

          <div
            className="px-5 pt-3 pb-4 pb-safe shrink-0"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <button
              type="submit"
              disabled={isSaving}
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
                  <span>保存到食库</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddCustomFoodModal;
