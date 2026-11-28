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
import {
  HAS_BUILTIN_ZHIPU_KEY,
  ZHIPU_DEFAULT_BASE_URL,
  ZHIPU_DEFAULT_MODEL,
  getEffectiveApiKey,
  isUsingCustomApiKey,
} from '../../services/nutritionCalc';
import type { AIConfig } from '../../types';

const ZHIPU_KEY_URL = 'https://www.bigmodel.cn/usercenter/proj-mgmt/apikeys';

function buildZhipuConfig(apiKey: string): AIConfig {
  return {
    provider: 'zhipu',
    apiKey: apiKey.trim(),
    baseUrl: ZHIPU_DEFAULT_BASE_URL,
    model: ZHIPU_DEFAULT_MODEL,
    proxyUrl: '',
  };
}

const AIConfigSection: React.FC = () => {
  const { aiConfig, updateAIConfig, showToast, triggerHaptic } = useApp();

  const usingCustom = isUsingCustomApiKey(aiConfig);
  const hasReadyKey = Boolean(getEffectiveApiKey(aiConfig));

  // Never prefill or expose the build-time built-in key inside any input field
  const [apiKeyDraft, setApiKeyDraft] = useState(() =>
    HAS_BUILTIN_ZHIPU_KEY ? (usingCustom ? aiConfig.apiKey : '') : aiConfig.apiKey ?? ''
  );
  const [showKey, setShowKey] = useState(false);
  const [showAdvancedOverride, setShowAdvancedOverride] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setApiKeyDraft(
      HAS_BUILTIN_ZHIPU_KEY ? (isUsingCustomApiKey(aiConfig) ? aiConfig.apiKey : '') : aiConfig.apiKey ?? ''
    );
  }, [aiConfig]);

  const handleTest = async (overrideConfig?: AIConfig) => {
    if (isTesting) return;
    const targetConfig = overrideConfig ?? aiConfig;
    if (!getEffectiveApiKey(targetConfig)) {
      setTestResult({
        ok: false,
        message: '请先粘贴智谱 API Key 再进行连接测试',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    triggerHaptic(8);
    try {
      const res = await testAIConnection(targetConfig);
      setTestResult(res);
      if (res.ok) {
        triggerHaptic([8, 25, 8]);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveCustomKey = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const nextConfig = buildZhipuConfig(apiKeyDraft);
      await updateAIConfig(nextConfig);
      triggerHaptic([10, 25, 10]);
      if (HAS_BUILTIN_ZHIPU_KEY) {
        showToast(
          nextConfig.apiKey ? '已切换为自定义智谱 API Key' : '已恢复内置智谱识图配置',
          'success'
        );
      } else {
        showToast(
          nextConfig.apiKey
            ? '智谱 AI 识图 Key 已保存，现在可以拍照识别啦'
            : '已清空智谱 API Key',
          'success'
        );
      }
      setTestResult(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreBuiltin = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await updateAIConfig(buildZhipuConfig(''));
      setApiKeyDraft('');
      setTestResult(null);
      triggerHaptic(8);
      showToast('已恢复内置智谱识图配置', 'success');
    } finally {
      setIsSaving(false);
    }
  };

  // Out-of-the-box mode when build-time VITE_ZHIPU_API_KEY is bundled
  if (HAS_BUILTIN_ZHIPU_KEY) {
    const customDirty = apiKeyDraft.trim() !== (usingCustom ? aiConfig.apiKey.trim() : '');

    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            AI 拍照识图
          </h2>
          <span
            className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
              color: 'var(--emerald)',
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: 'var(--emerald)' }}
            />
            <span>{usingCustom ? '自定义 Key · 已就绪' : '已内置 · 开箱即用'}</span>
          </span>
        </div>

        <div className="card-surface rounded-[24px] p-4 space-y-3.5">
          {/* Sleek Out-of-the-Box Status Hero */}
          <div
            className="rounded-2xl p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>已内置 · 开箱即用</span>
            </span>

            <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              已内置智谱视觉大模型（GLM-4.6V-Flash 三模型智能容灾），无需注册或配置，打开即可拍照识图。
            </p>
          </div>

          {/* Service Health Check Result */}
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

          {/* Primary Service Test Button */}
          <button
            type="button"
            disabled={isTesting}
            onClick={() => void handleTest(aiConfig)}
            className="press-scale w-full min-h-[46px] rounded-2xl text-[14px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            {isTesting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>检测识图服务中…</span>
              </>
            ) : (
              <>
                <Wifi className="w-4 h-4" />
                <span>检测识图服务</span>
              </>
            )}
          </button>

          {/* Collapsed-by-default Advanced Custom Override Disclosure */}
          <div className="pt-0.5" style={{ borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setShowAdvancedOverride((v) => !v);
              }}
              className="w-full min-h-[40px] flex items-center justify-between text-[12.5px] font-medium text-[var(--text-secondary)] pt-1"
            >
              <span>高级：更换自定义 API Key</span>
              {showAdvancedOverride ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showAdvancedOverride && (
              <div className="pt-2.5 space-y-3 animate-fade-in">
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyDraft}
                    onChange={(e) => {
                      setApiKeyDraft(e.target.value);
                      setTestResult(null);
                    }}
                    placeholder="粘贴个人智谱 API Key（留空则使用内置配置）"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full min-h-[44px] rounded-xl pl-3.5 pr-11 text-[13.5px] outline-none font-mono"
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
                  <span>仅保存在本机，不会覆盖或泄露内置配置</span>
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving || !customDirty}
                    onClick={() => void handleSaveCustomKey()}
                    className="press-scale flex-1 min-h-[42px] rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1 disabled:opacity-45"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>保存自定义 Key</span>
                  </button>

                  {usingCustom && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleRestoreBuiltin()}
                      className="press-scale min-h-[42px] px-3.5 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--emerald) 12%, transparent)',
                        color: 'var(--emerald)',
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>恢复内置配置</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Clean fallback when running source build without VITE_ZHIPU_API_KEY
  const isDirty = apiKeyDraft.trim() !== aiConfig.apiKey.trim();

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          智谱 AI 拍照识图
        </h2>
        <span
          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1"
          style={{
            backgroundColor: hasReadyKey
              ? 'color-mix(in srgb, var(--emerald) 14%, transparent)'
              : 'color-mix(in srgb, var(--carbs) 16%, transparent)',
            color: hasReadyKey ? 'var(--emerald)' : 'var(--carbs)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: hasReadyKey ? 'var(--emerald)' : 'var(--carbs)' }}
          />
          <span>{hasReadyKey ? '已就绪' : '待填 Key'}</span>
        </span>
      </div>

      <div className="card-surface rounded-[24px] p-4 space-y-4">
        {/* Built-in Zhipu GLM-4.6V-Flash Header + Quick Link */}
        <div
          className="rounded-2xl p-3.5 space-y-2.5"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>已内置智谱 GLM-4.6V-Flash · 国内直连免费</span>
            </span>
          </div>

          <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            登录智谱开放平台 → 控制台「API Keys」点「添加新的 API Key」→ 复制粘贴到下方保存即可（平台通用 Key，无需单独选模型，免费视觉模型自动调用）。
          </p>

          <a
            href={ZHIPU_KEY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="press-scale inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold"
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--emerald)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>免费获取智谱 Key</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Single Masked API Key Input */}
        <div className="space-y-1.5">
          <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
            智谱 API Key
          </label>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKeyDraft}
              onChange={(e) => {
                setApiKeyDraft(e.target.value);
                setTestResult(null);
              }}
              placeholder="粘贴智谱 API Key（形如 xxxxx.yyyyy）"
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
            onClick={() => void handleTest(buildZhipuConfig(apiKeyDraft))}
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
            onClick={() => void handleSaveCustomKey()}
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
