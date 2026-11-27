import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  Image as ImageIcon,
  MessageSquareText,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { analyzeMealPhoto } from '../../services/aiVision';
import { compressImageForAI, createMealThumbnail } from '../../services/imageUtils';
import {
  AI_PROVIDER_PRESETS,
  calculateHealthScore,
  getLocalDateStr,
  MEAL_TYPE_LABELS,
  recalculateMealTotals,
  suggestMealTypeByTime,
} from '../../services/nutritionCalc';
import type { AIAnalysisResult, CaptureMode, DishItem, MealRecord } from '../../types';
import CameraViewfinder from './CameraViewfinder';
import { generateDemoMealPhoto } from './demoMealImage';
import FoodSearchCapture from './FoodSearchCapture';
import MealReviewEditor from './MealReviewEditor';
import ScanningOverlay, { type ScanStage } from './ScanningOverlay';
import TextMealCapture from './TextMealCapture';

type SheetStep = 'input' | 'scanning' | 'review';

const MODE_TABS: Array<{
  id: CaptureMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'camera', label: '拍照识图', Icon: Camera },
  { id: 'album', label: '相册选图', Icon: ImageIcon },
  { id: 'search', label: '搜食物', Icon: Search },
  { id: 'text', label: '一句话记', Icon: MessageSquareText },
];

