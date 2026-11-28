import type {
  ActivityLevel,
  AIConfig,
  AIProviderId,
  AppSettings,
  CookingOilLevel,
  DishItem,
  FoodDBItem,
  Gender,
  GoalMode,
  MacroNutrients,
  MealRecord,
  MealType,
  UserProfile,
} from '../types';

export interface AIProviderPreset {
  id: AIProviderId;
  name: string;
  shortName: string;
  badge: string;
  isFreeTier: boolean;
  requiresApiKey: boolean;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  setupHint: string;
  docsUrl?: string;
  placeholderKey?: string;
  corsFriendly: boolean;
}

export const AI_PROVIDER_PRESETS: Record<AIProviderId, AIProviderPreset> = {
  demo: {
    id: 'demo',
    name: '离线演示模式（免 Key）',
    shortName: '演示模式',
    badge: '零配置即刻体验',
    isFreeTier: true,
    requiresApiKey: false,
    defaultBaseUrl: '',
    defaultModel: 'demo-cn-v1',
    suggestedModels: ['demo-cn-v1'],
    setupHint:
      '无需联网与 API Key，拍照会返回真实感中餐示例，文字记餐使用内置 160+ 中餐词库解析。随时可切换为免费 Gemini 或智谱 GLM-4V-Flash 开启真实 AI 识图。',
    corsFriendly: true,
  },
  zhipu: {
    id: 'zhipu',
    name: '智谱 AI（GLM-4V-Flash 免费）',
    shortName: '智谱 GLM',
    badge: '国内直连 · 永久免费模型',
    isFreeTier: true,
    requiresApiKey: true,
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4v-flash',
    suggestedModels: ['glm-4v-flash', 'glm-4.6v-flash', 'glm-4.1v-thinking-flash'],
    setupHint:
      '国内网络直连首选！前往智谱开放平台控制台（bigmodel.cn）新建通用 API Key 粘贴即可，内置免费 GLM-4V-Flash / GLM-4.6V-Flash 三模型自动故障转移，极速稳定且中餐菜名识别精准。',
    docsUrl: 'https://www.bigmodel.cn/usercenter/proj-mgmt/apikeys',
    placeholderKey: '粘贴智谱 API Key（形如 xxxxx.yyyyy）',
    corsFriendly: true,
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini（AI Studio）',
    shortName: 'Gemini',
    badge: '识图极强 · 每日免费额度',
    isFreeTier: true,
    requiresApiKey: true,
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
    setupHint:
      '前往 Google AI Studio（aistudio.google.com/apikey）免费申请 API Key。多菜合照拆分与克重估算准确率极高，支持浏览器直连。',
    docsUrl: 'https://aistudio.google.com/apikey',
    placeholderKey: '粘贴 AIza... 开头的 Gemini API Key',
    corsFriendly: true,
  },
  qwen: {
    id: 'qwen',
    name: '通义千问（阿里云百炼 VL）',
    shortName: '通义千问',
    badge: '国内直连 · 新人免费额度',
    isFreeTier: true,
    requiresApiKey: true,
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-vl-plus',
    suggestedModels: ['qwen-vl-plus', 'qwen2.5-vl-7b-instruct', 'qwen-vl-max'],
    setupHint:
      '前往阿里云百炼平台（bailian.console.aliyun.com）开通并创建 API Key，新用户享百万级免费 Token，对中餐与奶茶品牌识别非常擅长。',
    docsUrl: 'https://bailian.console.aliyun.com/',
    placeholderKey: '粘贴 sk-... 开头的 DashScope API Key',
    corsFriendly: true,
  },
  openai_compatible: {
    id: 'openai_compatible',
    name: 'OpenAI 兼容接口（自定义）',
    shortName: '兼容接口',
    badge: '硅基流动 / OpenRouter / 自建',
    isFreeTier: false,
    requiresApiKey: true,
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-VL-72B-Instruct',
    suggestedModels: [
      'Qwen/Qwen2.5-VL-72B-Instruct',
      'gpt-4o-mini',
      'gpt-4o',
      'google/gemini-2.5-flash',
    ],
    setupHint:
      '支持任何兼容 OpenAI /chat/completions 视觉格式的服务商（如硅基流动、OpenRouter、中转站等）。如遇浏览器跨域拦截，可在下方填写代理地址。',
    placeholderKey: '粘贴 sk-... API Key',
    corsFriendly: false,
  },
  ollama: {
    id: 'ollama',
    name: '本地 Ollama（100% 离线隐私）',
    shortName: 'Ollama',
    badge: '完全免费 · 本地运行',
    isFreeTier: true,
    requiresApiKey: false,
    defaultBaseUrl: 'http://localhost:11434',
    defaultModel: 'qwen2.5vl',
    suggestedModels: ['qwen2.5vl', 'llama3.2-vision', 'minicpm-v'],
    setupHint:
      '在电脑运行 `ollama pull qwen2.5vl` 并设置环境变量 `OLLAMA_ORIGINS=*` 启动后，即可局域网零成本私有化识别，照片完全不出内网。',
    docsUrl: 'https://ollama.com/',
    corsFriendly: false,
  },
};

