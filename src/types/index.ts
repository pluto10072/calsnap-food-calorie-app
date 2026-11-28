export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'late_night';
export type CookingOilLevel = 'light' | 'normal' | 'heavy';
export type GoalMode = 'lose' | 'maintain' | 'gain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Gender = 'male' | 'female';
export type ThemeMode = 'system' | 'light' | 'dark';
export type AIProviderId = 'demo' | 'gemini' | 'zhipu' | 'qwen' | 'openai_compatible' | 'ollama';
export type AppTab = 'home' | 'analytics' | 'foods' | 'settings';
export type CaptureMode = 'camera' | 'album' | 'search' | 'text';

export interface MacroNutrients {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface DishItem {
  id: string;
  name: string;
  englishName?: string;
  category?: string;
  portionGrams: number;
  baseGrams: number;
  portionLabel: string;
  multiplier: number;
  oilLevel: CookingOilLevel;
  baseMacros: MacroNutrients;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  confidence?: number;
  notes?: string;
}

export interface MealRecord {
  id: string;
  date: string; // 'YYYY-MM-DD' local date
  timestamp: number;
  mealType: MealType;
  title: string;
  imageThumb?: string;
  items: DishItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFiber?: number;
  healthScore: number; // 1-10
  aiSummary?: string;
  source: 'camera' | 'album' | 'search' | 'text' | 'quick';
  providerUsed?: AIProviderId;
  isDemoResult?: boolean;
}

export interface FoodPortionUnit {
  label: string;
  grams: number;
}

export type FoodCategory =
  | 'staple'
  | 'breakfast'
  | 'home_dish'
  | 'noodle_soup'
  | 'hotpot_bbq'
  | 'western_jp_kr'
  | 'fast_food'
  | 'meat'
  | 'vegetable'
  | 'drink'
  | 'fruit'
  | 'baking_dessert'
  | 'sauce_oil'
  | 'snack'
  | 'custom';

export interface FoodDBItem {
  id: string;
  name: string;
  aliases: string[];
  category: FoodCategory;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g?: number;
  defaultPortion: FoodPortionUnit;
  portions: FoodPortionUnit[];
  defaultOilLevel?: CookingOilLevel;
  isCustom?: boolean;
  isFavorite?: boolean;
}

export interface UserProfile {
  name: string;
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
  dailyCalories: number;
  dailyProtein: number;
  dailyCarbs: number;
  dailyFat: number;
  dailyWaterMl: number;
  onboarded: boolean;
}

export interface AIConfig {
  provider: AIProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
  proxyUrl?: string;
}

export interface WeightEntry {
  date: string; // 'YYYY-MM-DD'
  weightKg: number;
  timestamp: number;
}

export interface WaterEntry {
  date: string; // 'YYYY-MM-DD'
  amountMl: number;
}

export interface AppSettings {
  theme: ThemeMode;
  hapticsEnabled: boolean;
  showHealthScore: boolean;
}

export interface AIAnalysisResult {
  title: string;
  items: DishItem[];
  healthScore: number;
  aiSummary: string;
  providerUsed: AIProviderId;
  isDemoResult: boolean;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  profile: UserProfile;
  settings: AppSettings;
  meals: MealRecord[];
  customFoods: FoodDBItem[];
  favoriteFoodIds: string[];
  weights: WeightEntry[];
  waters: WaterEntry[];
}

export type ToastVariant = 'default' | 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  text: string;
  variant: ToastVariant;
}
