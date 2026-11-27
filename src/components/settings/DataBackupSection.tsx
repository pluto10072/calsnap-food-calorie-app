import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getLocalDateStr } from '../../services/nutritionCalc';
import type { BackupPayload } from '../../types';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const DataBackupSection: React.FC = () => {
  const {
    meals,
    customFoods,
    weights,
    exportBackup,
    importBackup,
    exportCSV,
    resetAllData,
    showToast,
    triggerHaptic,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const handleExportJSON = async () => {
    if (isBusy) return;
    setIsBusy(true);
    triggerHaptic(8);
    try {
      const payload = await exportBackup();
      const dateStr = getLocalDateStr();
      triggerDownload(
        JSON.stringify(payload, null, 2),
        `calsnap-backup-${dateStr}.json`,
        'application/json;charset=utf-8'
      );
      showToast(`已导出完整备份（${payload.meals.length} 条餐食记录）`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出备份失败', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as BackupPayload).meals)) {
        throw new Error('备份文件格式不正确，请选择由「食刻」导出的 JSON 备份');
      }
      await importBackup(parsed as BackupPayload);
      triggerHaptic([10, 30, 10]);
      showToast(
        `已成功导入 ${(parsed as BackupPayload).meals.length} 条饮食记录与个人设置`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败，请检查文件格式', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportCSV = () => {
    if (meals.length === 0) {
      showToast('当前暂无饮食记录可导出', 'info');
      return;
    }
    triggerHaptic(8);
    const csv = exportCSV();
    const dateStr = getLocalDateStr();
    triggerDownload(csv, `calsnap-meals-${dateStr}.csv`, 'text/csv;charset=utf-8');
    showToast(`已导出 ${meals.length} 条饮食 CSV 表格`, 'success');
  };

  const handleConfirmReset = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await resetAllData();
      setConfirmingReset(false);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          数据备份与隐私
        </h2>
        <span className="text-[11px] font-medium text-[var(--text-tertiary)] tabular-nums">
          {meals.length} 餐 · {customFoods.length} 自建 · {weights.length} 体重
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => void handleImportFileChange(e)}
      />

      <div className="card-surface rounded-[24px] p-4 space-y-3.5">
        {/* Local-first Privacy Badge */}
        <div
          className="rounded-2xl px-3.5 py-3 flex items-start gap-2.5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--emerald) 10%, var(--surface-subtle))',
            border: '1px solid color-mix(in srgb, var(--emerald) 24%, var(--border))',
          }}
        >
          <Lock className="w-4 h-4 shrink-0 text-[var(--emerald)] mt-0.5" />
          <div>
            <p className="text-[13px] font-semibold text-[var(--text)]">
              100% 本地优先隐私保护
            </p>
            <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              所有饮食、照片缩略图、体重与喝水数据仅存在你的设备本地 IndexedDB，无账号云端追踪。导出 JSON 自动剔除 AI API Key，可安心归档。
            </p>
          </div>
        </div>

        {/* Export / Import Buttons */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleExportJSON()}
            className="press-scale w-full min-h-[48px] rounded-2xl px-4 flex items-center justify-between text-left"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center gap-2.5">
              <Download className="w-4 h-4 text-[var(--text-secondary)]" />
              <div>
                <p className="text-[14px] font-semibold leading-tight">导出 JSON 完整备份</p>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                  包含饮食、目标、自定义食库、体重与饮水
                </p>
              </div>
            </div>
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">.json</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              triggerHaptic(6);
              fileInputRef.current?.click();
            }}
            className="press-scale w-full min-h-[48px] rounded-2xl px-4 flex items-center justify-between text-left"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center gap-2.5">
              <Upload className="w-4 h-4 text-[var(--text-secondary)]" />
              <div>
                <p className="text-[14px] font-semibold leading-tight">导入 JSON 备份恢复</p>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                  换机恢复数据，同时保留你现有的 AI Key
                </p>
              </div>
            </div>
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">选择文件</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleExportCSV}
            className="press-scale w-full min-h-[48px] rounded-2xl px-4 flex items-center justify-between text-left"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-[var(--text-secondary)]" />
              <div>
                <p className="text-[14px] font-semibold leading-tight">导出饮食 CSV 表格</p>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                  支持 Excel / Numbers 中文直接打开分析
                </p>
              </div>
            </div>
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">.csv</span>
          </button>
        </div>

        {/* Two-Click Reset Local Data */}
        <div className="pt-1" style={{ borderTop: '1px solid var(--border)' }}>
          {!confirmingReset ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                triggerHaptic(10);
                setConfirmingReset(true);
              }}
              className="press-scale w-full min-h-[44px] rounded-2xl px-4 text-[13.5px] font-semibold flex items-center justify-center gap-1.5"
              style={{
                color: 'var(--danger)',
                backgroundColor: 'color-mix(in srgb, var(--danger) 9%, transparent)',
              }}
            >
              <Trash2 className="w-4 h-4" />
              <span>重置所有本地数据</span>
            </button>
          ) : (
            <div
              className="rounded-2xl p-3.5 space-y-3 animate-fade-in"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--danger) 10%, var(--surface))',
                border: '1px solid color-mix(in srgb, var(--danger) 30%, transparent)',
              }}
            >
              <div className="flex items-start gap-2 text-[12.5px] text-[var(--danger)]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  确定清空所有本地饮食记录、体重、饮水、自定义食物与 AI 配置吗？此操作无法撤销，建议先导出 JSON 备份。
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="press-scale min-h-[42px] rounded-xl text-[13px] font-semibold"
                  style={{
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleConfirmReset()}
                  className="press-scale min-h-[42px] rounded-xl text-[13px] font-bold text-white"
                  style={{ backgroundColor: 'var(--danger)' }}
                >
                  确认清空数据
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default DataBackupSection;