export const DEFAULT_PROFILE: UserProfile = {
  name: '食客',
  gender: 'female',
  age: 26,
  heightCm: 165,
  weightKg: 58,
  targetWeightKg: 53,
  activityLevel: 'light',
  goalMode: 'lose',
  dailyCalories: 1500,
  dailyProtein: 112,
  dailyCarbs: 158,
  dailyFat: 47,
  dailyWaterMl: 2000,
  onboarded: false,
};

export const APP_VERSION = '1.3.0';
export const ZHIPU_DEFAULT_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
export const ZHIPU_DEFAULT_MODEL = 'glm-4v-flash';
export const ZHIPU_FALLBACK_MODELS = [
  'glm-4v-flash',
  'glm-4.6v-flash',
  'glm-4.1v-thinking-flash',
] as const;

export const DEFAULT_AI_CONFIG: AIConfig = {
  provider: 'zhipu',
  apiKey: (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_ZHIPU_API_KEY ?? ''
  ).trim(),
  baseUrl: ZHIPU_DEFAULT_BASE_URL,
  model: ZHIPU_DEFAULT_MODEL,
  proxyUrl: '',
};

export const HAS_BUILTIN_ZHIPU_KEY = Boolean(DEFAULT_AI_CONFIG.apiKey);

/**
 * Resolves the effective Zhipu API key: uses user's custom override when provided,
 * otherwise seamlessly falls back to the build-time built-in key.
 */
export function getEffectiveApiKey(config: AIConfig): string {
  return config.apiKey.trim() || DEFAULT_AI_CONFIG.apiKey;
}

/**
 * Returns true only when the user has explicitly saved a custom API key
 * distinct from the build-time built-in key.
 */
export function isUsingCustomApiKey(config: AIConfig): boolean {
  const trimmed = config.apiKey.trim();
  return Boolean(trimmed && trimmed !== DEFAULT_AI_CONFIG.apiKey);
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  hapticsEnabled: true,
  showHealthScore: true,
};

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LEVEL_LABELS: Record<ActivityLevel, string> = {
  sedentary: '久坐少动（办公室为主）',
  light: '轻度活动（每周运动 1-3 次）',
  moderate: '中度活动（每周运动 3-5 次）',
  active: '高度活动（每周运动 6-7 次）',
  very_active: '极高强度（体力工作/双练）',
};

export const GOAL_MODE_LABELS: Record<GoalMode, string> = {
  lose: '科学减脂',
  maintain: '保持体重',
  gain: '增肌塑形',
};

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
};

export const OIL_LEVEL_LABELS: Record<CookingOilLevel, string> = {
  light: '少油清淡',
  normal: '正常家常',
  heavy: '重油外卖',
};

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/**
 * Returns local calendar date string 'YYYY-MM-DD'.
 * Never uses toISOString() to avoid UTC date shift around midnight.
 */
export function getLocalDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Suggest meal type based on local wall-clock time:
 * 05:00 - 09:59 -> breakfast
 * 10:00 - 14:30 -> lunch
 * 17:00 - 21:00 -> dinner
 * otherwise -> snack
 */
export function suggestMealTypeByTime(date: Date = new Date()): MealType {
  const totalMinutes = date.getHours() * 60 + date.getMinutes();
  if (totalMinutes >= 5 * 60 && totalMinutes < 10 * 60) {
    return 'breakfast';
  }
  if (totalMinutes >= 10 * 60 && totalMinutes <= 14 * 60 + 30) {
    return 'lunch';
  }
  if (totalMinutes >= 17 * 60 && totalMinutes <= 21 * 60) {
    return 'dinner';
  }
  return 'snack';
}

