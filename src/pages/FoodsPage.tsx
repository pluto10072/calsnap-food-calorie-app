import React, { useMemo, useState } from 'react';
import { BookOpen, Heart, Plus, Search, Trash2, X } from 'lucide-react';
import {
  CHINESE_FOODS,
  FOOD_CATEGORY_LABELS,
  searchFoodDatabase,
} from '../data/chineseFoods';
import { useApp } from '../context/AppContext';
import type { FoodCategory, FoodDBItem } from '../types';
import AddCustomFoodModal from '../components/foods/AddCustomFoodModal';
import QuickLogFoodSheet from '../components/foods/QuickLogFoodSheet';

type CategoryFilter = 'all' | 'favorites' | 'custom' | Exclude<FoodCategory, 'custom'>;

const FILTER_CHIPS: Array<{ id: CategoryFilter; label: string }> = [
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

const FoodsPage: React.FC = () => {
  const {
    customFoods,
    favoriteFoodIds,
    toggleFavoriteFood,
    deleteCustomFood,
    showToast,
    triggerHaptic,
  } = useApp();

  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [quickLogFood, setQuickLogFood] = useState<FoodDBItem | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const allFoods = useMemo(() => [...customFoods, ...CHINESE_FOODS], [customFoods]);
  const favSet = useMemo(() => new Set(favoriteFoodIds), [favoriteFoodIds]);

  const displayedFoods = useMemo(() => {
    if (activeCategory === 'custom') {
      return searchFoodDatabase(query, customFoods, 'all', favoriteFoodIds);
    }
    return searchFoodDatabase(query, allFoods, activeCategory, favoriteFoodIds);
  }, [activeCategory, allFoods, customFoods, favoriteFoodIds, query]);

  const handleDeleteCustom = async (e: React.MouseEvent, food: FoodDBItem) => {
    e.stopPropagation();
    await deleteCustomFood(food.id);
    showToast(`已删除自定义食物「${food.name}」`, 'info');
  };

  return (
    <div className="min-h-full">
      {/* Page Header */}
      <header className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--text)] leading-tight">
            中餐食库
          </h1>
          <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
            收录 {allFoods.length} 种常见食物
            {customFoods.length > 0 ? `（含 ${customFoods.length} 项自建）` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(8);
            setIsAddModalOpen(true);
          }}
          className="press-scale shrink-0 min-h-[44px] px-4 rounded-full text-[13px] font-semibold flex items-center gap-1.5"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-fg)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          <span>自定义食物</span>
        </button>
      </header>

      {/* Sticky Search & Category Filter Bar */}
      <div
        className="sticky top-0 z-20 px-5 pt-2 pb-3 space-y-2.5 backdrop-blur-xl"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 88%, transparent)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜菜名、饮品或拼音（如 鸡胸、naicha）"
            className="w-full min-h-[44px] rounded-2xl pl-10 pr-10 text-[14px] outline-none"
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--text)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-card)',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {FILTER_CHIPS.map((chip) => {
            const active = activeCategory === chip.id;
            const count =
              chip.id === 'favorites'
                ? favoriteFoodIds.length
                : chip.id === 'custom'
                  ? customFoods.length
                  : null;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  triggerHaptic(5);
                  setActiveCategory(chip.id);
                }}
                className="press-scale shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors flex items-center gap-1"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                  border: `1px solid ${active ? 'transparent' : 'var(--border)'}`,
                }}
              >
                <span>{chip.label}</span>
                {count !== null && count > 0 && (
                  <span className="text-[11px] opacity-75 tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Food List */}
      <div className="px-5 pt-3 pb-6 space-y-2.5">
        {displayedFoods.length === 0 ? (
          <div className="card-surface rounded-[24px] p-8 text-center space-y-3 mt-2">
            <div
              className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              <BookOpen className="w-6 h-6 text-[var(--text-tertiary)]" />
            </div>
            <div>
              <p className="text-[15px] font-semibold text-[var(--text)]">
                {activeCategory === 'favorites'
                  ? '暂无收藏的常吃食物'
                  : activeCategory === 'custom'
                    ? '还没有添加自定义食物'
                    : '没有找到匹配的食物'}
              </p>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-1">
                {activeCategory === 'favorites'
                  ? '点击任意食物右侧的爱心图标，常吃菜品触手可及'
                  : '可以点击右上角「+ 自定义食物」录入你的专属食谱'}
              </p>
            </div>
            {activeCategory === 'custom' && (
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="press-scale inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full text-[13.5px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Plus className="w-4 h-4" />
                <span>立即创建自定义食物</span>
              </button>
            )}
          </div>
        ) : (
          displayedFoods.map((food) => {
            const grams = food.defaultPortion.grams;
            const factor = grams / 100;
            const kcal = Math.round(food.caloriesPer100g * factor);
            const p = Math.round(food.proteinPer100g * factor * 10) / 10;
            const c = Math.round(food.carbsPer100g * factor * 10) / 10;
            const f = Math.round(food.fatPer100g * factor * 10) / 10;
            const isFav = favSet.has(food.id);

            return (
              <div
                key={food.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  triggerHaptic(6);
                  setQuickLogFood(food);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setQuickLogFood(food);
                  }
                }}
                className="card-surface press-scale rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[15px] font-semibold text-[var(--text)] truncate">
                      {food.name}
                    </h3>
                    {food.isCustom && (
                      <span
                        className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                          color: 'var(--emerald)',
                        }}
                      >
                        自定义
                      </span>
                    )}
                  </div>

                  <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 truncate tabular-nums">
                    {food.defaultPortion.label}
                  </p>

                  {/* Compact Macro Pills */}
                  <div className="flex items-center gap-1.5 mt-2 flex-wrap tabular-nums">
                    <span
                      className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--protein) 12%, transparent)',
                        color: 'var(--protein)',
                      }}
                    >
                      蛋 {p}g
                    </span>
                    <span
                      className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--carbs) 13%, transparent)',
                        color: 'var(--carbs)',
                      }}
                    >
                      碳 {c}g
                    </span>
                    <span
                      className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--fat) 12%, transparent)',
                        color: 'var(--fat)',
                      }}
                    >
                      脂 {f}g
                    </span>
                  </div>
                </div>

                {/* Right side: kcal + Favorite + Delete(custom) + Quick Log + */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right pr-1 tabular-nums">
                    <span className="text-[18px] font-bold text-[var(--text)] leading-none block">
                      {kcal}
                    </span>
                    <span className="text-[10.5px] text-[var(--text-tertiary)]">kcal</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleFavoriteFood(food.id);
                    }}
                    aria-label={isFav ? `取消收藏 ${food.name}` : `收藏 ${food.name}`}
                    className="press-scale w-9 h-9 rounded-full flex items-center justify-center transition-colors"
                    style={{
                      color: isFav ? 'var(--protein)' : 'var(--text-tertiary)',
                      backgroundColor: isFav
                        ? 'color-mix(in srgb, var(--protein) 12%, transparent)'
                        : 'transparent',
                    }}
                  >
                    <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                  </button>

                  {food.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteCustom(e, food)}
                      aria-label={`删除 ${food.name}`}
                      className="press-scale w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic(8);
                      setQuickLogFood(food);
                    }}
                    aria-label={`快速记入 ${food.name}`}
                    className="press-scale w-9 h-9 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.5} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modals / Sheets */}
      <QuickLogFoodSheet food={quickLogFood} onClose={() => setQuickLogFood(null)} />
      <AddCustomFoodModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
    </div>
  );
};

export default FoodsPage;
