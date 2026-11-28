import type {
  AIConfig,
  AppSettings,
  BackupPayload,
  FoodDBItem,
  MealRecord,
  UserProfile,
  WaterEntry,
  WeightEntry,
} from '../types';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  MEAL_TYPE_LABELS,
  ZHIPU_DEFAULT_BASE_URL,
  ZHIPU_DEFAULT_MODEL,
} from './nutritionCalc';

const DB_NAME = 'calsnap_db';
const DB_VERSION = 1;

const STORES = {
  meals: 'meals',
  customFoods: 'customFoods',
  weights: 'weights',
  waters: 'waters',
  kv: 'kv',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

const KV_KEYS = {
  profile: 'profile',
  aiConfig: 'aiConfig',
  settings: 'settings',
  favoriteFoodIds: 'favoriteFoodIds',
} as const;

const LS_FALLBACK_PREFIX = 'calsnap_fallback_v1_';

export interface InitialAppData {
  profile: UserProfile;
  aiConfig: AIConfig;
  settings: AppSettings;
  meals: MealRecord[];
  customFoods: FoodDBItem[];
  favoriteFoodIds: string[];
  weights: WeightEntry[];
  waters: WaterEntry[];
}

interface KVRecord<T = unknown> {
  key: string;
  value: T;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDBAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDB(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.meals)) {
          const mealStore = db.createObjectStore(STORES.meals, { keyPath: 'id' });
          mealStore.createIndex('by_date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.customFoods)) {
          db.createObjectStore(STORES.customFoods, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.weights)) {
          db.createObjectStore(STORES.weights, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(STORES.waters)) {
          db.createObjectStore(STORES.waters, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(STORES.kv)) {
          db.createObjectStore(STORES.kv, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 操作失败'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 事务失败'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 事务中止'));
  });
}

// ---------- localStorage fallback helpers ----------

function readFallback<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(`${LS_FALLBACK_PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeFallback<T>(key: string, value: T): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${LS_FALLBACK_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore quota errors in restricted storage environments
  }
}

// ---------- Generic store helpers ----------

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB();
  if (!db) {
    return readFallback<T[]>(storeName, []);
  }
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const items = await requestToPromise(store.getAll());
  return (items as T[]) ?? [];
}

async function putInStore<T extends object>(
  storeName: StoreName,
  value: T,
  keyField: keyof T
): Promise<void> {
  const db = await openDB();
  if (!db) {
    const list = readFallback<T[]>(storeName, []);
    const keyVal = value[keyField];
    const idx = list.findIndex((item) => item[keyField] === keyVal);
    if (idx >= 0) {
      list[idx] = value;
    } else {
      list.push(value);
    }
    writeFallback(storeName, list);
    return;
  }
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await txDone(tx);
}

async function deleteFromStore<T extends object>(
  storeName: StoreName,
  id: string,
  keyField: keyof T
): Promise<void> {
  const db = await openDB();
  if (!db) {
    const list = readFallback<T[]>(storeName, []);
    writeFallback(
      storeName,
      list.filter((item) => String(item[keyField]) !== id)
    );
    return;
  }
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(id);
  await txDone(tx);
}

async function getKV<T>(key: string): Promise<T | undefined> {
  const db = await openDB();
  if (!db) {
    const map = readFallback<Record<string, unknown>>(STORES.kv, {});
    return map[key] as T | undefined;
  }
  const tx = db.transaction(STORES.kv, 'readonly');
  const rec = (await requestToPromise(tx.objectStore(STORES.kv).get(key))) as
    | KVRecord<T>
    | undefined;
  return rec?.value;
}

async function setKV<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  if (!db) {
    const map = readFallback<Record<string, unknown>>(STORES.kv, {});
    map[key] = value;
    writeFallback(STORES.kv, map);
    return;
  }
  const tx = db.transaction(STORES.kv, 'readwrite');
  const record: KVRecord<T> = { key, value };
  tx.objectStore(STORES.kv).put(record);
  await txDone(tx);
}

// ---------- Public Storage API ----------

/**
 * Loads all user state from IndexedDB (or localStorage fallback).
 * First-time installs start cleanly with zero fake meals.
 */
export async function loadInitialData(): Promise<InitialAppData> {
  const [
    savedProfile,
    savedAIConfig,
    savedSettings,
    savedFavorites,
    meals,
    customFoods,
    weights,
    waters,
  ] = await Promise.all([
    getKV<Partial<UserProfile>>(KV_KEYS.profile),
    getKV<Partial<AIConfig>>(KV_KEYS.aiConfig),
    getKV<Partial<AppSettings>>(KV_KEYS.settings),
    getKV<string[]>(KV_KEYS.favoriteFoodIds),
    getAllFromStore<MealRecord>(STORES.meals),
    getAllFromStore<FoodDBItem>(STORES.customFoods),
    getAllFromStore<WeightEntry>(STORES.weights),
    getAllFromStore<WaterEntry>(STORES.waters),
  ]);

  const sortedMeals = [...meals].sort((a, b) => b.timestamp - a.timestamp);
  const sortedWeights = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const sortedWaters = [...waters].sort((a, b) => a.date.localeCompare(b.date));

  // Normalize/migrate any saved aiConfig (including legacy 'demo' or old 'glm-4v-flash'/empty model)
  // to built-in Zhipu GLM-4.6V-Flash. Keep apiKey as '' when using the build-time built-in key so it
  // is never persisted or exposed in UI inputs; preserve any distinct user-provided custom Zhipu key.
  const rawSavedZhipuKey =
    savedAIConfig?.provider === 'zhipu' ? (savedAIConfig.apiKey ?? '').trim() : '';
  const customApiKey =
    rawSavedZhipuKey && rawSavedZhipuKey !== DEFAULT_AI_CONFIG.apiKey ? rawSavedZhipuKey : '';

  const normalizedAIConfig: AIConfig = {
    provider: 'zhipu',
    apiKey: customApiKey,
    baseUrl: ZHIPU_DEFAULT_BASE_URL,
    model: ZHIPU_DEFAULT_MODEL,
    proxyUrl: '',
  };

  return {
    profile: { ...DEFAULT_PROFILE, ...(savedProfile ?? {}) },
    aiConfig: normalizedAIConfig,
    settings: { ...DEFAULT_SETTINGS, ...(savedSettings ?? {}) },
    meals: sortedMeals,
    customFoods,
    favoriteFoodIds: Array.isArray(savedFavorites) ? savedFavorites : [],
    weights: sortedWeights,
    waters: sortedWaters,
  };
}

export async function saveMeal(meal: MealRecord): Promise<void> {
  await putInStore(STORES.meals, meal, 'id');
}

export async function deleteMealById(id: string): Promise<void> {
  await deleteFromStore<MealRecord>(STORES.meals, id, 'id');
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  await setKV(KV_KEYS.profile, profile);
}

export async function saveAIConfig(config: AIConfig): Promise<void> {
  const trimmedKey = config.apiKey.trim();
  const normalized: AIConfig = {
    provider: 'zhipu',
    apiKey: trimmedKey && trimmedKey !== DEFAULT_AI_CONFIG.apiKey ? trimmedKey : '',
    baseUrl: ZHIPU_DEFAULT_BASE_URL,
    model: ZHIPU_DEFAULT_MODEL,
    proxyUrl: '',
  };
  await setKV(KV_KEYS.aiConfig, normalized);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await setKV(KV_KEYS.settings, settings);
}

export async function saveCustomFood(food: FoodDBItem): Promise<void> {
  await putInStore(STORES.customFoods, { ...food, isCustom: true }, 'id');
}

export async function deleteCustomFoodById(id: string): Promise<void> {
  await deleteFromStore<FoodDBItem>(STORES.customFoods, id, 'id');
}

export async function saveFavoriteFoodIds(ids: string[]): Promise<void> {
  const unique = Array.from(new Set(ids));
  await setKV(KV_KEYS.favoriteFoodIds, unique);
}

export async function saveWeightEntry(entry: WeightEntry): Promise<void> {
  await putInStore(STORES.weights, entry, 'date');
}

export async function saveWaterEntry(entry: WaterEntry): Promise<void> {
  await putInStore(STORES.waters, entry, 'date');
}

/**
 * Exports all local nutrition data into a portable JSON backup.
 * Intentionally excludes AI API keys so backups are safe to share or archive.
 */
export async function exportBackupJSON(): Promise<BackupPayload> {
  const data = await loadInitialData();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: data.profile,
    settings: data.settings,
    meals: data.meals,
    customFoods: data.customFoods,
    favoriteFoodIds: data.favoriteFoodIds,
    weights: data.weights,
    waters: data.waters,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Validates and imports a backup JSON payload, replacing local meal/profile/food/weight/water data
 * while preserving the user's existing AI API Key configuration.
 */
export async function importBackupJSON(payload: BackupPayload): Promise<void> {
  if (!isRecord(payload)) {
    throw new Error('备份文件格式无效：根节点必须是 JSON 对象');
  }
  if (!Array.isArray(payload.meals)) {
    throw new Error('备份文件格式无效：缺少 meals 餐食记录数组');
  }

  const profile: UserProfile = {
    ...DEFAULT_PROFILE,
    ...(isRecord(payload.profile) ? payload.profile : {}),
  };
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(isRecord(payload.settings) ? payload.settings : {}),
  };
  const meals = payload.meals.filter((m): m is MealRecord => isRecord(m) && typeof m.id === 'string');
  const customFoods = Array.isArray(payload.customFoods)
    ? payload.customFoods.filter((f): f is FoodDBItem => isRecord(f) && typeof f.id === 'string')
    : [];
  const favoriteFoodIds = Array.isArray(payload.favoriteFoodIds)
    ? payload.favoriteFoodIds.filter((id): id is string => typeof id === 'string')
    : [];
  const weights = Array.isArray(payload.weights)
    ? payload.weights.filter((w): w is WeightEntry => isRecord(w) && typeof w.date === 'string')
    : [];
  const waters = Array.isArray(payload.waters)
    ? payload.waters.filter((w): w is WaterEntry => isRecord(w) && typeof w.date === 'string')
    : [];

  const db = await openDB();
  if (!db) {
    writeFallback(STORES.meals, meals);
    writeFallback(STORES.customFoods, customFoods);
    writeFallback(STORES.weights, weights);
    writeFallback(STORES.waters, waters);
    const kvMap = readFallback<Record<string, unknown>>(STORES.kv, {});
    kvMap[KV_KEYS.profile] = profile;
    kvMap[KV_KEYS.settings] = settings;
    kvMap[KV_KEYS.favoriteFoodIds] = Array.from(new Set(favoriteFoodIds));
    writeFallback(STORES.kv, kvMap);
    return;
  }

  const tx = db.transaction(
    [STORES.meals, STORES.customFoods, STORES.weights, STORES.waters, STORES.kv],
    'readwrite'
  );

  const mealStore = tx.objectStore(STORES.meals);
  const foodStore = tx.objectStore(STORES.customFoods);
  const weightStore = tx.objectStore(STORES.weights);
  const waterStore = tx.objectStore(STORES.waters);
  const kvStore = tx.objectStore(STORES.kv);

  mealStore.clear();
  foodStore.clear();
  weightStore.clear();
  waterStore.clear();

  for (const meal of meals) mealStore.put(meal);
  for (const food of customFoods) foodStore.put({ ...food, isCustom: true });
  for (const weight of weights) weightStore.put(weight);
  for (const water of waters) waterStore.put(water);

  kvStore.put({ key: KV_KEYS.profile, value: profile });
  kvStore.put({ key: KV_KEYS.settings, value: settings });
  kvStore.put({ key: KV_KEYS.favoriteFoodIds, value: Array.from(new Set(favoriteFoodIds)) });

  await txDone(tx);
}

function escapeCSVCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const SOURCE_LABELS: Record<MealRecord['source'], string> = {
  camera: '拍照识别',
  album: '相册识别',
  search: '食物库添加',
  text: '文字描述',
  quick: '快速记录',
};

/**
 * Exports meal records as UTF-8 BOM CSV so Chinese headers open cleanly in Excel & Numbers.
 */
export function exportMealsCSV(meals: MealRecord[]): string {
  const headers = [
    '日期',
    '时间',
    '餐别',
    '餐食名称',
    '菜品明细',
    '总热量(kcal)',
    '蛋白质(g)',
    '碳水(g)',
    '脂肪(g)',
    '膳食纤维(g)',
    '健康评分',
    '记录方式',
    '营养点评',
  ];

  const sorted = [...meals].sort((a, b) => b.timestamp - a.timestamp);
  const rows: string[] = [headers.map(escapeCSVCell).join(',')];

  for (const meal of sorted) {
    const dt = new Date(meal.timestamp);
    const timeStr = Number.isNaN(dt.getTime())
      ? ''
      : `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;

    const itemsSummary = meal.items
      .map((item) => `${item.name}(${item.portionGrams}g/${item.calories}kcal)`)
      .join(' + ');

    const row = [
      meal.date,
      timeStr,
      MEAL_TYPE_LABELS[meal.mealType] ?? meal.mealType,
      meal.title,
      itemsSummary,
      meal.totalCalories,
      meal.totalProtein,
      meal.totalCarbs,
      meal.totalFat,
      meal.totalFiber ?? 0,
      meal.healthScore,
      SOURCE_LABELS[meal.source] ?? meal.source,
      meal.aiSummary ?? '',
    ];

    rows.push(row.map(escapeCSVCell).join(','));
  }

  // Prefix UTF-8 BOM for Microsoft Excel compatibility with Chinese characters
  return `\uFEFF${rows.join('\r\n')}`;
}

/**
 * Clears all local storage data (IndexedDB stores and localStorage fallback keys).
 */
export async function clearAllStorage(): Promise<void> {
  const db = await openDB();
  if (db) {
    const tx = db.transaction(
      [STORES.meals, STORES.customFoods, STORES.weights, STORES.waters, STORES.kv],
      'readwrite'
    );
    tx.objectStore(STORES.meals).clear();
    tx.objectStore(STORES.customFoods).clear();
    tx.objectStore(STORES.weights).clear();
    tx.objectStore(STORES.waters).clear();
    tx.objectStore(STORES.kv).clear();
    await txDone(tx);
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS_FALLBACK_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage cleanup errors
  }
}