/**
 * Mifflin-St Jeor BMR equation (kcal/day).
 */
export function calculateBMR(
  profile: Pick<UserProfile, 'gender' | 'age' | 'heightCm' | 'weightKg'>
): number {
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  const offset = profile.gender === 'male' ? 5 : -161;
  return Math.max(900, Math.round(base + offset));
}

/**
 * Total Daily Energy Expenditure (kcal/day).
 */
export function calculateTDEE(
  profile: Pick<UserProfile, 'gender' | 'age' | 'heightCm' | 'weightKg' | 'activityLevel'>
): number {
  const bmr = calculateBMR(profile);
  const factor = ACTIVITY_MULTIPLIERS[profile.activityLevel] ?? 1.375;
  return Math.round(bmr * factor);
}

export interface TargetCalculationParams {
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
}

export interface RecommendedTargets {
  bmr: number;
  tdee: number;
  dailyCalories: number;
  dailyProtein: number;
  dailyCarbs: number;
  dailyFat: number;
  dailyWaterMl: number;
}

/**
 * Computes personalized daily calories, macro targets, and hydration goal.
 */
export function calculateRecommendedTargets(
  params: TargetCalculationParams
): RecommendedTargets {
  const bmr = calculateBMR(params);
  const tdee = calculateTDEE(params);

  const minSafeCal = params.gender === 'male' ? 1450 : 1200;
  let dailyCalories: number;
  let proteinRatio: number;
  let carbsRatio: number;
  let fatRatio: number;

  if (params.goalMode === 'lose') {
    // Sustainable ~18% deficit (~350-450 kcal), never below safe floor
    const deficit = clamp(Math.round(tdee * 0.18), 300, 500);
    dailyCalories = Math.max(minSafeCal, tdee - deficit);
    proteinRatio = 0.30;
    carbsRatio = 0.42;
    fatRatio = 0.28;
  } else if (params.goalMode === 'gain') {
    dailyCalories = tdee + 300;
    proteinRatio = 0.26;
    carbsRatio = 0.50;
    fatRatio = 0.24;
  } else {
    dailyCalories = tdee;
    proteinRatio = 0.25;
    carbsRatio = 0.48;
    fatRatio = 0.27;
  }

  dailyCalories = Math.round(dailyCalories / 10) * 10;

  const dailyProtein = Math.round((dailyCalories * proteinRatio) / 4);
  const dailyCarbs = Math.round((dailyCalories * carbsRatio) / 4);
  const dailyFat = Math.round((dailyCalories * fatRatio) / 9);
  const dailyWaterMl = Math.round(clamp(params.weightKg * 33, 1500, 3500) / 100) * 100;

  return {
    bmr,
    tdee,
    dailyCalories,
    dailyProtein,
    dailyCarbs,
    dailyFat,
    dailyWaterMl,
  };
}

/**
 * Deterministically recalculates a dish's displayed grams & macros
 * from its baseGrams, baseMacros, multiplier, and Chinese cooking oil level.
 *
 * Oil adjustments (relative to 'normal' baseline):
 * - 'light': reduces fat by 15%, capped at -35 kcal per 150g portion
 * - 'normal': no adjustment (0)
 * - 'heavy': adds +6g fat (+54 kcal) per 150g portion
 */
