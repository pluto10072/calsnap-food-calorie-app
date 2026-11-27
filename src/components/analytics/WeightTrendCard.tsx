import React, { useEffect, useId, useMemo, useState } from 'react';
import { Check, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import type { ToastVariant, UserProfile, WeightEntry } from '../../types';
import { getLocalDateStr } from '../../services/nutritionCalc';

interface WeightTrendCardProps {
  weights: WeightEntry[];
  profile: UserProfile;
  onLogWeight: (weightKg: number, date?: string) => Promise<void>;
  onToast: (text: string, variant?: ToastVariant) => void;
}

interface BmiMeta {
  value: number;
  label: string;
  color: string;
}

function getChineseBMI(weightKg: number, heightCm: number): BmiMeta {
  const heightM = Math.max(1, heightCm) / 100;
  const value = Math.round((weightKg / (heightM * heightM)) * 10) / 10;

  if (value < 18.5) {
    return { value, label: '偏瘦', color: 'var(--water)' };
  }
  if (value < 24.0) {
    return { value, label: '正常', color: 'var(--emerald)' };
  }
  if (value < 28.0) {
    return { value, label: '超重', color: 'var(--carbs)' };
  }
  return { value, label: '偏胖', color: 'var(--danger)' };
}

function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return `${m}/${d}`;
}

