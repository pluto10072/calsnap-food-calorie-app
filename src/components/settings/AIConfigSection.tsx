import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { testAIConnection } from '../../services/aiVision';
import { AI_PROVIDER_PRESETS } from '../../services/nutritionCalc';
import type { AIConfig, AIProviderId } from '../../types';

const PROVIDER_ORDER: AIProviderId[] = [
  'zhipu',
  'gemini',
  'qwen',
  'demo',
  'openai_compatible',
  'ollama',
];

const AIConfigSection: React.FC = () => {
  const { aiConfig, updateAIConfig, showToast, triggerHaptic } = useApp();

  const [draft, setDraft] = useState<AIConfig>(aiConfig);
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(Boolean(aiConfig.proxyUrl));
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(aiConfig);
  }, [aiConfig]);

  const activePreset = AI_PROVIDER_PRESETS[draft.provider];
  const isDirty =
    draft.provider !== aiConfig.provider ||
    draft.apiKey !== aiConfig.apiKey ||
    draft.baseUrl !== aiConfig.baseUrl ||
    draft.model !== aiConfig.model ||
    (draft.proxyUrl ?? '') !== (aiConfig.proxyUrl ?? '');

  const handleSelectProvider = (providerId: AIProviderId) => {
    triggerHaptic(6);
    setTestResult(null);
    const nextPreset = AI_PROVIDER_PRESETS[providerId];
    if (providerId === aiConfig.provider) {
      setDraft(aiConfig);
    } else {
      setDraft({
        provider: providerId,
        apiKey: '',
        baseUrl: nextPreset.defaultBaseUrl,
        model: nextPreset.defaultModel,
        proxyUrl: draft.proxyUrl ?? '',
      });
    }
  };

  const handleTest = async () => {
    if (isTesting) return;
    setIsTesting(true);
    setTestResult(null);
    triggerHaptic(8);
    try {
      const res = await testAIConnection(draft);
      setTestResult(res);
      if (res.ok) {
        triggerHaptic([8, 25, 8]);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const cleaned: AIConfig = {
        provider: draft.provider,
        apiKey: draft.apiKey.trim(),
        baseUrl: (draft.baseUrl || activePreset.defaultBaseUrl).trim(),
        model: (draft.model || activePreset.defaultModel).trim(),
        proxyUrl: draft.proxyUrl?.trim() || '',
      };
      await updateAIConfig(cleaned);
      triggerHaptic([10, 25, 10]);
      showToast(`已保存 AI 模型配置：${activePreset.shortName}`, 'success');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          AI 拍照识别模型配置
        </h2>
        <span
          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
            color: 'var(--emerald)',
          }}
        >
          <Sparkles className="w-3 h-3" />
          <span>0 订阅费 · BYOK</span>
        </span>
      </div>

      <div className="card-surface rounded-[24px] p-4 space-y-4">
        {/* Zero Subscription Explainer */}
        <div
          className="rounded-2xl px-3.5 py-3 flex items-start gap-2.5"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          <KeyRound className="w-4 h-4 shrink-0 text-[var(--emerald)] mt-0.5" />
          <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            告别高额月费！直接填入个人免费模型 Key（推荐<strong className="text-[var(--text)]">智谱 GLM-4V-Flash</strong> 国内直连永久免费，或 <strong className="text-[var(--text)]">Google Gemini</strong> 免费额度），浏览器直连模型，无中间商收费。
          </p>
        </div>

        {/* Provider Selectable Cards */}
        <div className="grid grid-cols-2 gap-2">
          {PROVIDER_ORDER.map((pid) => {
            const preset = AI_PROVIDER_PRESETS[pid];
            const selected = draft.provider === pid;
            const isSavedCurrent = aiConfig.provider === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => handleSelectProvider(pid)}
                className="press-scale text-left rounded-2xl p-3 transition-all relative flex flex-col justify-start gap-1.5"
                style={{
                  backgroundColor: selected
                    ? 'color-mix(in srgb, var(--accent) 8%, var(--surface))'
                    : 'var(--surface-subtle)',
                  border: `1.5px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[13.5px] font-bold text-[var(--text)] leading-snug">
                    {preset.shortName}
                  </span>
                  {selected && (
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </div>

                <span
                  className="inline-block self-start text-[10px] font-semibold px-2 py-0.5 rounded-full leading-tight"
                  style={{
                    backgroundColor: preset.isFreeTier
                      ? 'color-mix(in srgb, var(--emerald) 14%, transparent)'
                      : 'var(--surface)',
                    color: preset.isFreeTier ? 'var(--emerald)' : 'var(--text-secondary)',
                  }}
                >
                  {preset.badge}
                </span>

                {isSavedCurrent && (
                  <span className="text-[10px] font-medium text-[var(--text-tertiary)]">
                    当前已启用
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Provider Setup Guide */}
        <div
          className="rounded-2xl p-3.5 space-y-2"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13.5px] font-bold text-[var(--text)]">{activePreset.name}</p>
            {activePreset.docsUrl && (
              <a
                href={activePreset.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--emerald)]"
              >
                <span>获取 Key</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {activePreset.setupHint}
          </p>
        </div>

        {/* Non-demo Provider Form Fields */}
        {draft.provider !== 'demo' && (
          <div className="space-y-3.5">
            {activePreset.requiresApiKey && (
              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  API Key
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.apiKey}
                    onChange={(e) => {
                      setDraft({ ...draft, apiKey: e.target.value });
                      setTestResult(null);
                    }}
                    placeholder={activePreset.placeholderKey || '输入你的 API Key'}
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full min-h-[46px] rounded-xl pl-3.5 pr-11 text-[14px] outline-none font-mono"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)]"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="flex items-center gap-1 text-[11px] text-[var(--text-tertiary)]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" />
                  <span>密钥仅保存在你的手机本地，绝不上传至任何第三方服务器</span>
                </p>
              </div>
            )}

            {/* Model Name + Suggested Model Chips */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                视觉模型名称
              </label>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => {
                  setDraft({ ...draft, model: e.target.value });
                  setTestResult(null);
                }}
                placeholder={activePreset.defaultModel}
                spellCheck={false}
                className="w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px] font-mono outline-none"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              />
              {activePreset.suggestedModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {activePreset.suggestedModels.map((modelName) => {
                    const active = draft.model === modelName;
                    return (
                      <button
                        key={modelName}
                        type="button"
                        onClick={() => {
                          triggerHaptic(4);
                          setDraft({ ...draft, model: modelName });
                          setTestResult(null);
                        }}
                        className="press-scale rounded-lg px-2.5 py-1 text-[11px] font-mono font-medium transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                          color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {modelName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Base URL */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  接口地址（Base URL）
                </label>
                {draft.baseUrl !== activePreset.defaultBaseUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, baseUrl: activePreset.defaultBaseUrl })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>恢复默认</span>
                  </button>
                )}
              </div>
              <input
                type="url"
                value={draft.baseUrl}
                onChange={(e) => {
                  setDraft({ ...draft, baseUrl: e.target.value });
                  setTestResult(null);
                }}
                placeholder={activePreset.defaultBaseUrl}
                spellCheck={false}
                className="w-full min-h-[44px] rounded-xl px-3.5 text-[13px] font-mono outline-none"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              />
            </div>

            {/* Collapsible Optional CORS Proxy URL */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-1 text-[12px] font-medium text-[var(--text-secondary)] py-1"
              >
                <span>高级选项：自定义跨域代理地址（可选）</span>
                {showAdvanced ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showAdvanced && (
                <div className="mt-1.5 space-y-1 animate-fade-in">
                  <input
                    type="text"
                    value={draft.proxyUrl ?? ''}
                    onChange={(e) => setDraft({ ...draft, proxyUrl: e.target.value })}
                    placeholder="例如：/api/proxy（仅第三方中转不支持 CORS 时填写）"
                    spellCheck={false}
                    className="w-full min-h-[42px] rounded-xl px-3.5 text-[13px] font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                  <p className="text-[11px] text-[var(--text-tertiary)]">
                    智谱、Gemini、通义千问均支持浏览器直连，留空即可。
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Test Connection Feedback */}
        {testResult && (
          <div
            className="rounded-2xl px-3.5 py-3 flex items-start gap-2 text-[12.5px] leading-relaxed animate-fade-in"
            style={{
              backgroundColor: testResult.ok
                ? 'color-mix(in srgb, var(--emerald) 12%, transparent)'
                : 'color-mix(in srgb, var(--danger) 12%, transparent)',
              color: testResult.ok ? 'var(--emerald)' : 'var(--danger)',
              border: `1px solid color-mix(in srgb, ${
                testResult.ok ? 'var(--emerald)' : 'var(--danger)'
              } 28%, transparent)`,
            }}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={isTesting}
            onClick={() => void handleTest()}
            className="press-scale min-h-[46px] rounded-2xl text-[13.5px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            {isTesting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>测试中…</span>
              </>
            ) : (
              <>
                <Wifi className="w-4 h-4" />
                <span>测试连接</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave()}
            className="press-scale min-h-[46px] rounded-2xl text-[13.5px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Check className="w-4 h-4" strokeWidth={2.5} />
                <span>{isDirty ? '保存配置' : '已保存'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};

export default AIConfigSection;