export function recalculateDishItem(item: DishItem): DishItem {
  const multiplier = clamp(Number.isFinite(item.multiplier) ? item.multiplier : 1, 0.1, 10);
  const baseGrams = Math.max(1, Number.isFinite(item.baseGrams) ? item.baseGrams : item.portionGrams || 100);
  const portionGrams = Math.max(1, Math.round(baseGrams * multiplier));

  const baseCal = Math.max(0, item.baseMacros.calories || 0);
  const baseP = Math.max(0, item.baseMacros.protein || 0);
  const baseC = Math.max(0, item.baseMacros.carbs || 0);
  const baseF = Math.max(0, item.baseMacros.fat || 0);
  const baseFiber = Math.max(0, item.baseMacros.fiber ?? 0);

  const scaledCal = baseCal * multiplier;
  const scaledP = baseP * multiplier;
  const scaledC = baseC * multiplier;
  const scaledF = baseF * multiplier;
  const scaledFiber = baseFiber * multiplier;

  const portionRatio = portionGrams / 150;
  let finalFat = scaledF;
  let finalCal = scaledCal;

  if (item.oilLevel === 'light') {
    const maxFatCap = (35 / 9) * portionRatio;
    const fatReduction = Math.min(scaledF * 0.15, maxFatCap);
    const calReduction = Math.min(scaledCal * 0.25, fatReduction * 9);
    finalFat = Math.max(0, scaledF - fatReduction);
    finalCal = Math.max(0, scaledCal - calReduction);
  } else if (item.oilLevel === 'heavy') {
    const extraFat = 6 * portionRatio;
    const extraCal = 54 * portionRatio;
    finalFat = scaledF + extraFat;
    finalCal = scaledCal + extraCal;
  }

  return {
    ...item,
    multiplier: Math.round(multiplier * 100) / 100,
    baseGrams,
    portionGrams,
    calories: Math.max(0, Math.round(finalCal)),
    protein: round1(Math.max(0, scaledP)),
    carbs: round1(Math.max(0, scaledC)),
    fat: round1(Math.max(0, finalFat)),
    fiber: round1(Math.max(0, scaledFiber)),
  };
}

export interface MealTotals {
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber: number;
}

export function recalculateMealTotals(items: DishItem[]): MealTotals {
  let totalCalories = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let totalFiber = 0;

  for (const item of items) {
    totalCalories += item.calories || 0;
    totalProtein += item.protein || 0;
    totalCarbs += item.carbs || 0;
    totalFat += item.fat || 0;
    totalFiber += item.fiber ?? 0;
  }

  return {
    totalCalories: Math.round(totalCalories),
    totalProtein: round1(totalProtein),
    totalCarbs: round1(totalCarbs),
    totalFat: round1(totalFat),
    totalFiber: round1(totalFiber),
  };
}

