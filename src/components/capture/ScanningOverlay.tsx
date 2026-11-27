import React from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';

export type ScanStage = 'compressing' | 'analyzing' | 'calculating';

interface ScanningOverlayProps {
  imageDataUrl: string;
  stage: ScanStage;
  providerLabel: string;
  onCancel: () => void;
}

const STEPS: Array<{ key: ScanStage; label: string }> = [
  { key: 'compressing', label: '优化图片尺寸与清晰度…' },
  { key: 'analyzing', label: 'AI 正在拆解中餐菜品与份量…' },
  { key: 'calculating', label: '计算热量与三大营养素…' },
];

const STAGE_ORDER: Record<ScanStage, number> = {
  compressing: 0,
  analyzing: 1,
  calculating: 2,
};

const ScanningOverlay: React.FC<ScanningOverlayProps> = ({
  imageDataUrl,
  stage,
  providerLabel,
  onCancel,
}) => {
  const currentIdx = STAGE_ORDER[stage];

  return (
    <div className="flex flex-col items-center px-5 py-6 animate-fade-in">
      {/* Photo card with viewfinder corners and animated scan sweep */}
      <div
        className="relative w-full aspect-[4/3] rounded-[26px] overflow-hidden shadow-lg"
        style={{
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {imageDataUrl ? (
          <img
            src={imageDataUrl}
            alt="待识别餐食"
            className="w-full h-full object-cover brightness-90"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Sparkles className="w-10 h-10 text-[var(--emerald)] animate-pulse" />
          </div>
        )}

        {/* Subtle dark vignette */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(0,0,0,0.05) 35%, rgba(0,0,0,0.48) 100%)',
          }}
        />

        {/* Animated glowing scan sweep container */}
        <div className="absolute inset-x-4 top-4 bottom-4 pointer-events-none overflow-hidden">
          <div className="animate-scan-line w-full h-full">
            <div
              className="w-full h-[3px] rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, var(--emerald) 20%, #FFFFFF 50%, var(--emerald) 80%, transparent 100%)',
                boxShadow: '0 0 18px 4px rgba(16, 185, 129, 0.72)',
              }}
            />
            <div
              className="w-full h-14 -mt-[1px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16, 185, 129, 0.24) 0%, rgba(16, 185, 129, 0) 100%)',
              }}
            />
          </div>
        </div>

        {/* Minimalist Cal AI Corner Brackets */}
        <div className="absolute inset-4 pointer-events-none">
          <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-white/95 rounded-tl-xl" />
          <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-white/95 rounded-tr-xl" />
          <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-white/95 rounded-bl-xl" />
          <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-white/95 rounded-br-xl" />
        </div>

        {/* Active provider badge */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2">
          <div className="flex items-center gap-1.5 rounded-full px-3 py-1 bg-black/60 backdrop-blur-md text-white text-[12px] font-medium">
            <Sparkles className="w-3.5 h-3.5 text-[var(--emerald)]" />
            <span>{providerLabel}</span>
          </div>
        </div>
      </div>

      {/* Step progress list */}
      <div className="w-full mt-6 card-surface rounded-2xl p-4 space-y-3">
        {STEPS.map((step, idx) => {
          const isDone = idx < currentIdx;
          const isActive = idx === currentIdx;
          return (
            <div key={step.key} className="flex items-center gap-3">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors"
                style={{
                  backgroundColor: isDone
                    ? 'var(--emerald)'
                    : isActive
                      ? 'var(--accent)'
                      : 'var(--surface-subtle)',
                  color: isDone
                    ? '#FFFFFF'
                    : isActive
                      ? 'var(--accent-fg)'
                      : 'var(--text-tertiary)',
                }}
              >
                {isDone ? (
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                ) : isActive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <span className="text-[11px] font-semibold tabular-nums">{idx + 1}</span>
                )}
              </div>
              <span
                className={`text-[14px] transition-colors ${
                  isActive
                    ? 'font-semibold text-[var(--text)]'
                    : isDone
                      ? 'font-medium text-[var(--text-secondary)]'
                      : 'text-[var(--text-tertiary)]'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onCancel}
        className="press-scale mt-5 flex items-center justify-center gap-1.5 px-5 min-h-[44px] rounded-full text-[14px] font-medium"
        style={{
          backgroundColor: 'var(--surface-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <X className="w-4 h-4" />
        <span>取消识别</span>
      </button>
    </div>
  );
};

export default ScanningOverlay;