export const WeightTrendCard: React.FC<WeightTrendCardProps> = ({
  weights,
  profile,
  onLogWeight,
  onToast,
}) => {
  const gradientId = useId();
  const recentWeights = useMemo(() => weights.slice(-20), [weights]);
  const latestEntry = recentWeights[recentWeights.length - 1] ?? null;
  const currentWeight = latestEntry ? latestEntry.weightKg : profile.weightKg;

  const [inputValue, setInputValue] = useState<string>(String(currentWeight));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(
    Math.max(0, recentWeights.length - 1)
  );

  useEffect(() => {
    setInputValue(String(currentWeight));
  }, [currentWeight]);

  useEffect(() => {
    setSelectedIndex(Math.max(0, recentWeights.length - 1));
  }, [recentWeights.length]);

  const bmi = useMemo(
    () => getChineseBMI(currentWeight, profile.heightCm),
    [currentWeight, profile.heightCm]
  );

  const targetGap = Math.round((currentWeight - profile.targetWeightKg) * 10) / 10;
  const absGap = Math.abs(targetGap);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(inputValue);
    if (!Number.isFinite(parsed) || parsed < 25 || parsed > 250) {
      onToast('请输入合理体重（25 – 250 kg）', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const rounded = Math.round(parsed * 10) / 10;
      await onLogWeight(rounded, getLocalDateStr());
      onToast(`已记录今日体重 ${rounded.toFixed(1)} kg`, 'success');
    } catch {
      onToast('体重记录失败，请重试', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // SVG Line / Area Geometry (dedicated right gutter prevents target pill collisions)
  const svgWidth = 340;
  const svgHeight = 136;
  const padLeft = 14;
  const padRight = 64;
  const padTop = 18;
  const padBottom = 22;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const chartData = useMemo(() => {
    if (recentWeights.length === 0) return null;

    const values = recentWeights.map((w) => w.weightKg);
    let minVal = Math.min(...values);
    let maxVal = Math.max(...values);

    const includeTargetLine =
      Math.abs(profile.targetWeightKg - currentWeight) <= 12;
    if (includeTargetLine) {
      minVal = Math.min(minVal, profile.targetWeightKg);
      maxVal = Math.max(maxVal, profile.targetWeightKg);
    }

    const span = Math.max(1.5, maxVal - minVal);
    const domainMin = minVal - span * 0.2;
    const domainMax = maxVal + span * 0.2;
    const domainSpan = domainMax - domainMin;

    const toY = (val: number) =>
      padTop + plotHeight * (1 - (val - domainMin) / domainSpan);

    const points = recentWeights.map((entry, idx) => {
      const x =
        recentWeights.length === 1
          ? padLeft + plotWidth / 2
          : padLeft + (idx / (recentWeights.length - 1)) * plotWidth;
      const y = toY(entry.weightKg);
      return { ...entry, x, y };
    });

    // Smooth cubic path using midpoint control points
    let linePath = '';
    if (points.length >= 2) {
      linePath = `M ${points[0].x} ${points[0].y}`;
      for (let i = 0; i < points.length - 1; i++) {
        const curr = points[i];
        const next = points[i + 1];
        const midX = (curr.x + next.x) / 2;
        linePath += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
      }
    }

    const areaPath =
      points.length >= 2
        ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotHeight} L ${points[0].x} ${padTop + plotHeight} Z`
        : '';

    const targetY = includeTargetLine ? toY(profile.targetWeightKg) : null;

    return { points, linePath, areaPath, targetY };
  }, [currentWeight, plotHeight, plotWidth, profile.targetWeightKg, recentWeights]);

  const activePoint =
    chartData && chartData.points[selectedIndex]
      ? chartData.points[selectedIndex]
      : chartData?.points[chartData.points.length - 1] ?? null;

  return (
    <section
      aria-label="体重与 BMI 趋势"
      className="card-surface rounded-[24px] p-4 space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-[13px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
            }}
          >
            <Scale className="w-[18px] h-[18px]" strokeWidth={2.1} />
          </div>
          <div>
            <h2 className="text-[15px] font-bold text-[var(--text)]">体重与 BMI</h2>
            <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5 tabular-nums">
              目标体重 {profile.targetWeightKg.toFixed(1)} kg
            </p>
          </div>
        </div>

        {/* Chinese BMI Standard Badge */}
        <div
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums"
          style={{
            backgroundColor: `color-mix(in srgb, ${bmi.color} 14%, transparent)`,
            color: bmi.color,
          }}
        >
          <span>BMI {bmi.value.toFixed(1)}</span>
          <span className="opacity-45">·</span>
          <span>{bmi.label}</span>
        </div>
      </div>

      {/* Latest Weight + Target Gap */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="text-[11px] text-[var(--text-tertiary)] block">
            {latestEntry ? `最近记录 (${formatShortDate(latestEntry.date)})` : '当前体重'}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
            <span className="text-[32px] font-bold leading-none tracking-tight text-[var(--text)]">
              {currentWeight.toFixed(1)}
            </span>
            <span className="text-[13px] font-medium text-[var(--text-tertiary)]">
              kg
            </span>
          </div>
        </div>

        <div className="text-right">
          {absGap < 0.1 ? (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
              已达成目标体重
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {targetGap > 0 ? (
                <TrendingDown className="w-3.5 h-3.5 text-[var(--emerald)]" />
              ) : (
                <TrendingUp className="w-3.5 h-3.5 text-[var(--water)]" />
              )}
              {targetGap > 0
                ? `距目标还差 ${absGap.toFixed(1)} kg`
                : `距目标需增 ${absGap.toFixed(1)} kg`}
            </span>
          )}
        </div>
      </div>

      {/* Inline Quick Weight Logger */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div
          className="flex-1 flex items-center rounded-full px-3.5 h-10"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="25"
            max="250"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            aria-label="输入今日体重（kg）"
            placeholder="输入今日体重"
            className="w-full bg-transparent text-[14px] font-semibold tabular-nums text-[var(--text)] outline-none"
          />
          <span className="text-[12px] font-medium text-[var(--text-tertiary)] shrink-0 ml-1">
            kg
          </span>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="press-scale h-10 px-4 rounded-full text-[13px] font-semibold shrink-0 transition-opacity disabled:opacity-50"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-fg)',
          }}
        >
          {isSubmitting ? '记录中...' : '记录体重'}
        </button>
      </form>

      {/* Weight Trend Area/Line Chart */}
      {!chartData ? (
        <div
          className="rounded-[18px] px-4 py-6 text-center"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1px dashed var(--border-strong)',
          }}
        >
          <p className="text-[12px] font-medium text-[var(--text-secondary)]">
            还没有体重变化记录
          </p>
          <p className="text-[11px] text-[var(--text-tertiary)] mt-1">
            上方输入今日体重，即可绘制你的体重变化曲线
          </p>
        </div>
      ) : (
        <div
          className="rounded-[18px] p-3"
          style={{ backgroundColor: 'var(--surface-subtle)' }}
        >
          {/* Active Point Pill */}
          {activePoint && (
            <div className="flex items-center justify-between mb-1 px-1 text-[11px] tabular-nums">
              <span className="font-medium text-[var(--text-secondary)]">
                {activePoint.date}
              </span>
              <span className="font-bold text-[var(--text)]">
                {activePoint.weightKg.toFixed(1)} kg
              </span>
            </div>
          )}

          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="体重变化趋势图"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--emerald)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--emerald)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Target weight dashed reference line + right gutter pill */}
            {chartData.targetY !== null && (
              <g>
                <line
                  x1={padLeft}
                  x2={svgWidth - padRight}
                  y1={chartData.targetY}
                  y2={chartData.targetY}
                  stroke="var(--text-tertiary)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                  opacity={0.7}
                />
                <rect
                  x={svgWidth - padRight + 4}
                  y={Math.min(padTop + plotHeight - 17, Math.max(2, chartData.targetY - 8.5))}
                  width={58}
                  height={17}
                  rx={8.5}
                  fill="var(--surface)"
                  stroke="var(--border)"
                  strokeWidth={1}
                />
                <text
                  x={svgWidth - padRight + 33}
                  y={Math.min(padTop + plotHeight - 5, Math.max(13.5, chartData.targetY + 3.2))}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  fontSize="8.5"
                  fontWeight="600"
                  className="tabular-nums"
                >
                  目标 {profile.targetWeightKg.toFixed(1)}
                </text>
              </g>
            )}

            {/* Area gradient + Smooth Line */}
            {chartData.points.length >= 2 && (
              <>
                <path d={chartData.areaPath} fill={`url(#${gradientId})`} />
                <path
                  d={chartData.linePath}
                  fill="none"
                  stroke="var(--emerald)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Interactive Nodes */}
            {chartData.points.map((pt, idx) => {
              const isSelected = idx === selectedIndex;
              const showDateLabel =
                chartData.points.length <= 5 ||
                idx === 0 ||
                idx === chartData.points.length - 1 ||
                idx === Math.floor(chartData.points.length / 2);

              return (
                <g
                  key={pt.date}
                  onClick={() => setSelectedIndex(idx)}
                  className="cursor-pointer"
                >
                  <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />
                  {isSelected && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={7}
                      fill="var(--emerald)"
                      opacity={0.22}
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 4.2 : 3}
                    fill={isSelected ? 'var(--emerald)' : 'var(--surface)'}
                    stroke="var(--emerald)"
                    strokeWidth={2}
                  />
                  {showDateLabel && (
                    <text
                      x={pt.x}
                      y={svgHeight - 5}
                      textAnchor="middle"
                      fill={isSelected ? 'var(--text)' : 'var(--text-tertiary)'}
                      fontSize="9.5"
                      fontWeight={isSelected ? '700' : '500'}
                      className="tabular-nums"
                    >
                      {formatShortDate(pt.date)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {chartData.points.length === 1 && (
            <p className="text-center text-[11px] text-[var(--text-tertiary)] mt-1">
              已记录首条体重，再记录 1 天即可生成变化曲线
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default WeightTrendCard;
