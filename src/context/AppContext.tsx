import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type {
  AIConfig,
  AppSettings,
  AppTab,
  BackupPayload,
  CaptureMode,
  FoodDBItem,
  MealRecord,
  ToastMessage,
  ToastVariant,
  UserProfile,
  WaterEntry,
  WeightEntry,
} from '../types';
import {
  clearAllStorage,
  deleteCustomFoodById,
  deleteMealById,
  exportBackupJSON,
  exportMealsCSV,
  importBackupJSON,
  loadInitialData,
  saveAIConfig,
  saveCustomFood,
  saveFavoriteFoodIds,
  saveMeal,
  saveProfile,
  saveSettings,
  saveWaterEntry,
  saveWeightEntry,
} from '../services/storage';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  getLocalDateStr,
} from '../services/nutritionCalc';
import {
  checkLatestRelease,
  getDismissedUpdateVersion,
  markUpdateCheckedNow,
  setDismissedUpdateVersion,
  shouldAutoCheckUpdate,
  type ReleaseUpdateInfo,
} from '../services/appUpdater';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export interface AppContextValue {
  isLoading: boolean;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;

  profile: UserProfile;
  aiConfig: AIConfig;
  settings: AppSettings;
  resolvedTheme: 'light' | 'dark';

  meals: MealRecord[];
  customFoods: FoodDBItem[];
  favoriteFoodIds: string[];
  weights: WeightEntry[];
  waters: WaterEntry[];

  // Capture modal & meal editing
  isCaptureOpen: boolean;
  captureInitialMode: CaptureMode;
  captureTargetDate: string;
  openCapture: (mode?: CaptureMode, date?: string) => void;
  closeCapture: () => void;
  editingMeal: MealRecord | null;
  setEditingMeal: (meal: MealRecord | null) => void;

  // Toasts
  toasts: ToastMessage[];
  showToast: (text: string, variant?: ToastVariant) => void;
  dismissToast: (id: string) => void;

  // PWA / Native runtime
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  canInstallPWA: boolean;
  isStandalonePWA: boolean;
  isNativeApp: boolean;
  isIOS: boolean;
  triggerInstallPrompt: () => Promise<boolean>;

  // In-app updates
  updateInfo: ReleaseUpdateInfo | null;
  isCheckingUpdate: boolean;
  isUpdateModalOpen: boolean;
  openUpdateModal: () => void;
  closeUpdateModal: () => void;
  checkForUpdates: (options?: { manual?: boolean }) => Promise<ReleaseUpdateInfo | null>;
  dismissUpdateVersion: (version: string) => void;

  // Mutations & helpers
  addMeal: (meal: MealRecord) => Promise<void>;
  updateMeal: (meal: MealRecord) => Promise<void>;
  deleteMeal: (id: string) => Promise<void>;
  updateProfile: (profile: UserProfile) => Promise<void>;
  updateAIConfig: (config: AIConfig) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  addCustomFood: (food: FoodDBItem) => Promise<void>;
  deleteCustomFood: (id: string) => Promise<void>;
  toggleFavoriteFood: (foodId: string) => Promise<void>;
  logWeight: (weightKg: number, date?: string) => Promise<void>;
  setWater: (amountMl: number, date?: string) => Promise<void>;
  addWater: (deltaMl: number, date?: string) => Promise<void>;
  getWaterForDate: (date: string) => number;
  getMealsForDate: (date: string) => MealRecord[];
  exportBackup: () => Promise<BackupPayload>;
  importBackup: (payload: BackupPayload) => Promise<void>;
  exportCSV: () => string;
  resetAllData: () => Promise<void>;
  triggerHaptic: (pattern?: number | number[]) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  );
}

function resolveThemeMode(mode: AppSettings['theme']): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function sortMealsDesc(list: MealRecord[]): MealRecord[] {
  return [...list].sort((a, b) => b.timestamp - a.timestamp);
}