function createDishId(prefix = 'dish'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Converts a food database item into a DishItem with accurate baseline macros.
 * If the food's defaultOilLevel is 'heavy' or 'light', baseMacros is normalized so that
 * the initial calories/fat match the database recipe while toggling oil level still
 * adjusts realistically without double-counting.
 */
export function dishFromFoodDB(
  food: FoodDBItem,
  grams?: number,
  portionLabel?: string
): DishItem {
  const targetGrams = Math.max(1, Math.round(grams ?? food.defaultPortion.grams));
  const matchedPortion = food.portions.find((p) => p.grams === targetGrams);
  const label = portionLabel ?? matchedPortion?.label ?? `${targetGrams}g`;

  const factor = targetGrams / 100;
  const dbCal = food.caloriesPer100g * factor;
  const dbP = food.proteinPer100g * factor;
  const dbC = food.carbsPer100g * factor;
  const dbF = food.fatPer100g * factor;
  const dbFiber = (food.fiberPer100g ?? 0) * factor;

  const oilLevel: CookingOilLevel = food.defaultOilLevel ?? 'normal';
  const portionRatio = targetGrams / 150;

  let baseCal = dbCal;
  let baseF = dbF;

  if (oilLevel === 'heavy') {
    const extraFat = 6 * portionRatio;
    const extraCal = 54 * portionRatio;
    if (dbF >= extraFat + 0.5 && dbCal >= extraCal + 10) {
      baseF = dbF - extraFat;
      baseCal = dbCal - extraCal;
    }
  } else if (oilLevel === 'light' && dbF > 0) {
    const maxCap = (35 / 9) * portionRatio;
    const restoredFat = Math.min(dbF / 0.85 - dbF, maxCap);
    baseF = dbF + restoredFat;
    baseCal = dbCal + restoredFat * 9;
  }

  const draft: DishItem = {
    id: createDishId('db'),
    name: food.name,
    category: food.category,
    portionGrams: targetGrams,
    baseGrams: targetGrams,
    portionLabel: label,
    multiplier: 1,
    oilLevel,
    baseMacros: {
      calories: round1(baseCal),
      protein: round1(dbP),
      carbs: round1(dbC),
      fat: round1(dbF === 0 ? 0 : baseF),
      fiber: round1(dbFiber),
    },
    calories: Math.round(dbCal),
    protein: round1(dbP),
    carbs: round1(dbC),
    fat: round1(dbF),
    fiber: round1(dbFiber),
  };

  return recalculateDishItem(draft);
}

/**
 * Computes a realistic 1-10 nutrition balance score for a meal.
 */
export function calculateHealthScore(totals: MacroNutrients, items: DishItem[]): number {
  const cal = totals.calories;
  if (cal <= 0 && items.length === 0) return 7;
  if (cal <= 25) return 9; // Zero-cal tea / black coffee / plain water-rich greens

  let score = 7.0;

  const macroEnergy = totals.protein * 4 + totals.carbs * 4 + totals.fat * 9;
  const denom = Math.max(cal, macroEnergy, 1);

  const proteinPct = (totals.protein * 4) / denom;
  const fatPct = (totals.fat * 9) / denom;
  const carbsPct = (totals.carbs * 4) / denom;

  // Protein adequacy
  if (proteinPct >= 0.22 && proteinPct <= 0.45) {
    score += 1.2;
  } else if (proteinPct >= 0.15) {
    score += 0.5;
  } else if (proteinPct < 0.08 && cal > 250) {
    score -= 1.2;
  }

  // Fat balance
  if (fatPct > 0.50) {
    score -= 2.0;
  } else if (fatPct > 0.40) {
    score -= 1.0;
  } else if (fatPct >= 0.15 && fatPct <= 0.33) {
    score += 0.6;
  }

  // Refined-carb heavy meal penalty
  if (carbsPct > 0.72 && (totals.fiber ?? 0) < 4 && cal > 300) {
    score -= 0.9;
  }

  // Dietary fiber bonus
  const fiber = totals.fiber ?? 0;
  if (fiber >= 8) {
    score += 1.1;
  } else if (fiber >= 4) {
    score += 0.6;
  }

  // Cooking oil & dish composition
  if (items.length > 0) {
    const heavyCount = items.filter((i) => i.oilLevel === 'heavy').length;
    const lightCount = items.filter((i) => i.oilLevel === 'light').length;
    const hasVegOrFruit = items.some(
      (i) =>
        i.category === 'vegetable' ||
        i.category === 'fruit' ||
        /西兰花|青菜|生菜|时蔬|黄瓜|菠菜|番茄|沙拉|菜心|木耳|海带|苹果|蓝莓|草莓|橙/.test(i.name)
    );
    const hasJunk = items.some((i) =>
      /薯片|炸薯条|巨无霸|炸鸡|辣鸡翅|油条|珍珠奶茶（全糖）|可乐（含糖/.test(i.name)
    );

    if (hasVegOrFruit) score += 0.7;
    if (lightCount > 0 && heavyCount === 0) score += 0.4;
    if (heavyCount > 0) score -= Math.min(1.5, heavyCount * 0.7);
    if (hasJunk) score -= 1.5;
  }

  // Extreme single-meal calorie load
  if (cal > 1200) {
    score -= 1.2;
  } else if (cal > 950) {
    score -= 0.5;
  }

  return Math.round(clamp(score, 1, 10));
}

function parseLocalDateStr(dateStr: string): Date {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  const year = parts[0] || new Date().getFullYear();
  const month = (parts[1] || 1) - 1;
  const day = parts[2] || 1;
  return new Date(year, month, day, 12, 0, 0);
}

/**
 * Returns `days` consecutive local date strings ('YYYY-MM-DD') ending on `endDate` (inclusive),
 * sorted chronologically from oldest to newest.
 */
export function getDateRangeStrings(endDate: string, days: number): string[] {
  const safeDays = Math.max(1, Math.floor(days));
  const anchor = parseLocalDateStr(endDate);
  const result: string[] = [];

  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i, 12, 0, 0);
    result.push(getLocalDateStr(d));
  }

  return result;
}

/**
 * Calculates consecutive logged days ending at `referenceDate` (defaults to today).
 * If `referenceDate` has no meal yet, falls back to checking yesterday so an active
 * streak does not falsely show 0 before the day's first meal is logged.
 */
export function calculateStreakDays(
  meals: MealRecord[],
  referenceDate: string = getLocalDateStr()
): number {
  if (meals.length === 0) return 0;

  const loggedDates = new Set(meals.map((m) => m.date));
  const anchor = parseLocalDateStr(referenceDate);

  let cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 12, 0, 0);
  if (!loggedDates.has(getLocalDateStr(cursor))) {
    // Check yesterday to preserve ongoing streak before today's first meal
    cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1, 12, 0, 0);
    if (!loggedDates.has(getLocalDateStr(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (loggedDates.has(getLocalDateStr(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1, 12, 0, 0);
  }

  return streak;
}
