import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  Flame,
  Scale,
  Target,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  ACTIVITY_LEVEL_LABELS,
  calculateBMR,
  calculateRecommendedTargets,
  calculateTDEE,
  GOAL_MODE_LABELS,
} from '../../services/nutritionCalc';
import type { ActivityLevel, Gender, GoalMode, UserProfile } from '../../types';
import { NumericInput } from '../common/NumericInput';

const ACTIVITY_OPTIONS: ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

const GOAL_OPTIONS: GoalMode[] = ['lose', 'maintain', 'gain'];

function getBmiCategory(bmi: number): { label: string; color: string } {
  if (bmi < 18.5) return { label: '偏瘦', color: 'var(--water)' };
  if (bmi < 24) return { label: '正常', color: 'var(--emerald)' };
  if (bmi < 28) return { label: '超重', color: 'var(--carbs)' };
  return { label: '偏胖', color: 'var(--danger)' };
}

const ProfileGoalSection: React.FC = () => {
  const { profile, updateProfile, showToast, triggerHaptic } = useApp();

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const bmi = useMemo(() => {
    const hMeters = Math.max(1, profile.heightCm) / 100;
    return Math.round((profile.weightKg / (hMeters * hMeters)) * 10) / 10;
  }, [profile.heightCm, profile.weightKg]);

  const bmiStatus = useMemo(() => getBmiCategory(bmi), [bmi]);

  const draftMetabolism = useMemo(
    () => ({
      bmr: calculateBMR(draft),
      tdee: calculateTDEE(draft),
    }),
    [draft]
  );

  const handleRecalculate = () => {
    triggerHaptic(10);
    const rec = calculateRecommendedTargets({
      gender: draft.gender,
      age: Math.max(12, Math.min(95, draft.age || 26)),
      heightCm: Math.max(120, Math.min(230, draft.heightCm || 165)),
      weightKg: Math.max(30, Math.min(220, draft.weightKg || 58)),
      activityLevel: draft.activityLevel,
      goalMode: draft.goalMode,
    });

    setDraft((prev) => ({
      ...prev,
      dailyCalories: rec.dailyCalories,
      dailyProtein: rec.dailyProtein,
      dailyCarbs: rec.dailyCarbs,
      dailyFat: rec.dailyFat,
      dailyWaterMl: rec.dailyWaterMl,
    }));
    showToast(`已按科学公式重算：每日建议 ${rec.dailyCalories} kcal`, 'info');
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const sanitized: UserProfile = {
        ...draft,
        name: draft.name.trim() || '食客',
        age: Math.max(12, Math.min(95, Math.round(draft.age || 26))),
        heightCm: Math.max(120, Math.min(230, Math.round(draft.heightCm || 165))),
        weightKg: Math.max(30, Math.min(220, Math.round((draft.weightKg || 58) * 10) / 10)),
        targetWeightKg: Math.max(
          30,
          Math.min(220, Math.round((draft.targetWeightKg || 55) * 10) / 10)
        ),
        dailyCalories: Math.max(800, Math.min(6000, Math.round(draft.dailyCalories || 1600))),
        dailyProtein: Math.max(20, Math.min(400, Math.round(draft.dailyProtein || 100))),
        dailyCarbs: Math.max(20, Math.min(800, Math.round(draft.dailyCarbs || 160))),
        dailyFat: Math.max(15, Math.min(250, Math.round(draft.dailyFat || 50))),
        dailyWaterMl: Math.max(800, Math.min(6000, Math.round(draft.dailyWaterMl || 2000))),
        onboarded: true,
      };
      await updateProfile(sanitized);
      triggerHaptic([8, 25, 8]);
      showToast('个人档案与每日目标已保存', 'success');
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          个人档案与智能目标
        </h2>
        <span
          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
            color: 'var(--emerald)',
          }}
        >
          {GOAL_MODE_LABELS[profile.goalMode]}
        </span>
      </div>

      <div className="card-surface rounded-[24px] overflow-hidden">
        {/* Current Goal Overview */}
        <div className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
                <Target className="w-3.5 h-3.5 text-[var(--emerald)]" />
                <span>每日热量目标</span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
                <Flame className="w-5 h-5 text-[var(--carbs)] self-center" />
                <span className="text-[32px] font-bold leading-none text-[var(--text)]">
                  {profile.dailyCalories}
                </span>
                <span className="text-[13px] text-[var(--text-secondary)]">kcal / 天</span>
              </div>
            </div>

            <div
              className="rounded-2xl px-3 py-2 text-right tabular-nums"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-end gap-1 text-[11px] text-[var(--text-secondary)]">
                <Scale className="w-3 h-3" />
                <span>BMI</span>
              </div>
              <div className="flex items-baseline justify-end gap-1 mt-0.5">
                <span className="text-[17px] font-bold text-[var(--text)]">{bmi.toFixed(1)}</span>
                <span className="text-[11px] font-semibold" style={{ color: bmiStatus.color }}>
                  {bmiStatus.label}
                </span>
              </div>
            </div>
          </div>

          {/* Macro & Water Summary Grid */}
          <div className="grid grid-cols-4 gap-2 tabular-nums">
            {[
              { label: '蛋白质', value: `${profile.dailyProtein}g`, color: 'var(--protein)' },
              { label: '碳水', value: `${profile.dailyCarbs}g`, color: 'var(--carbs)' },
              { label: '脂肪', value: `${profile.dailyFat}g`, color: 'var(--fat)' },
              { label: '饮水', value: `${profile.dailyWaterMl}ml`, color: 'var(--water)' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl px-2.5 py-2"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <div className="flex items-center gap-1">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-[10.5px] text-[var(--text-secondary)]">{item.label}</span>
                </div>
                <p className="text-[13.5px] font-bold text-[var(--text)] mt-1 truncate">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] px-0.5 tabular-nums">
            <span>
              {profile.gender === 'male' ? '男' : '女'} · {profile.age}岁 · {profile.heightCm}cm ·{' '}
              {profile.weightKg}kg → 目标 {profile.targetWeightKg}kg
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(6);
              setDraft(profile);
              setIsEditing((v) => !v);
            }}
            className="press-scale w-full min-h-[44px] rounded-2xl px-4 text-[13.5px] font-semibold flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            <span>{isEditing ? '收起档案编辑' : '调整身体数据与每日目标'}</span>
            {isEditing ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {/* Expandable Profile & Target Editor */}
        {isEditing && (
          <div
            className="p-4 space-y-4 animate-fade-in"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            {/* Gender & Nickname */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                  昵称
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-[14px] outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                  性别
                </label>
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl min-h-[44px]"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  {(['female', 'male'] as Gender[]).map((g) => {
                    const active = draft.gender === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setDraft({ ...draft, gender: g })}
                        className="rounded-lg text-[13px] font-semibold transition-all"
                        style={{
                          backgroundColor: active ? 'var(--surface)' : 'transparent',
                          color: active ? 'var(--text)' : 'var(--text-secondary)',
                          boxShadow: active ? 'var(--shadow-card)' : 'none',
                        }}
                      >
                        {g === 'male' ? '男' : '女'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Body Metrics Grid */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { key: 'age' as const, label: '年龄（岁）', allowDecimal: false, min: 12, max: 95 },
                { key: 'heightCm' as const, label: '身高（cm）', allowDecimal: false, min: 120, max: 230 },
                { key: 'weightKg' as const, label: '当前体重（kg）', allowDecimal: true, min: 30, max: 220 },
                { key: 'targetWeightKg' as const, label: '目标体重（kg）', allowDecimal: true, min: 30, max: 220 },
              ].map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                    {field.label}
                  </label>
                  <NumericInput
                    value={draft[field.key]}
                    allowDecimal={field.allowDecimal}
                    min={field.min}
                    max={field.max}
                    onValueChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        [field.key]: val,
                      }))
                    }
                    className="w-full min-h-[44px] rounded-xl px-3.5 text-[14.5px] font-semibold tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Activity Level */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                日常活动强度
              </label>
              <select
                value={draft.activityLevel}
                onChange={(e) =>
                  setDraft({ ...draft, activityLevel: e.target.value as ActivityLevel })
                }
                className="w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px] outline-none"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              >
                {ACTIVITY_OPTIONS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {ACTIVITY_LEVEL_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>

            {/* Goal Mode */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[var(--text-secondary)]">
                管理目标
              </label>
              <div
                className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                {GOAL_OPTIONS.map((mode) => {
                  const active = draft.goalMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        setDraft({ ...draft, goalMode: mode });
                      }}
                      className="press-scale min-h-[40px] rounded-xl text-[13px] font-semibold transition-all"
                      style={{
                        backgroundColor: active ? 'var(--surface)' : 'transparent',
                        color: active ? 'var(--text)' : 'var(--text-secondary)',
                        boxShadow: active ? 'var(--shadow-card)' : 'none',
                      }}
                    >
                      {GOAL_MODE_LABELS[mode]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Formula Recalculate CTA + BMR/TDEE Reference */}
            <div
              className="rounded-2xl p-3.5 space-y-2.5"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 10%, var(--surface-subtle))',
                border: '1px solid color-mix(in srgb, var(--emerald) 26%, var(--border))',
              }}
            >
              <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)] tabular-nums">
                <span>基础代谢 BMR ≈ {draftMetabolism.bmr} kcal</span>
                <span>总消耗 TDEE ≈ {draftMetabolism.tdee} kcal</span>
              </div>
              <button
                type="button"
                onClick={handleRecalculate}
                className="press-scale w-full min-h-[44px] rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--emerald)',
                  color: '#FFFFFF',
                }}
              >
                <Calculator className="w-4 h-4" />
                <span>按科学公式重算目标</span>
              </button>
            </div>

            {/* Direct Manual Macro Overrides */}
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
                手动微调每日预算（可直接修改）
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1 col-span-2">
                  <label className="text-[11.5px] text-[var(--text-secondary)]">
                    每日热量预算 (kcal)
                  </label>
                  <NumericInput
                    value={draft.dailyCalories}
                    allowDecimal={false}
                    min={800}
                    max={6000}
                    onValueChange={(val) =>
                      setDraft((prev) => ({ ...prev, dailyCalories: val }))
                    }
                    className="w-full min-h-[44px] rounded-xl px-3.5 text-[15px] font-bold tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>

                {[
                  { key: 'dailyProtein' as const, label: '蛋白质 (g)', dot: 'var(--protein)', min: 20, max: 400 },
                  { key: 'dailyCarbs' as const, label: '碳水 (g)', dot: 'var(--carbs)', min: 20, max: 800 },
                  { key: 'dailyFat' as const, label: '脂肪 (g)', dot: 'var(--fat)', min: 15, max: 250 },
                  { key: 'dailyWaterMl' as const, label: '饮水目标 (ml)', dot: 'var(--water)', min: 800, max: 6000 },
                ].map((f) => (
                  <div key={f.key} className="space-y-1">
                    <label className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)]">
                      {f.key === 'dailyWaterMl' ? (
                        <Droplets className="w-3 h-3 text-[var(--water)]" />
                      ) : (
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: f.dot }}
                        />
                      )}
                      <span>{f.label}</span>
                    </label>
                    <NumericInput
                      value={draft[f.key]}
                      allowDecimal={false}
                      min={f.min}
                      max={f.max}
                      onValueChange={(val) =>
                        setDraft((prev) => ({ ...prev, [f.key]: val }))
                      }
                      className="w-full min-h-[42px] rounded-xl px-3 text-[14px] font-semibold tabular-nums outline-none"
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

            {/* Save Button */}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              className="press-scale w-full min-h-[48px] rounded-2xl text-[14.5px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              <Check className="w-4 h-4" strokeWidth={2.5} />
              <span>保存档案与目标</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

export default ProfileGoalSection;
