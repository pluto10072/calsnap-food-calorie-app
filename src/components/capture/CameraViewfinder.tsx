import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Camera as CapCamera,
  CameraDirection,
  CameraErrorCode,
  CameraResultType,
  CameraSource,
} from '@capacitor/camera';
import {
  Camera,
  ChevronRight,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getEffectiveApiKey } from '../../services/nutritionCalc';

interface CameraViewfinderProps {
  mode: 'camera' | 'album';
  hint: string;
  onHintChange: (val: string) => void;
  onSelectImage: (fileOrDataUrl: File | Blob | string, source: 'camera' | 'album', customHint?: string) => void;
  onOpenSettings: () => void;
  errorMessage?: string | null;
}

type StreamState = 'idle' | 'starting' | 'active' | 'unavailable';

const QUICK_HINTS = ['少油清淡', '米饭只吃一半', '外卖偏油', '没喝汤'];

function isNativeCameraCancelled(err: unknown): boolean {
  if (!err) return false;
  const code =
    typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  if (
    code === CameraErrorCode.TakePhotoCancelled ||
    code === CameraErrorCode.ChooseMediaCancelled ||
    code === CameraErrorCode.EditPhotoCancelled
  ) {
    return true;
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : String(err);
  return /cancel|canceled|cancelled|user cancelled|no image picked/i.test(message);
}

const CameraViewfinder: React.FC<CameraViewfinderProps> = ({
  mode,
  hint,
  onHintChange,
  onSelectImage,
  onOpenSettings,
  errorMessage,
}) => {
  const { aiConfig, showToast, triggerHaptic } = useApp();
  const isNative = Capacitor.isNativePlatform();
  const hasApiKey = Boolean(getEffectiveApiKey(aiConfig));

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const albumInputRef = useRef<HTMLInputElement | null>(null);

  const [streamState, setStreamState] = useState<StreamState>('idle');
  const [cameraReason, setCameraReason] = useState<string>('');
  const [isNativeBusy, setIsNativeBusy] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(async () => {
    stopCameraStream();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStreamState('unavailable');
      setCameraReason('当前浏览器环境不支持实时取景（HTTP 非加密或桌面端），可使用下方系统相机或相册');
      return;
    }

    setStreamState('starting');
    setCameraReason('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setStreamState('active');
    } catch (err) {
      stopCameraStream();
      setStreamState('unavailable');
      if (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        setCameraReason('未开启相机权限，您仍可点击下方「系统相机拍摄」或「从相册选图」');
      } else {
        setCameraReason('未检测到可用实时摄像头，推荐直接调用系统相机或从相册选图');
      }
    }
  }, [stopCameraStream]);

  useEffect(() => {
    setNativeError(null);
    if (isNative || !hasApiKey) {
      stopCameraStream();
      setStreamState('idle');
      return;
    }

    if (mode === 'camera') {
      void startCameraStream();
    } else {
      stopCameraStream();
      setStreamState('idle');
    }

    return () => {
      stopCameraStream();
    };
  }, [hasApiKey, isNative, mode, startCameraStream, stopCameraStream]);

  const guardApiKey = (): boolean => {
    if (hasApiKey) return true;
    triggerHaptic(8);
    showToast('请先填入免费智谱 API Key 后即可拍照识图', 'info');
    onOpenSettings();
    return false;
  };

  const handleNativeCapture = async (source: 'camera' | 'album') => {
    if (!guardApiKey()) return;
    if (isNativeBusy) return;
    stopCameraStream();
    triggerHaptic(10);
    setNativeError(null);
    setIsNativeBusy(true);

    try {
      const photo = await CapCamera.getPhoto({
        source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
        resultType: CameraResultType.DataUrl,
        quality: 90,
        correctOrientation: true,
        allowEditing: false,
        direction: CameraDirection.Rear,
      });

      const resolvedImage =
        photo.dataUrl ||
        (photo.base64String
          ? `data:image/${photo.format === 'png' ? 'png' : 'jpeg'};base64,${photo.base64String}`
          : photo.webPath);

      if (resolvedImage) {
        onSelectImage(resolvedImage, source);
      }
    } catch (err) {
      if (isNativeCameraCancelled(err)) {
        return;
      }
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (
        code === CameraErrorCode.CameraPermissionDenied ||
        code === CameraErrorCode.GalleryPermissionDenied
      ) {
        setNativeError(
          source === 'camera'
            ? '未获取相机权限，请在手机「设置 → 食刻」中允许访问相机'
            : '未获取相册权限，请在手机「设置 → 食刻」中允许访问照片'
        );
      } else {
        setNativeError(
          err instanceof Error ? err.message : '打开系统相机或相册失败，请稍后重试'
        );
      }
    } finally {
      setIsNativeBusy(false);
    }
  };

  const handleTriggerCamera = () => {
    if (!guardApiKey()) return;
    if (isNative) {
      void handleNativeCapture('camera');
    } else {
      nativeCameraInputRef.current?.click();
    }
  };

  const handleTriggerAlbum = () => {
    if (!guardApiKey()) return;
    if (isNative) {
      void handleNativeCapture('album');
    } else {
      albumInputRef.current?.click();
    }
  };

  const handleCaptureFrame = () => {
    if (!guardApiKey()) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      nativeCameraInputRef.current?.click();
      return;
    }

    triggerHaptic(12);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCameraStream();
    onSelectImage(dataUrl, 'camera');
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    source: 'camera' | 'album'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!guardApiKey()) return;
    stopCameraStream();
    triggerHaptic(10);
    onSelectImage(file, source);
  };

  const appendQuickHint = (chip: string) => {
    triggerHaptic(5);
    const trimmed = hint.trim();
    if (trimmed.includes(chip)) return;
    onHintChange(trimmed ? `${trimmed}，${chip}` : chip);
  };

  return (
    <div className="px-4 pb-6 pt-1 space-y-4 animate-fade-in">
      {/* Hidden native mobile file inputs (Web PWA) */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFileChange(e, 'camera')}
      />
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, 'album')}
      />

      {/* Built-in Zhipu Status / Setup Callout */}
      {hasApiKey ? (
        <div
          className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--emerald)' }}
            />
            <span className="text-[12.5px] font-semibold text-[var(--text)] truncate">
              智谱识图 · 已就绪
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="press-scale shrink-0 flex items-center gap-1 text-[12px] font-medium text-[var(--text-secondary)] px-2.5 py-1 rounded-full"
            style={{ backgroundColor: 'var(--surface)' }}
          >
            <Settings className="w-3 h-3" />
            <span>管理</span>
          </button>
        </div>
      ) : (
        <div
          className="rounded-2xl p-4 space-y-3"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--carbs) 11%, var(--surface))',
            border: '1px solid color-mix(in srgb, var(--carbs) 30%, var(--border))',
          }}
        >
          <div className="flex items-start gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--carbs) 20%, transparent)',
                color: 'var(--carbs)',
              }}
            >
              <KeyRound className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-[var(--text)] leading-snug">
                还差一步：填入免费智谱 API Key 即可拍照识图
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                已内置免费智谱 GLM-4.6V-Flash 模型，国内直连无需订阅；不填 Key 也可直接用上方「搜食物」和「一句话记」。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onOpenSettings();
            }}
            className="press-scale w-full min-h-[44px] rounded-xl text-[13.5px] font-bold flex items-center justify-center gap-1"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            <span>去填写免费 Key</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error banner if previous scan or native camera failed */}
      {(errorMessage || nativeError) && (
        <div
          className="rounded-2xl px-4 py-3 text-[13px] leading-relaxed"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
            color: 'var(--danger)',
            border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
          }}
        >
          {errorMessage || nativeError}
        </div>
      )}

      {mode === 'camera' ? (
        /* Live Camera Viewfinder Card (Web) / Native Camera Hero (iOS & Android) */
        <div
          className="relative w-full aspect-[4/3] rounded-[26px] overflow-hidden"
          style={{
            backgroundColor: '#111114',
            border: '1px solid var(--border-strong)',
          }}
        >
          {!isNative && hasApiKey && (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                streamState === 'active' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {/* Cal AI Minimalist Corner Brackets */}
          <div className="absolute inset-5 pointer-events-none">
            <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-xl" />
            <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-xl" />
            <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-xl" />
            <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-white/90 rounded-br-xl" />
          </div>

          {!isNative && hasApiKey && streamState === 'active' ? (
            <>
              <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 bg-black/50 backdrop-blur-md text-white/90 text-[12px] font-medium whitespace-nowrap">
                将整份餐盘置于框内，俯拍更准确
              </div>

              {/* Bottom floating shutter controls */}
              <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-8 px-6">
                <button
                  type="button"
                  onClick={handleTriggerAlbum}
                  aria-label="从相册选图"
                  className="press-scale w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center border border-white/20"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  aria-label="拍摄餐食"
                  className="press-scale w-[68px] h-[68px] rounded-full p-1 border-[3px] border-white bg-white/15 backdrop-blur-sm flex items-center justify-center"
                >
                  <span className="w-full h-full rounded-full bg-white block" />
                </button>

                <button
                  type="button"
                  onClick={handleTriggerCamera}
                  aria-label="调用系统相机"
                  className="press-scale w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center border border-white/20"
                  title="调用系统原相机"
                >
                  <Camera className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : (
            /* Native Capacitor Camera Hero / Key-Pending / Web Fallback */
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 py-5 bg-gradient-to-b from-zinc-900/95 to-zinc-950/95">
              <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mb-3">
                {isNativeBusy ? (
                  <Loader2 className="w-7 h-7 text-white animate-spin" />
                ) : (
                  <Camera className="w-7 h-7 text-white" />
                )}
              </div>
              <p className="text-[15px] font-semibold text-white">
                {!hasApiKey
                  ? '配置免费智谱 Key 后开启拍照识图'
                  : isNative
                    ? isNativeBusy
                      ? '正在调用系统相机…'
                      : '拍照识别本餐热量'
                    : streamState === 'starting'
                      ? '正在打开摄像头…'
                      : '使用系统相机或相册拍餐'}
              </p>
              <p className="text-[12px] text-white/65 mt-1.5 leading-relaxed max-w-[260px]">
                {!hasApiKey
                  ? '俯拍整份餐盘与主食，智谱 GLM-4.6V-Flash 自动拆解每道中餐菜品与热量'
                  : isNative
                    ? '调用手机原生高清相机俯拍餐盘，AI 自动拆解每道中餐菜品与份量'
                    : cameraReason || '俯拍整份餐盘与主食，AI 自动拆分每道中餐菜品并估算热量'}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
                <button
                  type="button"
                  disabled={isNativeBusy}
                  onClick={handleTriggerCamera}
                  className="press-scale flex items-center gap-1.5 px-4 min-h-[44px] rounded-full bg-white text-zinc-950 text-[13px] font-semibold disabled:opacity-60"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {!hasApiKey ? '先去填免费 Key' : isNative ? '打开相机拍餐' : '系统相机拍摄'}
                  </span>
                </button>
                {hasApiKey && (
                  <button
                    type="button"
                    disabled={isNativeBusy}
                    onClick={handleTriggerAlbum}
                    className="press-scale flex items-center gap-1.5 px-4 min-h-[44px] rounded-full bg-white/15 text-white text-[13px] font-medium border border-white/15 disabled:opacity-60"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>相册选图</span>
                  </button>
                )}
                {!isNative && hasApiKey && streamState === 'unavailable' && (
                  <button
                    type="button"
                    onClick={() => void startCameraStream()}
                    aria-label="重试打开实时取景"
                    className="press-scale w-11 h-11 rounded-full bg-white/10 text-white/80 flex items-center justify-center"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Album Picker Hero Card */
        <button
          type="button"
          disabled={isNativeBusy}
          onClick={handleTriggerAlbum}
          className="press-scale w-full aspect-[4/3] rounded-[26px] flex flex-col items-center justify-center text-center px-6 transition-colors disabled:opacity-65"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: '1.5px dashed var(--border-strong)',
          }}
        >
          <div
            className="w-16 h-16 rounded-[22px] flex items-center justify-center mb-3.5"
            style={{
              backgroundColor: 'var(--surface)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            {isNativeBusy ? (
              <Loader2 className="w-7 h-7 text-[var(--text)] animate-spin" />
            ) : (
              <Upload className="w-7 h-7 text-[var(--text)]" />
            )}
          </div>
          <p className="text-[16px] font-semibold text-[var(--text)]">
            {!hasApiKey
              ? '填好智谱 Key 后从相册识图'
              : isNativeBusy
                ? '正在打开手机相册…'
                : '点击从手机相册选择照片'}
          </p>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1.5 max-w-[260px] leading-relaxed">
            支持外卖盒饭、多人合菜、面食轻食与奶茶咖啡，自动压缩保护流量
          </p>
          <span
            className="mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            <ImageIcon className="w-4 h-4" />
            <span>{hasApiKey ? '打开相册' : '去填写免费 Key'}</span>
          </span>
        </button>
      )}

      {/* Optional pre-scan hint input */}
      <div className="space-y-2">
        <label className="block text-[12px] font-medium text-[var(--text-secondary)] px-0.5">
          补充说明（可选，帮助 AI 更准估算份量与用油）
        </label>
        <input
          type="text"
          value={hint}
          onChange={(e) => onHintChange(e.target.value)}
          placeholder="例如：少油、米饭只吃了一半、汤没喝"
          className="w-full min-h-[44px] rounded-2xl px-4 text-[14px] outline-none transition-colors"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
          }}
        />
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_HINTS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => appendQuickHint(chip)}
              className="press-scale shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border)',
              }}
            >
              + {chip}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CameraViewfinder;