const CaptureSheet: React.FC = () => {
  const {
    isCaptureOpen,
    captureInitialMode,
    captureTargetDate,
    closeCapture,
    setActiveTab,
    aiConfig,
    addMeal,
    showToast,
    triggerHaptic,
  } = useApp();

  const [activeMode, setActiveMode] = useState<CaptureMode>(captureInitialMode);
  const [step, setStep] = useState<SheetStep>('input');
  const [hint, setHint] = useState('');
  const [scanStage, setScanStage] = useState<ScanStage>('compressing');
  const [scanPreviewUrl, setScanPreviewUrl] = useState('');
  const [mealThumbUrl, setMealThumbUrl] = useState<string | undefined>(undefined);
  const [scanProviderLabel, setScanProviderLabel] = useState('');
  const [analysisResult, setAnalysisResult] = useState<AIAnalysisResult | null>(null);
  const [resultSource, setResultSource] = useState<MealRecord['source']>('camera');
  const [scanError, setScanError] = useState<string | null>(null);

  const scanTokenRef = useRef(0);

  // Reset state cleanly whenever the sheet opens
  useEffect(() => {
    if (isCaptureOpen) {
      setActiveMode(captureInitialMode);
      setStep('input');
      setHint('');
      setScanPreviewUrl('');
      setMealThumbUrl(undefined);
      setAnalysisResult(null);
      setScanError(null);
      scanTokenRef.current += 1;
    } else {
      scanTokenRef.current += 1;
    }
  }, [captureInitialMode, isCaptureOpen]);

  // Lock background page scroll while sheet is open
  useEffect(() => {
    if (!isCaptureOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isCaptureOpen]);

  if (!isCaptureOpen) return null;

  const handleClose = () => {
    scanTokenRef.current += 1;
    closeCapture();
  };

  const handleGoSettings = () => {
    handleClose();
    setActiveTab('settings');
  };

  const runPhotoAnalysisPipeline = async (
    fileOrDataUrl: File | Blob | string,
    source: 'camera' | 'album',
    options?: { forceDemo?: boolean; overrideHint?: string }
  ) => {
    const token = ++scanTokenRef.current;
    const effectiveConfig = options?.forceDemo
      ? { ...aiConfig, provider: 'demo' as const }
      : aiConfig;
    const preset = AI_PROVIDER_PRESETS[effectiveConfig.provider];

    setScanError(null);
    setResultSource(source);
    setScanProviderLabel(
      effectiveConfig.provider === 'demo'
        ? '离线演示识图'
        : `${preset.shortName} · ${effectiveConfig.model || preset.defaultModel}`
    );

    let tempObjectUrl: string | null = null;
    if (typeof fileOrDataUrl === 'string') {
      setScanPreviewUrl(fileOrDataUrl);
    } else {
      tempObjectUrl = URL.createObjectURL(fileOrDataUrl);
      setScanPreviewUrl(tempObjectUrl);
    }

    setScanStage('compressing');
    setStep('scanning');

    try {
      const [compressed, thumb] = await Promise.all([
        compressImageForAI(fileOrDataUrl, 1024, 0.82),
        createMealThumbnail(fileOrDataUrl, 280, 0.72),
      ]);

      if (tempObjectUrl) {
        URL.revokeObjectURL(tempObjectUrl);
        tempObjectUrl = null;
      }

      if (token !== scanTokenRef.current) return;

      setScanPreviewUrl(compressed.dataUrl);
      setMealThumbUrl(thumb);
      setScanStage('analyzing');

      const mergedHint = [options?.overrideHint, hint.trim()].filter(Boolean).join('，');
      const result = await analyzeMealPhoto(
        compressed.dataUrl,
        effectiveConfig,
        mergedHint || undefined
      );

      if (token !== scanTokenRef.current) return;

      setScanStage('calculating');
      await new Promise((resolve) => setTimeout(resolve, 260));
      if (token !== scanTokenRef.current) return;

      setAnalysisResult(result);
      setStep('review');
    } catch (err) {
      if (tempObjectUrl) {
        URL.revokeObjectURL(tempObjectUrl);
        tempObjectUrl = null;
      }
      if (token !== scanTokenRef.current) return;
      setScanError(err instanceof Error ? err.message : '识别失败，请重试或切换其他模型');
      setStep('input');
    }
  };

  const handleRunDemoScan = () => {
    const sample = generateDemoMealPhoto();
    void runPhotoAnalysisPipeline(sample.dataUrl, 'camera', {
      forceDemo: true,
      overrideHint: sample.hint,
    });
  };

  const handleQuickSaveFromSearch = async (items: DishItem[]) => {
    const totals = recalculateMealTotals(items);
    const mealType = suggestMealTypeByTime();
    const healthScore = calculateHealthScore(
      {
        calories: totals.totalCalories,
        protein: totals.totalProtein,
        carbs: totals.totalCarbs,
        fat: totals.totalFat,
        fiber: totals.totalFiber,
      },
      items
    );
    const title =
      items.length === 1
        ? items[0].name
        : `${items[0].name} + ${items[1].name}${items.length > 2 ? ` 等${items.length}项` : ''}`;

    const record: MealRecord = {
      id: `meal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      date: captureTargetDate || getLocalDateStr(),
      timestamp: Date.now(),
      mealType,
      title,
      items,
      totalCalories: totals.totalCalories,
      totalProtein: totals.totalProtein,
      totalCarbs: totals.totalCarbs,
      totalFat: totals.totalFat,
      totalFiber: totals.totalFiber,
      healthScore,
      source: 'search',
    };

    await addMeal(record);
    showToast(`已记入${MEAL_TYPE_LABELS[mealType]} · ${totals.totalCalories} kcal`, 'success');
    handleClose();
  };

  const isToday = captureTargetDate === getLocalDateStr();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center animate-fade-in"
      style={{ backgroundColor: 'var(--backdrop)' }}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="记录饮食"
    >
      <div
        className="w-full max-w-[430px] h-[92dvh] max-h-[860px] rounded-t-[30px] flex flex-col overflow-hidden animate-sheet-up"
        style={{
          backgroundColor: 'var(--bg)',
          boxShadow: 'var(--shadow-float)',
          borderTop: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle pill */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        {/* Sheet Header */}
        <div className="px-4 py-2 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'review' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(5);
                  setStep('input');
                }}
                aria-label="返回重新记录"
                className="press-scale w-9 h-9 rounded-full flex items-center justify-center text-[var(--text)]"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-[18px] font-bold tracking-tight text-[var(--text)] leading-tight">
                {step === 'scanning'
                  ? 'AI 识别分析中'
                  : step === 'review'
                    ? '核对与微调营养'
                    : '记录饮食'}
              </h2>
              {!isToday && (
                <p className="text-[11px] font-medium text-[var(--emerald)] mt-0.5 tabular-nums">
                  补录日期：{captureTargetDate}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭记录饮食"
            className="press-scale w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4-Mode Pill Switcher (shown during input step) */}
        {step === 'input' && (
          <div className="px-4 pb-3 pt-1 shrink-0">
            <div
              className="grid grid-cols-4 gap-1 p-1 rounded-2xl"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              {MODE_TABS.map(({ id, label, Icon }) => {
                const active = activeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(5);
                      setScanError(null);
                      setActiveMode(id);
                    }}
                    className="press-scale min-h-[40px] rounded-xl flex items-center justify-center gap-1 px-1 text-[12px] font-semibold transition-all"
                    style={{
                      backgroundColor: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--text)' : 'var(--text-secondary)',
                      boxShadow: active ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic Body Content */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          {step === 'scanning' ? (
            <div className="flex-1 overflow-y-auto no-scrollbar">
              <ScanningOverlay
                imageDataUrl={scanPreviewUrl}
                stage={scanStage}
                providerLabel={scanProviderLabel}
                onCancel={() => {
                  scanTokenRef.current += 1;
                  setStep('input');
                }}
              />
            </div>
          ) : step === 'review' && analysisResult ? (
            <MealReviewEditor
              key={`${analysisResult.title}_${analysisResult.items.length}_${resultSource}`}
              initialAnalysis={analysisResult}
              imagePreview={scanPreviewUrl || undefined}
              imageThumb={mealThumbUrl}
              source={resultSource}
              onGoSettings={handleGoSettings}
              onSaved={handleClose}
            />
          ) : activeMode === 'camera' || activeMode === 'album' ? (
            <div className="flex-1 overflow-y-auto no-scrollbar pb-safe">
              <CameraViewfinder
                mode={activeMode}
                hint={hint}
                onHintChange={setHint}
                onSelectImage={(fileOrUrl, src) => {
                  void runPhotoAnalysisPipeline(fileOrUrl, src);
                }}
                onRunDemo={handleRunDemoScan}
                onOpenSettings={handleGoSettings}
                errorMessage={scanError}
              />
            </div>
          ) : activeMode === 'search' ? (
            <FoodSearchCapture
              onReviewBasket={(result) => {
                setScanPreviewUrl('');
                setMealThumbUrl(undefined);
                setResultSource('search');
                setAnalysisResult(result);
                setStep('review');
              }}
              onQuickSaveBasket={handleQuickSaveFromSearch}
            />
          ) : (
            <div className="flex-1 overflow-y-auto no-scrollbar pb-safe">
              <TextMealCapture
                onParsed={(result) => {
                  setScanPreviewUrl('');
                  setMealThumbUrl(undefined);
                  setResultSource('text');
                  setAnalysisResult(result);
                  setStep('review');
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CaptureSheet;
