import React, { useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { CHINESE_FOODS } from '../../data/chineseFoods';
import { useApp } from '../../context/AppContext';
import { parseMealFromText } from '../../services/aiVision';
import { AI_PROVIDER_PRESETS } from '../../services/nutritionCalc';
import type { AIAnalysisResult } from '../../types';

interface TextMealCaptureProps {
  onParsed: (result: AIAnalysisResult) => void;
}

const EXAMPLE_PROMPTS = [
  '一碗兰州牛肉面加一个卤蛋',
  '香煎鸡胸肉、半碗米饭和蒜蓉西兰花',
  '一杯半糖珍珠奶茶',
  '两个鲜肉包子配一杯无糖豆浆',
  '少油番茄炒蛋半份、一碗糙米饭和一杯冰美式',
];

const TextMealCapture: React.FC<TextMealCaptureProps> = ({ onParsed }) => {
  const { aiConfig, customFoods, triggerHaptic } = useApp();
  const [text, setText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preset = AI_PROVIDER_PRESETS[aiConfig.provider];
  const usesLocalParser =
    aiConfig.provider === 'demo' || (preset.requiresApiKey && !aiConfig.apiKey.trim());

  const handleAnalyze = async (overrideText?: string) => {
    const query = (overrideText ?? text).trim();
    if (!query || isParsing) return;

    setError(null);
    setIsParsing(true);
    triggerHaptic(10);

    try {
      const mergedDb = [...customFoods, ...CHINESE_FOODS];
      const result = await parseMealFromText(query, aiConfig, mergedDb);
      onParsed(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : '解析失败，请稍后重试');
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <div className="px-4 pb-6 pt-1 space-y-4 animate-fade-in">
      {/* Mode indicator */}
      <div
        className="rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-[var(--text-secondary)]"
        style={{
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--border)',
        }}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0 text-[var(--emerald)]" />
        <span>
          {usesLocalParser
            ? '内置 140+ 中餐食库极速词法解析（离线免 Key 可用）'
            : `使用 ${preset.shortName} AI 智能拆分菜品与中式分量`}
        </span>
      </div>

      {/* Textarea */}
      <div className="relative">
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          rows={4}
          placeholder="像发微信一样说出这一餐吃了什么，例如：&#10;中午吃了半碗白米饭、一份少油宫保鸡丁和一杯冰美式"
          className="w-full rounded-[22px] p-4 pr-10 text-[15px] leading-relaxed outline-none resize-none"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            color: 'var(--text)',
            border: '1px solid var(--border-strong)',
          }}
        />
        {text && (
          <button
            type="button"
            onClick={() => setText('')}
            aria-label="清空输入"
            className="press-scale absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center"
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div
          className="rounded-2xl px-4 py-3 text-[13px]"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
            color: 'var(--danger)',
          }}
        >
          {error}
        </div>
      )}

      {/* Primary Submit CTA */}
      <button
        type="button"
        disabled={!text.trim() || isParsing}
        onClick={() => void handleAnalyze()}
        className="press-scale w-full min-h-[50px] rounded-2xl font-semibold text-[15px] flex items-center justify-center gap-2 transition-opacity disabled:opacity-45"
        style={{
          backgroundColor: 'var(--accent)',
          color: 'var(--accent-fg)',
        }}
      >
        {isParsing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>正在拆解营养成分…</span>
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" />
            <span>智能解析并核算热量</span>
          </>
        )}
      </button>

      {/* Chinese Quick Example Chips */}
      <div className="space-y-2.5 pt-1">
        <p className="text-[12px] font-medium text-[var(--text-secondary)] px-0.5">
          点一下试试常见中餐描述：
        </p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((example) => (
            <button
              key={example}
              type="button"
              disabled={isParsing}
              onClick={() => {
                setText(example);
                void handleAnalyze(example);
              }}
              className="press-scale text-left rounded-2xl px-3.5 py-2.5 text-[13px] leading-snug transition-colors"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
              }}
            >
              “{example}”
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default TextMealCapture;
