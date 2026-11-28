import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { testAIConnection } from '../../services/aiVision';
import { ZHIPU_DEFAULT_BASE_URL, ZHIPU_DEFAULT_MODEL } from '../../services/nutritionCalc';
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

  const [apiKeyDraft, setApiKeyDraft] = useState(aiConfig.apiKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setApiKeyDraft(aiConfig.apiKey ?? '');
  }, [aiConfig.apiKey]);

  const savedReady = Boolean(aiConfig.apiKey.trim());
  const isDirty = apiKeyDraft.trim() !== aiConfig.apiKey.trim();

  const handleTest = async () => {
    if (isTesting) return;
    if (!apiKeyDraft.trim()) {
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
      const res = await testAIConnection(buildZhipuConfig(apiKeyDraft));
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
      const nextConfig = buildZhipuConfig(apiKeyDraft);
      await updateAIConfig(nextConfig);
      triggerHaptic([10, 25, 10]);
      showToast(
        nextConfig.apiKey
          ? '智谱 AI 识图 Key 已保存，现在可以拍照识别啦'
          : '已清空智谱 API Key',
        'success'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          智谱 AI 拍照识图
        </h2>
        <span
          className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1"
          style={{
            backgroundColor: savedReady
              ? 'color-mix(in srgb, var(--emerald) 14%, transparent)'
              : 'color-mix(in srgb, var(--carbs) 16%, transparent)',
            color: savedReady ? 'var(--emerald)' : 'var(--carbs)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: savedReady ? 'var(--emerald)' : 'var(--carbs)' }}
          />
          <span>{savedReady ? '已就绪' : '待填 Key'}</span>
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