function sortWeightsAsc(list: WeightEntry[]): WeightEntry[] {
  return [...list].sort((a, b) => a.date.localeCompare(b.date));
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateStr());

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [aiConfig, setAIConfig] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveThemeMode(DEFAULT_SETTINGS.theme)
  );

  const [meals, setMeals] = useState<MealRecord[]>([]);
  const [customFoods, setCustomFoods] = useState<FoodDBItem[]>([]);
  const [favoriteFoodIds, setFavoriteFoodIds] = useState<string[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [waters, setWaters] = useState<WaterEntry[]>([]);

  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [captureInitialMode, setCaptureInitialMode] = useState<CaptureMode>('camera');
  const [captureTargetDate, setCaptureTargetDate] = useState<string>(() => getLocalDateStr());
  const [editingMeal, setEditingMeal] = useState<MealRecord | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePWA, setIsStandalonePWA] = useState<boolean>(() => detectStandalone());
  const isNativeApp = useMemo(() => Capacitor.isNativePlatform(), []);
  const isIOS = useMemo(() => detectIOS(), []);

  const [updateInfo, setUpdateInfo] = useState<ReleaseUpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const updateCheckInFlightRef = useRef(false);
  const startupUpdateCheckedRef = useRef(false);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, variant: ToastVariant = 'default') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, 2800);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const triggerHaptic = useCallback(
    (pattern: number | number[] = 10) => {
      if (!settings.hapticsEnabled) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(pattern);
        } catch {
          // Ignore unsupported vibrate errors
        }
      }
    },
    [settings.hapticsEnabled]
  );

  // Hydrate initial persisted data from IndexedDB / storage
  const hydrate = useCallback(async () => {
    try {
      const data = await loadInitialData();
      setProfile(data.profile);
      setAIConfig(data.aiConfig);
      setSettings(data.settings);
      setMeals(sortMealsDesc(data.meals));
      setCustomFoods(data.customFoods);
      setFavoriteFoodIds(data.favoriteFoodIds);
      setWeights(sortWeightsAsc(data.weights));
      setWaters(data.waters);
    } catch (err) {
      console.error('[CalSnap] Failed to load persisted data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrate();
    return () => {
      toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, [hydrate]);

  // Apply theme to documentElement + persist theme mode for anti-FOUC inline script
  useEffect(() => {
    const apply = () => {
      const next = resolveThemeMode(settings.theme);
      setResolvedTheme(next);
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem('calsnap_theme_mode', settings.theme);
      } catch {
        // Ignore storage quota / private mode
      }
      const lightMeta = document.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"][media*="light"]'
      );
      const darkMeta = document.querySelector<HTMLMetaElement>(
        'meta[name="theme-color"][media*="dark"]'
      );
      if (settings.theme === 'system') {
        if (lightMeta) lightMeta.content = '#F7F7F5';
        if (darkMeta) darkMeta.content = '#0B0B0D';
      } else {
        const activeColor = next === 'dark' ? '#0B0B0D' : '#F7F7F5';
        if (lightMeta) lightMeta.content = activeColor;
        if (darkMeta) darkMeta.content = activeColor;
      }

      if (Capacitor.isNativePlatform()) {
        void (async () => {
          try {
            await StatusBar.setStyle({
              style: next === 'dark' ? Style.Dark : Style.Light,
            });
          } catch {
            // Ignore unsupported status-bar style errors
          }
          if (Capacitor.getPlatform() === 'android') {
            try {
              await StatusBar.setBackgroundColor({
                color: next === 'dark' ? '#0B0B0D' : '#F6F6F4',
              });
            } catch {
              // Ignore Android 15+ edge-to-edge / unsupported errors
            }
          }
        })();
      }
    };

    apply();

    if (settings.theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => apply();
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [settings.theme]);

  // Listen for PWA install prompt & appinstalled events
  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsStandalonePWA(true);
      showToast('已安装「食刻」到主屏幕', 'success');
    };

    const displayMedia = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayChange = () => setIsStandalonePWA(detectStandalone());

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    displayMedia?.addEventListener('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      displayMedia?.removeEventListener('change', handleDisplayChange);
    };
  }, [showToast]);

  const triggerInstallPrompt = useCallback(async (): Promise<boolean> => {
    if (!deferredInstallPrompt) return false;
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredInstallPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredInstallPrompt]);

  const openCapture = useCallback(
    (mode: CaptureMode = 'camera', date?: string) => {
      triggerHaptic(8);
      setCaptureInitialMode(mode);
      setCaptureTargetDate(date || selectedDate);
      setIsCaptureOpen(true);
    },
    [selectedDate, triggerHaptic]
  );

  const closeCapture = useCallback(() => {
    setIsCaptureOpen(false);
  }, []);

  const openUpdateModal = useCallback(() => {
    setIsUpdateModalOpen(true);
  }, []);

  const closeUpdateModal = useCallback(() => {
    setIsUpdateModalOpen(false);
  }, []);

  const dismissUpdateVersion = useCallback((version: string) => {
    setDismissedUpdateVersion(version);
    setIsUpdateModalOpen(false);
  }, []);

  const checkForUpdates = useCallback(
    async (options?: { manual?: boolean }): Promise<ReleaseUpdateInfo | null> => {
      const manual = Boolean(options?.manual);
      if (updateCheckInFlightRef.current) {
        return null;
      }
      updateCheckInFlightRef.current = true;
      setIsCheckingUpdate(true);
      try {
        const info = await checkLatestRelease(manual);
        setUpdateInfo(info);
        markUpdateCheckedNow();

        if (manual) {
          if (info.hasUpdate) {
            setIsUpdateModalOpen(true);
          } else {
            showToast('当前已是最新版本', 'success');
          }
        } else if (
          info.hasUpdate &&
          getDismissedUpdateVersion() !== info.latestVersion
        ) {
          setIsUpdateModalOpen(true);
        }

        return info;
      } catch (err) {
        if (manual) {
          const message =
            err instanceof Error && err.message
              ? err.message
              : '检查更新失败，请检查网络';
          showToast(message, 'error');
        }
        return null;
      } finally {
        updateCheckInFlightRef.current = false;
        setIsCheckingUpdate(false);
      }
    },
    [showToast]
  );

  // Silent startup release check (2.5s after mount, throttled by shouldAutoCheckUpdate)
  useEffect(() => {
    if (startupUpdateCheckedRef.current || !shouldAutoCheckUpdate()) return;
    const timer = window.setTimeout(() => {
      startupUpdateCheckedRef.current = true;
      void checkForUpdates({ manual: false });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [checkForUpdates]);

  const addMeal = useCallback(
    async (meal: MealRecord) => {
      setMeals((prev) => sortMealsDesc([meal, ...prev.filter((m) => m.id !== meal.id)]));
      await saveMeal(meal);
      triggerHaptic([10, 30, 10]);
    },
    [triggerHaptic]
  );

  const updateMeal = useCallback(
    async (meal: MealRecord) => {
      setMeals((prev) =>
        sortMealsDesc(prev.map((m) => (m.id === meal.id ? meal : m)))
      );
      await saveMeal(meal);
      setEditingMeal((curr) => (curr?.id === meal.id ? meal : curr));
      triggerHaptic(8);
    },
    [triggerHaptic]
  );

  const deleteMeal = useCallback(
    async (id: string) => {
      setMeals((prev) => prev.filter((m) => m.id !== id));
      await deleteMealById(id);
      setEditingMeal((curr) => (curr?.id === id ? null : curr));
      triggerHaptic(12);
    },
    [triggerHaptic]
  );

  const updateProfile = useCallback(async (nextProfile: UserProfile) => {
    setProfile(nextProfile);
    await saveProfile(nextProfile);
  }, []);

  const updateAIConfig = useCallback(async (nextConfig: AIConfig) => {
    setAIConfig(nextConfig);
    await saveAIConfig(nextConfig);
  }, []);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next: AppSettings = { ...settings, ...partial };
      setSettings(next);
      await saveSettings(next);
    },
    [settings]
  );

  const addCustomFood = useCallback(
    async (food: FoodDBItem) => {
      const item: FoodDBItem = { ...food, isCustom: true };
      setCustomFoods((prev) => [item, ...prev.filter((f) => f.id !== item.id)]);
      await saveCustomFood(item);
      triggerHaptic(10);
    },
    [triggerHaptic]
  );

  const deleteCustomFood = useCallback(
    async (id: string) => {
      setCustomFoods((prev) => prev.filter((f) => f.id !== id));
      await deleteCustomFoodById(id);
      triggerHaptic(10);
    },
    [triggerHaptic]
  );

  const toggleFavoriteFood = useCallback(
    async (foodId: string) => {
      const exists = favoriteFoodIds.includes(foodId);
      const next = exists
        ? favoriteFoodIds.filter((id) => id !== foodId)
        : [foodId, ...favoriteFoodIds];
      setFavoriteFoodIds(next);
      await saveFavoriteFoodIds(next);
      triggerHaptic(6);
    },
    [favoriteFoodIds, triggerHaptic]
  );

  const logWeight = useCallback(
    async (weightKg: number, date?: string) => {
      const targetDate = date || selectedDate;
      const entry: WeightEntry = {
        date: targetDate,
        weightKg: Math.round(weightKg * 10) / 10,
        timestamp: Date.now(),
      };
      setWeights((prev) =>
        sortWeightsAsc([...prev.filter((w) => w.date !== targetDate), entry])
      );
      await saveWeightEntry(entry);

      if (targetDate >= getLocalDateStr()) {
        const nextProfile = { ...profile, weightKg: entry.weightKg };
        setProfile(nextProfile);
        await saveProfile(nextProfile);
      }
      triggerHaptic(10);
    },
    [profile, selectedDate, triggerHaptic]
  );

  const setWater = useCallback(
    async (amountMl: number, date?: string) => {
      const targetDate = date || selectedDate;
      const safeMl = Math.max(0, Math.round(amountMl));
      const entry: WaterEntry = { date: targetDate, amountMl: safeMl };
      setWaters((prev) => [...prev.filter((w) => w.date !== targetDate), entry]);
      await saveWaterEntry(entry);
      triggerHaptic(6);
    },
    [selectedDate, triggerHaptic]
  );

  const addWater = useCallback(
    async (deltaMl: number, date?: string) => {
      const targetDate = date || selectedDate;
      const current = waters.find((w) => w.date === targetDate)?.amountMl ?? 0;
      await setWater(current + deltaMl, targetDate);
    },
    [selectedDate, setWater, waters]
  );

  const getWaterForDate = useCallback(
    (date: string) => waters.find((w) => w.date === date)?.amountMl ?? 0,
    [waters]
  );

  const getMealsForDate = useCallback(
    (date: string) => meals.filter((m) => m.date === date),
    [meals]
  );

  const exportBackup = useCallback(async () => exportBackupJSON(), []);

  const importBackup = useCallback(
    async (payload: BackupPayload) => {
      await importBackupJSON(payload);
      await hydrate();
    },
    [hydrate]
  );

  const exportCSV = useCallback(() => exportMealsCSV(meals), [meals]);

  const resetAllData = useCallback(async () => {
    await clearAllStorage();
    setProfile(DEFAULT_PROFILE);
    setAIConfig(DEFAULT_AI_CONFIG);
    setSettings(DEFAULT_SETTINGS);
    setMeals([]);
    setCustomFoods([]);
    setFavoriteFoodIds([]);
    setWeights([]);
    setWaters([]);
    setEditingMeal(null);
    try {
      localStorage.removeItem('calsnap_theme_mode');
    } catch {
      // Ignore
    }
    showToast('已重置所有本地数据', 'info');
  }, [showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      isLoading,
      activeTab,
      setActiveTab,
      selectedDate,
      setSelectedDate,
      profile,
      aiConfig,
      settings,
      resolvedTheme,
      meals,
      customFoods,
      favoriteFoodIds,
      weights,
      waters,
      isCaptureOpen,
      captureInitialMode,
      captureTargetDate,
      openCapture,
      closeCapture,
      editingMeal,
      setEditingMeal,
      toasts,
      showToast,
      dismissToast,
      deferredInstallPrompt,
      canInstallPWA: !isNativeApp && deferredInstallPrompt !== null && !isStandalonePWA,
      isStandalonePWA,
      isNativeApp,
      isIOS,
      triggerInstallPrompt,
      updateInfo,
      isCheckingUpdate,
      isUpdateModalOpen,
      openUpdateModal,
      closeUpdateModal,
      checkForUpdates,
      dismissUpdateVersion,
      addMeal,
      updateMeal,
      deleteMeal,
      updateProfile,
      updateAIConfig,
      updateSettings,
      addCustomFood,
      deleteCustomFood,
      toggleFavoriteFood,
      logWeight,
      setWater,
      addWater,
      getWaterForDate,
      getMealsForDate,
      exportBackup,
      importBackup,
      exportCSV,
      resetAllData,
      triggerHaptic,
    }),
    [
      isLoading,
      activeTab,
      selectedDate,
      profile,
      aiConfig,
      settings,
      resolvedTheme,
      meals,
      customFoods,
      favoriteFoodIds,
      weights,
      waters,
      isCaptureOpen,
      captureInitialMode,
      captureTargetDate,
      openCapture,
      closeCapture,
      editingMeal,
      toasts,
      showToast,
      dismissToast,
      deferredInstallPrompt,
      isStandalonePWA,
      isNativeApp,
      isIOS,
      triggerInstallPrompt,
      updateInfo,
      isCheckingUpdate,
      isUpdateModalOpen,
      openUpdateModal,
      closeUpdateModal,
      checkForUpdates,
      dismissUpdateVersion,
      addMeal,
      updateMeal,
      deleteMeal,
      updateProfile,
      updateAIConfig,
      updateSettings,
      addCustomFood,
      deleteCustomFood,
      toggleFavoriteFood,
      logWeight,
      setWater,
      addWater,
      getWaterForDate,
      getMealsForDate,
      exportBackup,
      importBackup,
      exportCSV,
      resetAllData,
      triggerHaptic,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
