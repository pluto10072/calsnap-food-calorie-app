import { CHINESE_FOODS } from '../data/chineseFoods';
import type {
  AIAnalysisResult,
  AIConfig,
  CookingOilLevel,
  DishItem,
  FoodCategory,
  FoodDBItem,
} from '../types';
import {
  backNormalizeBaseMacrosForOil,
  calculateHealthScore,
  dishFromFoodDB,
  getEffectiveApiKey,
  isOilAdjustableCategory,
  OIL_LEVEL_LABELS,
  recalculateDishItem,
  recalculateMealTotals,
  ZHIPU_DEFAULT_BASE_URL,
  ZHIPU_FALLBACK_MODELS,
} from './nutritionCalc';

const MISSING_KEY_ERROR =
  '尚未填写智谱免费 API Key，请前往「我的 → 智谱 AI 识图」粘贴后即可拍照识别';

const ZHIPU_ENDPOINT = `${ZHIPU_DEFAULT_BASE_URL.replace(/\/+$/, '')}/chat/completions`;

const CATEGORY_ENUM_STR =
  'staple | breakfast | home_dish | noodle_soup | hotpot_bbq | western_jp_kr | fast_food | meat | vegetable | drink | fruit | baking_dessert | sauce_oil | snack';

const VISION_SYSTEM_PROMPT = `你是「食刻 CalSnap」的专业中餐与全球饮食视觉营养师。
请仔细识别照片中的**所有独立菜品、主食、饮品、蘸料和配菜**（精通中餐炒菜、中式早餐、面食汤粉、火锅烧烤、西餐日韩、轻食快餐、奶茶咖啡、烘焙甜品与酱料油脂），并估算用户眼前实际食用的分量与营养成分。

你必须**仅输出一个合法的 JSON 对象**（不要输出 Markdown 代码块标记，不要附加任何解释性文字），严格遵循以下结构（尖括号内为字段说明，严禁输出尖括号或照抄占位符）：
{
  "title": "<本餐简短中文标题>",
  "items": [
    {
      "name": "<中文标准菜名>",
      "englishName": "<English name (optional)>",
      "category": "${CATEGORY_ENUM_STR}",
      "portionGrams": <整数克重>,
      "portionLabel": "<中式日常分量描述，如1小份/1碗/半盘/1勺/1个/1杯>",
      "oilLevel": "light | normal | heavy",
      "calories": <该份实际总千卡整数>,
      "protein": <该份实际蛋白质克数>,
      "carbs": <该份实际碳水克数>,
      "fat": <该份实际脂肪克数>,
      "fiber": <该份实际膳食纤维克数>,
      "confidence": <0到1之间的小数>,
      "notes": "<简短视觉识别依据>"
    }
  ],
  "healthScore": <1到10之间的整数>,
  "aiSummary": "<一句温暖鼓励且实用的中文营养点评，指出亮点并给出一句轻量化搭配建议>"
}

重要规则：
1. **严格按图真实估算，严禁套用固定默认数字**：所有数值字段必须输出纯 JSON 数字（不带引号、不带单位），必须根据照片中容器大小、食材种类与实际堆叠体积独立计算，严禁随意编造相同或模板化的克重与热量。
2. **复合餐食与品类专项估算**：
   - **火锅与烧烤 (hotpot_bbq)**：区分牛油麻辣红锅与清汤/番茄锅底，红锅涮菜与麻酱/香油油碟需计入明显油脂；烧烤肉串、烤五花、烤茄子/烤韭菜需计入刷油与烧烤酱。
   - **中式早餐 (breakfast)**：区分油炸/煎烤（油条、生煎、手抓饼、鸡蛋灌饼）与蒸煮（肠粉、小笼包、豆浆、白粥）的脂肪差异。
   - **西餐日韩 (western_jp_kr)**：焗饭/盖饭加蛋（如肉酱焗饭加温泉蛋）请拆出焗饭主菜与顶部温泉蛋/煎蛋；意面/披萨/焗饭计入芝士、奶油与肉酱油脂；日料注意豚骨拉面汤底油脂与寿司醋饭碳水。
   - **轻食沙拉 (fast_food / vegetable)**：务必拆分为「混合生菜/蔬菜基底」+「顶部蛋白质主料（仔细区分**金枪鱼泥/吞拿鱼碎**、鸡胸肉、烤牛肉、蟹柳等；浅粉褐细腻碎肉铺于生菜顶部通常为金枪鱼泥而非烤肉）」+「配料（甜玉米粒、圣女果等）」+「酱汁（油醋汁/千岛酱/焙煎芝麻酱，归入 sauce_oil）」。
   - **奶茶咖啡 (drink)**：结合杯型、甜度（不另外加糖/少糖/全糖）及小料（珍珠、芝士奶盖、厚椰乳）估算热量；非烹调类饮品、水果、烘焙甜品、零食、酱料的 oilLevel 统一填 normal。
3. **用油与能量守恒**：每道菜的 calories / protein / carbs / fat / fiber 均为该份 portionGrams 对应的**实际份量总值**（不是每百克值），且 calories 应与 蛋白质×4 + 碳水×4 + 脂肪×9 基本一致。
4. 如果照片中完全没有食物，items 返回空数组，并在 aiSummary 友好提示用户重新拍摄清晰的餐食照片。`;

const TEXT_PARSE_SYSTEM_PROMPT = `你是「食刻 CalSnap」的中文自然语言饮食记录营养师。
根据用户的中文餐食描述，拆分为每道独立食物，结合常见餐具分量（如常规一碗米饭、半份炒菜、单个鸡蛋、中杯/大杯饮品、一勺酱汁等）独立估算实际克重，并计算准确的热量与三大营养素。

必须**仅输出合法 JSON**（不要输出 Markdown 代码块，不要附加多余文字；尖括号为占位说明，所有数值字段输出纯数字，严禁照抄占位符或编造固定默认值），格式如下：
{
  "title": "<简短中文餐食标题>",
  "items": [
    {
      "name": "<中文标准菜名>",
      "category": "${CATEGORY_ENUM_STR}",
      "portionGrams": <整数克重>,
      "portionLabel": "<中式日常分量描述>",
      "oilLevel": "light | normal | heavy",
      "calories": <该份实际总千卡整数>,
      "protein": <该份实际蛋白质克数>,
      "carbs": <该份实际碳水克数>,
      "fat": <该份实际脂肪克数>,
      "fiber": <该份实际膳食纤维克数>,
      "confidence": <0到1之间的小数>,
      "notes": "<简短分量与营养估算说明>"
    }
  ],
  "healthScore": <1到10之间的整数>,
  "aiSummary": "<一句温暖实用的中文营养点评>"
}

重要规则：
1. 准确归类至最贴切的 category（火锅烧烤用 hotpot_bbq，早餐油条肠粉包子豆浆用 breakfast，西餐日韩用 western_jp_kr，面包蛋糕甜品用 baking_dessert，酱汁油碟用 sauce_oil，奶茶咖啡用 drink）。
2. calories / protein / carbs / fat / fiber 为该份 portionGrams 对应的实际总值，且 calories 与 蛋白质×4 + 碳水×4 + 脂肪×9 基本一致。
3. 火锅/烧烤注意锅底吸油、蘸料与刷油；奶茶注意品牌与甜度（无糖原叶鲜奶茶 vs 全糖波霸）；西餐注意芝士奶油；早餐区分油炸与蒸煮。`;

const REFINE_SYSTEM_PROMPT = `你是「食刻 CalSnap」的营养修正助手。
用户刚刚对已识别的餐食提出了文字修正意见（例如修改分量、增减菜品、将误识别的烤肉替换为金枪鱼泥、调整油量、修改做法或糖度）。
请结合“当前识别结果 JSON”和“用户修正说明”（以及原图，如有），重新计算受影响菜品的真实克重、热量与蛋白质/碳水/脂肪，返回修正后的完整 JSON 对象。

必须**仅输出合法 JSON**（不要输出 Markdown 代码块，不要附加多余文字；所有数值字段输出纯数字，严禁照抄占位符或编造默认数字），保持相同的 schema：
{
  "title": "<更新后的中文餐食标题>",
  "items": [
    {
      "name": "<中文标准菜名>",
      "category": "${CATEGORY_ENUM_STR}",
      "portionGrams": <整数克重>,
      "portionLabel": "<中式日常分量描述>",
      "oilLevel": "light | normal | heavy",
      "calories": <该份实际总千卡整数>,
      "protein": <该份实际蛋白质克数>,
      "carbs": <该份实际碳水克数>,
      "fat": <该份实际脂肪克数>,
      "fiber": <该份实际膳食纤维克数>,
      "confidence": <0到1之间的小数>,
      "notes": "<简短修正说明>"
    }
  ],
  "healthScore": <1到10之间的整数>,
  "aiSummary": "<一句更新后的中文营养点评>"
}`;

const SINGLE_DISH_SYSTEM_PROMPT = `你是「食刻 CalSnap」的精准食物营养成分计算师。
根据用户指定的单个菜品/食材名称、确切克重与烹调用油程度，计算该确切克重对应的真实热量与三大营养素。

必须**仅输出一个合法 JSON 对象**（不要输出 Markdown 代码块，不要附加解释文字；所有数值字段输出纯 JSON 数字，严禁输出占位符或编造固定默认数字）：
{
  "name": "<规范中文菜品或食材名>",
  "category": "${CATEGORY_ENUM_STR}",
  "portionGrams": <等于用户指定的整数克重>,
  "portionLabel": "<分量描述>",
  "oilLevel": "light | normal | heavy",
  "calories": <该克重对应的实际总千卡整数>,
  "protein": <该克重对应的蛋白质克数>,
  "carbs": <该克重对应的碳水克数>,
  "fat": <该克重对应的脂肪克数>,
  "fiber": <该克重对应的膳食纤维克数>,
  "confidence": <0到1之间的小数>,
  "notes": "<简短营养计算依据>"
}

重要规则：
1. calories / protein / carbs / fat / fiber 必须严格按用户指定的克重（不是每百克）和烹调用油程度计算。
2. calories 必须与 蛋白质×4 + 碳水×4 + 脂肪×9 基本一致。`;

const VALID_FOOD_CATEGORIES = new Set<FoodCategory>([
  'staple',
  'breakfast',
  'home_dish',
  'noodle_soup',
  'hotpot_bbq',
  'western_jp_kr',
  'fast_food',
  'meat',
  'vegetable',
  'drink',
  'fruit',
  'baking_dessert',
  'sauce_oil',
  'snack',
  'custom',
]);

interface RawAIDish {
  name?: unknown;
  englishName?: unknown;
  category?: unknown;
  portionGrams?: unknown;
  portionLabel?: unknown;
  oilLevel?: unknown;
  calories?: unknown;
  protein?: unknown;
  carbs?: unknown;
  fat?: unknown;
  fiber?: unknown;
  confidence?: unknown;
  notes?: unknown;
}

interface RawAIResponse {
  title?: unknown;
  items?: unknown;
  healthScore?: unknown;
  aiSummary?: unknown;
  name?: unknown;
  calories?: unknown;
  protein?: unknown;
  carbs?: unknown;
  fat?: unknown;
  fiber?: unknown;
  portionGrams?: unknown;
  portionLabel?: unknown;
  oilLevel?: unknown;
  category?: unknown;
  confidence?: unknown;
  notes?: unknown;
}

// ==================== Session Image-Fingerprint Cache ====================

const PHOTO_CACHE_MAX_ENTRIES = 30;
const photoAnalysisCache = new Map<string, AIAnalysisResult>();

function fnv1aHash(input: string, seed = 0x811c9dc5): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function buildPhotoCacheKey(imageDataUrl: string, hint?: string): string {
  const normalizedImg = ensureImageDataUrl(imageDataUrl);
  const normalizedHint = (hint ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const h1 = fnv1aHash(normalizedImg, 0x811c9dc5);
  const h2 = fnv1aHash(normalizedImg, 0x9e3779b9);
  const hintHash = fnv1aHash(normalizedHint, 0x811c9dc5);
  return `${normalizedImg.length}:${h1}${h2}:${hintHash}`;
}

function cloneAnalysisResult(result: AIAnalysisResult): AIAnalysisResult {
  return {
    ...result,
    items: result.items.map((item) => ({
      ...item,
      id: createId('dish'),
      baseMacros: { ...item.baseMacros },
    })),
  };
}

function getCachedPhotoAnalysis(key: string): AIAnalysisResult | null {
  const cached = photoAnalysisCache.get(key);
  if (!cached) return null;
  // Refresh LRU recency
  photoAnalysisCache.delete(key);
  photoAnalysisCache.set(key, cached);
  return cloneAnalysisResult(cached);
}

function setCachedPhotoAnalysis(key: string, result: AIAnalysisResult): void {
  if (result.items.length === 0) return;
  if (photoAnalysisCache.has(key)) {
    photoAnalysisCache.delete(key);
  } else if (photoAnalysisCache.size >= PHOTO_CACHE_MAX_ENTRIES) {
    const oldestKey = photoAnalysisCache.keys().next().value;
    if (oldestKey !== undefined) {
      photoAnalysisCache.delete(oldestKey);
    }
  }
  photoAnalysisCache.set(key, cloneAnalysisResult(result));
}

// ==================== Helpers & Parsing ====================

function createId(prefix = 'ai'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function toSafeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d.-]/g, '');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toSafeOilLevel(value: unknown): CookingOilLevel {
  if (value === 'light' || value === 'normal' || value === 'heavy') {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    if (lower.includes('light') || lower.includes('少') || lower.includes('清')) return 'light';
    if (lower.includes('heavy') || lower.includes('重') || lower.includes('多')) return 'heavy';
  }
  return 'normal';
}

/**
 * Normalizes any raw English or Chinese category string returned by a VLM
 * into one of the canonical `FoodCategory` IDs.
 */
function normalizeFoodCategory(rawCategory: unknown, dishName = ''): FoodCategory {
  const raw = typeof rawCategory === 'string' ? rawCategory.trim().toLowerCase() : '';
  if (raw && VALID_FOOD_CATEGORIES.has(raw as FoodCategory)) {
    return raw as FoodCategory;
  }

  const probe = `${raw} ${dishName.toLowerCase()}`;

  if (/火锅|烧烤|烤肉|撸串|涮|毛肚|肥牛|肥羊|羊肉串|牛肉串|烤茄子|烤生蚝|hotpot|bbq|grill/.test(probe)) {
    return 'hotpot_bbq';
  }
  if (/酱料|油脂|油碟|蘸料|沙拉酱|油醋汁|千岛酱|蛋黄酱|芝麻酱|花生酱|橄榄油|黄油|老干妈|黑椒酱|芝士|奶酪|sauce|dressing|condiment|oil/.test(probe)) {
    return 'sauce_oil';
  }
  if (/烘焙|甜品|甜点|蛋糕|面包|可颂|贝果|欧包|吐司|法棍|蛋挞|提拉米苏|泡芙|甜甜圈|冰淇淋|双皮奶|红豆沙|月饼|汤圆|华夫饼|baking|dessert|bakery|pastry|cake/.test(probe)) {
    return 'baking_dessert';
  }
  if (/奶茶|咖啡|饮品|饮料|茶饮|美式|拿铁|乌龙茶|可乐|气泡水|果汁|椰子水|啤酒|红酒|伯牙绝弦|drink|beverage|coffee|tea|latte|juice/.test(probe)) {
    return 'drink';
  }
  if (/水果|鲜果|苹果|香蕉|蓝莓|草莓|西瓜|牛油果|橙子|葡萄|芒果|猕猴桃|火龙果|车厘子|桃|梨|柚|哈密瓜|榴莲|荔枝|fruit/.test(probe)) {
    return 'fruit';
  }
  if (/西餐|日料|日式|韩餐|韩式|泰餐|焗饭|意面|披萨|牛排|刺身|寿司|拉面|寿喜锅|波奇|拌饭|部队锅|冬阴功|western|japanese|korean|thai|italian|pasta|pizza|sushi|ramen/.test(probe)) {
    return 'western_jp_kr';
  }
  if (/早餐|早点|小笼包|生煎|包子|油条|肠粉|豆腐脑|豆花|胡辣汤|灌饼|煎饼|手抓饼|葱油饼|粢饭团|烧麦|锅贴|锅盔|肉夹馍|豆浆|白粥|小米粥|breakfast/.test(probe)) {
    return 'breakfast';
  }
  if (/面食|汤粉|拉面|拌面|热干面|米粉|刀削面|牛肉面|螺蛳粉|米线|馄饨|云吞|酸辣粉|麻辣烫|水饺|虾饺|排骨汤|牛肉羹|酸辣汤|罗宋汤|noodle|soup/.test(probe)) {
    return 'noodle_soup';
  }
  if (/快餐|轻食|汉堡|鸡腿堡|麦乐鸡|薯条|鸡肉卷|三明治|沙拉|凉皮|烤冷面|饭团|关东煮|fast.?food|burger|sandwich|salad/.test(probe)) {
    return 'fast_food';
  }
  if (/零食|坚果|薯片|饼干|蛋白棒|巧克力|魔芋爽|海苔|牛肉干|腰果|开心果|核桃|杏仁|巴旦木|爆米花|果干|snack|nut/.test(probe)) {
    return 'snack';
  }
  if (/主食|谷薯|米饭|糙米|杂粮|藜麦|红薯|紫薯|玉米|馒头|花卷|南瓜|山药|芋头|土豆泥|荞麦面|staple|grain|rice/.test(probe)) {
    return 'staple';
  }
  if (/蔬菜|菌菇|西兰花|黄瓜|生菜|番茄|西红柿|菠菜|菜心|海带|木耳|口蘑|金针菇|香菇|芦笋|秋葵|冬瓜|西葫芦|莲藕|空心菜|vegetable|veg/.test(probe)) {
    return 'vegetable';
  }
  if (/肉|蛋|海鲜|鱼|虾|鸡胸|鸡腿|牛肉|猪肉|培根|火腿|蟹柳|肉松|牛奶|酸奶|蛋白粉|豆干|金枪鱼|三文鱼|meat|seafood|egg|dairy|protein/.test(probe)) {
    return 'meat';
  }
  if (/家常|炒菜|中餐|川菜|湘菜|粤菜|菜|home.?dish|dish/.test(probe)) {
    return 'home_dish';
  }

  return 'home_dish';
}

function ensureImageDataUrl(input: string): string {
  const trimmed = input.trim();
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(trimmed) || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `data:image/jpeg;base64,${trimmed}`;
}

/**
 * Strips chain-of-thought reasoning blocks (`<think>...</think>`),
 * Zhipu grounding box wrappers (`<|begin_of_box|>...<|end_of_box|>`),
 * and `<answer>` tags before JSON extraction so `glm-4v-flash`, `glm-4.6v-flash`,
 * and `glm-4.1v-thinking-flash` outputs always parse cleanly.
 */
function stripReasoningWrappers(rawText: string): string {
  return rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|begin_of_box\|>\s*\[[\s\S]*?\]\s*<\|end_of_box\|>/gi, '')
    .replace(/<\|(?:begin|end)_of_box\|>/gi, '')
    .replace(/<\/?answer>/gi, '')
    .trim();
}

function tryParseJsonObject(candidate: string): RawAIResponse | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  // Attempt 1: strict JSON
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as RawAIResponse;
    }
  } catch {
    // Fall through to tolerant repair
  }

  // Attempt 2: strip trailing commas before `}` or `]`
  const withoutTrailingCommas = trimmed.replace(/,\s*([}\]])/g, '$1');
  try {
    const parsed = JSON.parse(withoutTrailingCommas) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as RawAIResponse;
    }
  } catch {
    // Fall through to deeper repair
  }

  // Attempt 3: strip JS line comments, quote unquoted ASCII property keys, sanitize NaN/undefined
  const repaired = withoutTrailingCommas
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3')
    .replace(/:\s*(?:NaN|undefined)\b/g, ': 0')
    .replace(/,\s*([}\]])/g, '$1');

  try {
    const parsed = JSON.parse(repaired) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as RawAIResponse;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Extracts a JSON object from LLM responses (handles <think> tags,
 * <|begin_of_box|> wrappers, ```json fences, trailing commas, and leading/trailing prose).
 */
function extractJsonObject(rawText: string): RawAIResponse {
  const withoutThink = stripReasoningWrappers(rawText);

  const direct = tryParseJsonObject(withoutThink);
  if (direct) return direct;

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let fenceMatch: RegExpExecArray | null;
  while ((fenceMatch = fenceRegex.exec(withoutThink)) !== null) {
    if (fenceMatch[1]) {
      const parsed = tryParseJsonObject(fenceMatch[1]);
      if (parsed) return parsed;
    }
  }

  // Balanced brace scan across all possible `{` start positions
  let searchFrom = 0;
  while (searchFrom < withoutThink.length) {
    const startIdx = withoutThink.indexOf('{', searchFrom);
    if (startIdx < 0) break;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = startIdx; i < withoutThink.length; i++) {
      const ch = withoutThink[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          const slice = withoutThink.slice(startIdx, i + 1);
          const parsed = tryParseJsonObject(slice);
          if (parsed) return parsed;
          break;
        }
      }
    }

    searchFrom = startIdx + 1;
  }

  throw new ZhipuRetryableModelError(
    'parse',
    '智谱 AI 返回结果无法解析为结构化营养数据，请稍后重试或换一张更清晰的食物照片'
  );
}

interface NormalizeDishOptions {
  skipDbAnchor?: boolean;
}

function normalizeRawDish(raw: RawAIDish, options: NormalizeDishOptions = {}): DishItem | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;

  const portionGrams = Math.max(1, Math.round(toSafeNumber(raw.portionGrams, 150)));
  const portionLabel =
    typeof raw.portionLabel === 'string' && raw.portionLabel.trim()
      ? raw.portionLabel.trim()
      : `${portionGrams}g`;

  const rawCal = Math.max(0, toSafeNumber(raw.calories, 0));
  const rawP = Math.max(0, toSafeNumber(raw.protein, 0));
  const rawC = Math.max(0, toSafeNumber(raw.carbs, 0));
  const rawF = Math.max(0, toSafeNumber(raw.fat, 0));
  const rawFiber = Math.max(0, toSafeNumber(raw.fiber, 0));

  const confidenceRaw = toSafeNumber(raw.confidence, 0.86);
  const confidence =
    confidenceRaw > 1
      ? Math.min(1, confidenceRaw / 100)
      : Math.min(1, Math.max(0.1, confidenceRaw));

  const rawNotes = typeof raw.notes === 'string' ? raw.notes.trim() : '';
  const englishName = typeof raw.englishName === 'string' ? raw.englishName.trim() : undefined;

  let category = normalizeFoodCategory(raw.category, name);
  const rawOil = toSafeOilLevel(raw.oilLevel);

  // Hybrid VLM + Authoritative Food DB Soft-Anchoring:
  // When AI's dish name strongly matches our 320+ authoritative DB (score >= 88, with modifier guard)
  // and AI's per-100g calories deviate >35% from DB (or AI returned 0 macros), anchor cleanly to DB.
  if (!options.skipDbAnchor) {
    const dbMatch = findBestFoodMatchWithScore(name, CHINESE_FOODS);
    if (dbMatch && dbMatch.score >= 88) {
      const dbFood = dbMatch.item;
      const dbKcalPer100g = dbFood.caloriesPer100g;
      const aiKcalPer100g = (rawCal / portionGrams) * 100;
      const missingMacros = rawP === 0 && rawC === 0 && rawF === 0 && dbKcalPer100g > 10;
      const kcalDeviation =
        dbKcalPer100g > 0
          ? Math.abs(aiKcalPer100g - dbKcalPer100g) / dbKcalPer100g
          : aiKcalPer100g > 15
            ? 1
            : 0;

      if (missingMacros || kcalDeviation > 0.35) {
        category = dbFood.category;
        const effectiveOil: CookingOilLevel = isOilAdjustableCategory(category) ? rawOil : 'normal';
        const anchoredFromDb = dishFromFoodDB(dbFood, portionGrams, portionLabel);
        const anchorNote = rawNotes
          ? `${rawNotes}（权威食库校准）`
          : `匹配「${dbFood.name}」（权威食库校准）`;

        return recalculateDishItem({
          ...anchoredFromDb,
          id: createId('dish'),
          name,
          englishName,
          category,
          portionLabel,
          oilLevel: effectiveOil,
          confidence: Math.round(confidence * 100) / 100,
          notes: anchorNote,
        });
      }
    }
  }

  const oilLevel: CookingOilLevel = isOilAdjustableCategory(category) ? rawOil : 'normal';

  // Atwater consistency check: if reported calories diverge >30% from P*4 + C*4 + F*9
  // (when macro energy > 15 kcal), reconcile cleanly to Math.round(macroCal).
  const macroCal = rawP * 4 + rawC * 4 + rawF * 9;
  let effectiveCal: number;
  if (rawCal <= 0) {
    effectiveCal = Math.round(macroCal);
  } else if (macroCal > 15 && Math.abs(rawCal - macroCal) / macroCal > 0.3) {
    effectiveCal = Math.round(macroCal);
  } else {
    effectiveCal = rawCal;
  }

  // Category-aware oil back-normalization matching `nutritionCalc.ts`
  const { baseCal, baseFat } = backNormalizeBaseMacrosForOil(
    category,
    oilLevel,
    portionGrams,
    effectiveCal,
    rawF
  );

  const dish: DishItem = {
    id: createId('dish'),
    name,
    englishName,
    category,
    portionGrams,
    baseGrams: portionGrams,
    portionLabel,
    multiplier: 1,
    oilLevel,
    baseMacros: {
      calories: Math.round(baseCal * 10) / 10,
      protein: Math.round(rawP * 10) / 10,
      carbs: Math.round(rawC * 10) / 10,
      fat: Math.round(baseFat * 10) / 10,
      fiber: Math.round(rawFiber * 10) / 10,
    },
    calories: Math.round(effectiveCal),
    protein: Math.round(rawP * 10) / 10,
    carbs: Math.round(rawC * 10) / 10,
    fat: Math.round(rawF * 10) / 10,
    fiber: Math.round(rawFiber * 10) / 10,
    confidence: Math.round(confidence * 100) / 100,
    notes: rawNotes || undefined,
  };

  return recalculateDishItem(dish);
}

function normalizeAnalysisResult(raw: RawAIResponse): AIAnalysisResult {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: DishItem[] = [];

  for (const entry of rawItems) {
    if (entry && typeof entry === 'object') {
      const normalized = normalizeRawDish(entry as RawAIDish);
      if (normalized) items.push(normalized);
    }
  }

  const totals = recalculateMealTotals(items);
  const parsedScore = toSafeNumber(raw.healthScore, 0);
  const healthScore =
    parsedScore >= 1 && parsedScore <= 10
      ? Math.round(parsedScore)
      : calculateHealthScore(
          {
            calories: totals.totalCalories,
            protein: totals.totalProtein,
            carbs: totals.totalCarbs,
            fat: totals.totalFat,
            fiber: totals.totalFiber,
          },
          items
        );

  const fallbackTitle =
    items.length === 0
      ? '未识别到明确食物'
      : items.length === 1
        ? items[0].name
        : `${items[0].name}等 ${items.length} 道菜`;

  const title =
    typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : fallbackTitle;

  const fallbackSummary =
    items.length === 0
      ? '未能从图片中识别到清晰的食物，请调整光线或角度重新拍摄，也可以直接用文字输入记录。'
      : `本餐约 ${totals.totalCalories} 千卡，蛋白质 ${totals.totalProtein}g，碳水 ${totals.totalCarbs}g，脂肪 ${totals.totalFat}g。`;

  const aiSummary =
    typeof raw.aiSummary === 'string' && raw.aiSummary.trim()
      ? raw.aiSummary.trim()
      : fallbackSummary;

  return {
    title,
    items,
    healthScore,
    aiSummary,
    providerUsed: 'zhipu',
    isDemoResult: false,
  };
}

// ==================== Built-in Zhipu GLM-4V-Flash Transport ====================

class ZhipuApiError extends Error {
  status: number;
  errorCode: string;
  rawDetail: string;

  constructor(message: string, status: number, errorCode: string, rawDetail: string) {
    super(message);
    this.name = 'ZhipuApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.rawDetail = rawDetail;
  }
}

class ZhipuRetryableModelError extends Error {
  reason: 'timeout' | 'empty' | 'parse';

  constructor(reason: 'timeout' | 'empty' | 'parse', message: string) {
    super(message);
    this.name = 'ZhipuRetryableModelError';
    this.reason = reason;
  }
}

function parseZhipuHttpError(status: number, bodyText: string, model: string): ZhipuApiError {
  let detail = '';
  let errorCode = '';
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { code?: string | number; message?: string };
      message?: string;
    };
    detail = parsed.error?.message || parsed.message || '';
    if (parsed.error?.code !== undefined) {
      errorCode = String(parsed.error.code);
    }
  } catch {
    detail = bodyText.slice(0, 140);
  }

  let message: string;
  if (status === 401 || status === 403 || errorCode === '1001' || errorCode === '1002') {
    message = `智谱 API Key 鉴权失败（HTTP ${status}）：请检查在「我的 → 智谱 AI 识图」填写的 API Key 是否完整有效。${detail ? `（${detail}）` : ''}`;
  } else if (
    status === 429 ||
    errorCode === '1302' ||
    errorCode === '1303' ||
    errorCode === '1305'
  ) {
    message = `智谱 ${model} 当前高峰期访问量过大或限流（HTTP ${status}${errorCode ? ` / ${errorCode}` : ''}），请等待几秒后重试。`;
  } else if (errorCode === '1113') {
    message = '智谱账户余额或额度状态异常（错误码 1113），请登录智谱开放平台查看账号状态。';
  } else if (status >= 500) {
    message = `智谱 AI 服务暂时繁忙（HTTP ${status}），请稍后重试。`;
  } else {
    message = `智谱 AI（${model}）请求失败（HTTP ${status}${errorCode ? ` / ${errorCode}` : ''}）${detail ? `：${detail}` : ''}`;
  }

  return new ZhipuApiError(message, status, errorCode, detail || bodyText.slice(0, 200));
}

function shouldRetryNextModel(err: unknown): boolean {
  // Always retry next fallback model on per-model timeout, empty text, or JSON parse failure
  if (err instanceof ZhipuRetryableModelError) {
    return true;
  }

  if (!(err instanceof ZhipuApiError)) return false;

  // Never retry auth or account-balance failures
  if (
    err.status === 401 ||
    err.status === 403 ||
    err.errorCode === '1001' ||
    err.errorCode === '1002' ||
    err.errorCode === '1113'
  ) {
    return false;
  }

  const combined = `${err.rawDetail} ${err.message}`;

  // 1. Model-not-found / unsupported errors
  if (
    (err.status === 400 || err.status === 404) &&
    (err.errorCode === '1211' ||
      /model|模型不存在|模型.*不支持|not\s*found|invalid.*model/i.test(combined))
  ) {
    return true;
  }

  // 2. Peak-hour congestion, rate limits, or temporary server overload
  if (
    err.status === 429 ||
    err.status === 500 ||
    err.status === 502 ||
    err.status === 503 ||
    err.status === 504 ||
    err.errorCode === '1302' ||
    err.errorCode === '1303' ||
    err.errorCode === '1305' ||
    /访问量过大|繁忙|限流|rate\s*limit|too\s*many\s*requests|overloaded/i.test(combined)
  ) {
    return true;
  }

  return false;
}

function getModelTimeoutMs(model: string, overrideMs?: number): number {
  if (overrideMs !== undefined) return overrideMs;
  return model.includes('thinking') ? 28000 : 20000;
}

async function performZhipuFetch(
  apiKey: string,
  model: string,
  body: unknown,
  proxyUrl?: string,
  timeoutMs = 20000
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };

  const trimmedProxy = proxyUrl?.trim();

  try {
    const response = trimmedProxy
      ? await fetch(trimmedProxy, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetUrl: ZHIPU_ENDPOINT,
            method: 'POST',
            headers,
            body,
          }),
          signal: controller.signal,
        })
      : await fetch(ZHIPU_ENDPOINT, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

    const rawText = await response.text();
    if (!response.ok) {
      throw parseZhipuHttpError(response.status, rawText, model);
    }

    try {
      return JSON.parse(rawText) as unknown;
    } catch {
      throw new ZhipuRetryableModelError(
        'parse',
        '智谱接口返回了非 JSON 响应，请检查网络连接后重试'
      );
    }
  } catch (err) {
    if (err instanceof ZhipuApiError || err instanceof ZhipuRetryableModelError) {
      throw err;
    }
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        throw new ZhipuRetryableModelError(
          'timeout',
          '智谱 AI 识别超时，请检查网络连接或换一张清晰度适中的照片重试'
        );
      }
      if (
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed')
      ) {
        throw new Error('无法连接到智谱 AI 服务（open.bigmodel.cn），请检查当前网络连接是否畅通');
      }
      throw err;
    }
    throw new Error('未知网络错误，请稍后重试');
  } finally {
    clearTimeout(timer);
  }
}

interface ZhipuCallOptions {
  timeoutMs?: number;
  maxTokens?: number;
  parseJson?: boolean;
  validateJson?: (parsed: RawAIResponse) => boolean;
}

interface ZhipuCallResult {
  text: string;
  parsed?: RawAIResponse;
  modelUsed: string;
}

/**
 * Calls built-in Zhipu vision models with deterministic decoding (`do_sample: false`)
 * and automatic failover across `ZHIPU_FALLBACK_MODELS`
 * (`glm-4v-flash` -> `glm-4.6v-flash` -> `glm-4.1v-thinking-flash`).
 *
 * JSON extraction & schema validation happen INSIDE the failover loop so timeouts,
 * HTTP 429/5xx/1211/1305, empty responses, or unparseable JSON on model A
 * transparently retry on the next fallback model.
 *
 * IMPORTANT: Combines instructions & user text into a single `role: 'user'` message
 * without `role: 'system'` and without `response_format` for strict Zhipu API compatibility.
 */
async function callZhipuGLM(
  config: AIConfig,
  systemPrompt: string,
  userText: string,
  imageDataUrl?: string,
  options: ZhipuCallOptions = {}
): Promise<ZhipuCallResult> {
  const apiKey = getEffectiveApiKey(config);
  if (!apiKey) {
    throw new Error(MISSING_KEY_ERROR);
  }

  const { timeoutMs, maxTokens = 1024, parseJson = true, validateJson } = options;
  const combinedPrompt = `${systemPrompt}\n\n${userText}`;

  const userContent: unknown = imageDataUrl
    ? [
        { type: 'image_url', image_url: { url: ensureImageDataUrl(imageDataUrl) } },
        { type: 'text', text: combinedPrompt },
      ]
    : combinedPrompt;

  let lastError: unknown;

  for (let i = 0; i < ZHIPU_FALLBACK_MODELS.length; i++) {
    const model = ZHIPU_FALLBACK_MODELS[i];
    const perModelTimeout = getModelTimeoutMs(model, timeoutMs);

    const payload: Record<string, unknown> = {
      model,
      do_sample: false,
      temperature: 0.01,
      top_p: 0.1,
      max_tokens: maxTokens,
      messages: [
        {
          role: 'user',
          content: userContent,
        },
      ],
    };

    // Disable verbose reasoning ONLY on glm-4.6v-flash (omit on glm-4v-flash & thinking models)
    if (model === 'glm-4.6v-flash') {
      payload.thinking = { type: 'disabled' };
    }

    try {
      const data = (await performZhipuFetch(
        apiKey,
        model,
        payload,
        config.proxyUrl,
        perModelTimeout
      )) as {
        choices?: Array<{
          message?: {
            content?: string | Array<{ type?: string; text?: string }>;
            reasoning_content?: string;
          };
        }>;
      };

      const message = data.choices?.[0]?.message;
      const rawContent = message?.content;
      let text = '';
      if (typeof rawContent === 'string') {
        text = rawContent.trim();
      } else if (Array.isArray(rawContent)) {
        text = rawContent
          .map((part) => part.text ?? '')
          .join('\n')
          .trim();
      }

      if (!text && typeof message?.reasoning_content === 'string') {
        text = message.reasoning_content.trim();
      }

      if (!text) {
        throw new ZhipuRetryableModelError(
          'empty',
          `智谱 ${model} 返回内容为空，请重新拍摄一张清晰的食物照片重试`
        );
      }

      if (parseJson) {
        const parsed = extractJsonObject(text);
        if (validateJson && !validateJson(parsed)) {
          throw new ZhipuRetryableModelError(
            'parse',
            `智谱 ${model} 返回的营养数据缺少关键字段，正在切换备用模型重试`
          );
        }
        return { text, parsed, modelUsed: model };
      }

      return { text, modelUsed: model };
    } catch (err) {
      lastError = err;
      const hasNextCandidate = i < ZHIPU_FALLBACK_MODELS.length - 1;
      if (hasNextCandidate && shouldRetryNextModel(err)) {
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('智谱免费视觉模型调用失败，请稍后重试');
}

// ==================== Offline Local Chinese Natural-Language Meal Parser ====================

interface ParsedQuantity {
  multiplier: number;
  explicitGrams?: number;
  unitHint?: string;
  oilOverride?: CookingOilLevel;
  cleanedSegment: string;
}

const CN_NUMBER_MAP: Record<string, number> = {
  半: 0.5,
  一: 1,
  二: 2,
  两: 2,
  俩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function parseChineseSegmentQuantity(segment: string): ParsedQuantity {
  let working = segment.trim();
  let multiplier = 1;
  let explicitGrams: number | undefined;
  let unitHint: string | undefined;
  let oilOverride: CookingOilLevel | undefined;

  // Detect cooking oil keywords (exclude Sichuan heavy-oil "水煮牛肉/水煮鱼/水煮肉片" and "水煮蛋")
  if (/(?:重油|偏油|多油|红油|油炸|爆炒|干锅)/.test(working)) {
    oilOverride = 'heavy';
  } else if (/(?:少油|清淡|去油|白灼|清蒸|水煮(?!牛肉|鱼|肉片|蛋))/.test(working)) {
    oilOverride = 'light';
  }

  // Strip common filler verbs
  working = working.replace(
    /^(?:今天|刚才|刚刚|早上|中午|晚上|早餐|午餐|晚餐|加餐|夜宵|我)?(?:吃了|喝了|吃|喝|点了一份|点了|来一份|来个|配了|加了|还有|外加)+/g,
    ''
  );

  // Explicit gram/ml weight (e.g. 200g, 150克, 500ml, 300毫升)
  const gramMatch = /(\d+(?:\.\d+)?)\s*(g|克|ml|毫升)/i.exec(working);
  if (gramMatch) {
    explicitGrams = Math.max(5, Math.round(parseFloat(gramMatch[1])));
    working = working.replace(gramMatch[0], ' ');
  }

  // Chinese traditional weight units: 半斤 / 一斤 / 二两
  const jinMatch = /(半|[一二两三四五\d.]+)\s*(斤|两)/.exec(working);
  if (jinMatch && !explicitGrams) {
    const numRaw = jinMatch[1];
    const num = CN_NUMBER_MAP[numRaw] ?? (parseFloat(numRaw) || 1);
    explicitGrams = Math.round(num * (jinMatch[2] === '斤' ? 500 : 50));
    working = working.replace(jinMatch[0], ' ');
  }

  // Fractional phrases like "大半碗", "一小碗", "一大杯"
  const adjUnitMatch = /(大半|一小|一大|半个|半碗|半份|半杯|半盘|半根)/.exec(working);
  if (adjUnitMatch && !explicitGrams) {
    const phrase = adjUnitMatch[1];
    if (phrase === '大半') multiplier = 0.75;
    else if (phrase === '一小') multiplier = 0.7;
    else if (phrase === '一大') multiplier = 1.35;
    else multiplier = 0.5;
    unitHint = phrase.slice(-1);
    working = working.replace(phrase, ' ');
  } else if (!explicitGrams) {
    // Numeric or Chinese numeral + unit (e.g., "两碗", "2个", "1.5份", "一杯")
    const qtyUnitMatch =
      /(\d+(?:\.\d+)?|[半一二两俩三四五六七八九十])\s*(碗|盘|份|个|只|颗|块|片|根|杯|瓶|听|盒|袋|包|串|套|张|勺|把)/.exec(
        working
      );
    if (qtyUnitMatch) {
      const rawNum = qtyUnitMatch[1];
      const parsed = CN_NUMBER_MAP[rawNum] ?? parseFloat(rawNum);
      if (Number.isFinite(parsed) && parsed > 0) {
        multiplier = parsed;
      }
      unitHint = qtyUnitMatch[2];
      working = working.replace(qtyUnitMatch[0], ' ');
    }
  }

  const cleanedSegment = working
    .replace(/少油|清淡|重油|多油|左右|大概|约/g, '')
    .replace(/[()（）]/g, '')
    .trim();

  return {
    multiplier,
    explicitGrams,
    unitHint,
    oilOverride,
    cleanedSegment,
  };
}

const MAJOR_DISH_MODIFIER_REGEX =
  /(盖饭|盖浇饭|炒饭|焗饭|拌面|汤面|拉面|汉堡|披萨|三明治|沙拉|卷饼|火锅|汤|粥)/;

const COOKING_METHOD_CONFLICTS: Array<[RegExp, RegExp]> = [
  [/油炸|酥炸|脆皮|炸(?!酱)/, /白切|白斩|清蒸|水煮|白灼|生|刺身|蒸/],
  [/红烧|糖醋|干锅|麻辣|油浸|沙拉拌|蛋黄酱/, /白切|清蒸|水煮|水浸|低脂|无酱/],
  [/全糖|标准糖|黑糖|奶盖|芝士/, /无糖|0糖|零糖|不另外加糖/],
  [/无糖|0糖|零糖|不另外加糖/, /全糖|标准糖|含糖|黑糖/],
  [/奶油|芝士|黄油|油炸/, /清蒸|白灼|水煮|无油/],
];

function hasDishModifierMismatch(query: string, candidateName: string, candidateBaseName: string): boolean {
  const qMatch = MAJOR_DISH_MODIFIER_REGEX.exec(query);
  if (qMatch && !candidateName.includes(qMatch[1])) {
    return true;
  }
  const cMatch = MAJOR_DISH_MODIFIER_REGEX.exec(candidateBaseName);
  if (cMatch && !query.includes(cMatch[1])) {
    return true;
  }

  for (const [patternA, patternB] of COOKING_METHOD_CONFLICTS) {
    if (patternA.test(query) && patternB.test(candidateName)) {
      return true;
    }
  }
  return false;
}

function findBestFoodMatchWithScore(
  query: string,
  foodDb: FoodDBItem[]
): { item: FoodDBItem; score: number } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  let bestItem: FoodDBItem | null = null;
  let bestScore = 0;

  for (const food of foodDb) {
    const nameLower = food.name.toLowerCase();
    const baseName = nameLower.replace(/[（(][^）)]*[）)]/g, '').trim();
    const slashParts = baseName
      .split(/\s*\/\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    const modifierMismatch = hasDishModifierMismatch(q, nameLower, baseName);
    let score = 0;

    if (nameLower === q || (baseName === q && !modifierMismatch)) {
      score = 120;
    } else if (!modifierMismatch && slashParts.some((part) => part === q)) {
      score = 115;
    } else if (!modifierMismatch && food.aliases.some((a) => a.toLowerCase() === q)) {
      score = 110;
    } else if (nameLower.includes(q) && q.length >= 2) {
      if (modifierMismatch) {
        score = Math.min(76, 70 - Math.abs(baseName.length - q.length) * 2);
      } else {
        score = 88 - Math.abs(baseName.length - q.length) * 3;
      }
    } else if (q.includes(baseName) && baseName.length >= 2) {
      if (modifierMismatch) {
        score = Math.min(76, 66 + baseName.length * 2);
      } else if (baseName.length / q.length >= 0.6) {
        score = 84 + Math.min(12, baseName.length * 2);
      } else {
        score = 76 + Math.min(8, baseName.length * 2);
      }
    } else {
      for (const alias of food.aliases) {
        const al = alias.toLowerCase();
        if (al.length >= 2 && (q.includes(al) || al.includes(q))) {
          const ratio = Math.min(al.length, q.length) / Math.max(al.length, q.length);
          const aliasScore =
            !modifierMismatch && al.length >= 3 && ratio >= 0.72
              ? 88
              : Math.min(82, 70 + Math.min(al.length, q.length) * 2);
          score = Math.max(score, aliasScore);
        }
      }
    }

    if (score === 0 && q.length >= 2) {
      let overlap = 0;
      for (const ch of q) {
        if (baseName.includes(ch)) overlap += 1;
      }
      const ratio = overlap / Math.max(q.length, baseName.length);
      if (overlap >= 2 && ratio >= 0.45) {
        score = Math.round(ratio * 60);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = food;
    }
  }

  return bestItem && bestScore >= 32 ? { item: bestItem, score: bestScore } : null;
}

function findBestFoodMatch(query: string, foodDb: FoodDBItem[]): FoodDBItem | null {
  const match = findBestFoodMatchWithScore(query, foodDb);
  return match ? match.item : null;
}

function parseMealLocallyFromText(text: string, foodDb: FoodDBItem[]): AIAnalysisResult {
  const normalized = text.trim();
  const segments = normalized
    .split(/[，,、；;\n+]+|\s*(?:还有|以及|外加|再加|加上|配一杯|配一碗|配|和|加)\s*/g)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: DishItem[] = [];

  for (const seg of segments) {
    const parsed = parseChineseSegmentQuantity(seg);
    const searchKey = parsed.cleanedSegment || seg;
    const matchedFood = findBestFoodMatch(searchKey, foodDb);

    if (matchedFood) {
      let baseGrams = matchedFood.defaultPortion.grams;
      let label = matchedFood.defaultPortion.label;

      if (parsed.explicitGrams) {
        baseGrams = parsed.explicitGrams;
        label = `${parsed.explicitGrams}g`;
      } else if (parsed.unitHint) {
        const unitMatch = matchedFood.portions.find((p) => p.label.includes(parsed.unitHint!));
        if (unitMatch) {
          baseGrams = unitMatch.grams;
          label = unitMatch.label;
        }
      }

      let dish = dishFromFoodDB(matchedFood, baseGrams, label);
      const effectiveMultiplier = parsed.explicitGrams ? 1 : parsed.multiplier;
      const effectiveOil = isOilAdjustableCategory(dish.category)
        ? (parsed.oilOverride ?? dish.oilLevel)
        : 'normal';
      dish = recalculateDishItem({
        ...dish,
        multiplier: effectiveMultiplier,
        oilLevel: effectiveOil,
        confidence: 0.9,
        notes: '内置权威食库本地解析',
      });
      items.push(dish);
    } else if (searchKey.length >= 1) {
      const estGrams = parsed.explicitGrams ?? Math.round(150 * parsed.multiplier);
      const estCal = Math.round(estGrams * 1.45);
      const estP = Math.round(estGrams * 0.08 * 10) / 10;
      const estC = Math.round(estGrams * 0.16 * 10) / 10;
      const estF = Math.round(estGrams * 0.055 * 10) / 10;

      const draft: DishItem = {
        id: createId('txt'),
        name: searchKey.slice(0, 18),
        category: normalizeFoodCategory('', searchKey),
        portionGrams: estGrams,
        baseGrams: estGrams,
        portionLabel: parsed.explicitGrams ? `${estGrams}g` : `约 ${estGrams}g`,
        multiplier: 1,
        oilLevel: parsed.oilOverride ?? 'normal',
        baseMacros: {
          calories: estCal,
          protein: estP,
          carbs: estC,
          fat: estF,
          fiber: 1.5,
        },
        calories: estCal,
        protein: estP,
        carbs: estC,
        fat: estF,
        fiber: 1.5,
        confidence: 0.65,
        notes: '未命中食库，按常规菜品估算（可点分量或换食材微调）',
      };
      items.push(recalculateDishItem(draft));
    }
  }

  const totals = recalculateMealTotals(items);
  const healthScore = calculateHealthScore(
    {
      calories: totals.totalCalories,
      protein: totals.totalProtein,
      carbs: totals.totalCarbs,
      fat: totals.totalFat,
      fiber: totals.totalFiber,
    },
    items
  );

  const title =
    items.length === 0
      ? '待补充餐食'
      : items.length === 1
        ? items[0].name
        : `${items[0].name} + ${items[1].name}${items.length > 2 ? ` 等${items.length}项` : ''}`;

  return {
    title,
    items,
    healthScore,
    aiSummary:
      items.length > 0
        ? `已通过内置权威食库本地解析 ${items.length} 项食物，共约 ${totals.totalCalories} 千卡（蛋白质 ${totals.totalProtein}g）。您可以随时微调分量或换食材。`
        : '未能从文字中提取到具体食物，请尝试输入如“一碗白米饭、半份番茄炒蛋、一杯冰美式”。',
    providerUsed: 'zhipu',
    isDemoResult: false,
  };
}

// ==================== Public Exported AI Vision Functions ====================

/**
 * Analyzes a meal photo using built-in Zhipu GLM-4V-Flash (with 3-model failover,
 * deterministic decoding, authoritative DB soft-anchoring, and session image-fingerprint caching).
 * Requires a valid Zhipu API key (never returns fake demo meals).
 */
export async function analyzeMealPhoto(
  imageDataUrl: string,
  config: AIConfig,
  hint?: string
): Promise<AIAnalysisResult> {
  if (!getEffectiveApiKey(config)) {
    throw new Error(MISSING_KEY_ERROR);
  }

  const cacheKey = buildPhotoCacheKey(imageDataUrl, hint);
  const cached = getCachedPhotoAnalysis(cacheKey);
  if (cached) {
    return cached;
  }

  const userPrompt = hint?.trim()
    ? `请识别这张餐食照片中的所有食物并估算热量和营养成分。用户补充说明：「${hint.trim()}」。仅输出 JSON。`
    : '请识别这张餐食照片中的所有食物并估算热量和营养成分，按常见餐具和分量判断克重、分类与用油量。仅输出 JSON。';

  const { parsed } = await callZhipuGLM(config, VISION_SYSTEM_PROMPT, userPrompt, imageDataUrl, {
    parseJson: true,
    validateJson: (obj) => Array.isArray(obj.items),
  });

  const normalized = normalizeAnalysisResult(parsed!);
  setCachedPhotoAnalysis(cacheKey, normalized);
  return cloneAnalysisResult(normalized);
}

/**
 * Refines an existing meal analysis using natural-language user correction
 * via built-in Zhipu GLM-4V-Flash (with automatic 3-model fallback).
 */
export async function refineMealAnalysis(
  current: AIAnalysisResult,
  userCorrection: string,
  imageDataUrl: string | undefined,
  config: AIConfig
): Promise<AIAnalysisResult> {
  const trimmed = userCorrection.trim();
  if (!trimmed) {
    return current;
  }

  if (!getEffectiveApiKey(config)) {
    throw new Error(MISSING_KEY_ERROR);
  }

  const currentCompact = {
    title: current.title,
    items: current.items.map((i) => ({
      name: i.name,
      category: i.category,
      portionGrams: i.portionGrams,
      portionLabel: i.portionLabel,
      oilLevel: i.oilLevel,
      calories: i.calories,
      protein: i.protein,
      carbs: i.carbs,
      fat: i.fat,
      fiber: i.fiber ?? 0,
    })),
    healthScore: current.healthScore,
  };

  const userPrompt = `当前识别结果 JSON：\n${JSON.stringify(currentCompact, null, 2)}\n\n用户的修正说明：「${trimmed}」\n\n请根据用户的修正说明重新计算并输出更新后的完整 JSON。`;

  const { parsed } = await callZhipuGLM(
    config,
    REFINE_SYSTEM_PROMPT,
    userPrompt,
    imageDataUrl,
    {
      parseJson: true,
      validateJson: (obj) => Array.isArray(obj.items),
    }
  );
  return normalizeAnalysisResult(parsed!);
}

/**
 * Parses a natural-language Chinese meal description into structured dishes.
 * Uses built-in Zhipu GLM-4V-Flash when an API key is configured, and gracefully
 * falls back to the local 320+ Chinese food parser offline when no key is set.
 */
export async function parseMealFromText(
  text: string,
  config: AIConfig,
  foodDb: FoodDBItem[] = CHINESE_FOODS
): Promise<AIAnalysisResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('请输入您吃过的食物描述，例如“一碗白米饭、半份番茄炒蛋、一杯冰美式”');
  }

  if (!getEffectiveApiKey(config)) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return parseMealLocallyFromText(trimmed, foodDb.length > 0 ? foodDb : CHINESE_FOODS);
  }

  const userPrompt = `用户餐食描述：「${trimmed}」\n请拆分为各道菜品并估算分量、分类、热量与宏量营养素。仅输出 JSON。`;

  const { parsed } = await callZhipuGLM(config, TEXT_PARSE_SYSTEM_PROMPT, userPrompt, undefined, {
    parseJson: true,
    validateJson: (obj) => Array.isArray(obj.items),
  });
  return normalizeAnalysisResult(parsed!);
}

/**
 * Looks up accurate nutrition for a single user-edited dish name at an exact gram
 * weight and cooking oil level.
 *
 * 1. First checks for a strong match (`score >= 85`) in `CHINESE_FOODS` and returns
 *    an instant, zero-latency `DishItem` scaled to `portionGrams` and `oilLevel`.
 * 2. Otherwise queries Zhipu with deterministic decoding (`do_sample: false`) and
 *    3-model failover to compute accurate calories & macros for that exact dish.
 */
export async function lookupSingleDishNutrition(
  dishName: string,
  portionGrams: number,
  oilLevel: CookingOilLevel,
  config: AIConfig
): Promise<DishItem> {
  const trimmedName = dishName.trim();
  if (!trimmedName) {
    throw new Error('请输入需要重算热量的菜品或食材名称');
  }

  const safeGrams = Math.max(
    1,
    Math.round(Number.isFinite(portionGrams) && portionGrams > 0 ? portionGrams : 100)
  );
  const safeOil = toSafeOilLevel(oilLevel);

  // 1. Instant local DB lookup on exact / strong match (score >= 85)
  const localMatch = findBestFoodMatchWithScore(trimmedName, CHINESE_FOODS);
  if (localMatch && localMatch.score >= 85) {
    const dbDish = dishFromFoodDB(localMatch.item, safeGrams, `${safeGrams}g`);
    const effectiveOil = isOilAdjustableCategory(dbDish.category) ? safeOil : 'normal';
    return recalculateDishItem({
      ...dbDish,
      name: trimmedName,
      oilLevel: effectiveOil,
      confidence: 0.95,
      notes: `食库「${localMatch.item.name}」按 ${safeGrams}g 精准重算`,
    });
  }

  // 2. Deterministic AI text lookup with full 3-model failover
  if (!getEffectiveApiKey(config)) {
    throw new Error(MISSING_KEY_ERROR);
  }

  const oilLabel = OIL_LEVEL_LABELS[safeOil] ?? '正常家常';
  const userPrompt = `请计算以下单个食物的准确营养成分：
- 菜品/食材名称：${trimmedName}
- 实际份量克重：${safeGrams}g
- 烹调用油程度：${safeOil}（${oilLabel}）

请严格按 ${safeGrams}g 的实际总营养输出单个 JSON 对象。`;

  const { parsed } = await callZhipuGLM(
    config,
    SINGLE_DISH_SYSTEM_PROMPT,
    userPrompt,
    undefined,
    {
      maxTokens: 512,
      parseJson: true,
      validateJson: (obj) => {
        if (Array.isArray(obj.items) && obj.items.length > 0) {
          return typeof obj.items[0] === 'object' && obj.items[0] !== null;
        }
        return (
          typeof obj.name === 'string' ||
          obj.calories !== undefined ||
          obj.protein !== undefined
        );
      },
    }
  );

  const rawCandidate: RawAIDish =
    Array.isArray(parsed?.items) && parsed.items.length > 0 && typeof parsed.items[0] === 'object'
      ? (parsed.items[0] as RawAIDish)
      : (parsed as RawAIDish);

  const normalized = normalizeRawDish(
    {
      ...rawCandidate,
      name: trimmedName,
      portionGrams: safeGrams,
      portionLabel:
        typeof rawCandidate.portionLabel === 'string' && rawCandidate.portionLabel.trim()
          ? rawCandidate.portionLabel.trim()
          : `${safeGrams}g`,
      oilLevel: safeOil,
    },
    { skipDbAnchor: true }
  );

  if (!normalized) {
    throw new Error('未能计算出该食物的有效营养数据，请尝试输入更具体的菜品名称');
  }

  return normalized;
}

/**
 * Tests connectivity and API credentials for built-in Zhipu GLM-4V-Flash
 * (with automatic fallback across ZHIPU_FALLBACK_MODELS).
 */
export async function testAIConnection(
  config: AIConfig
): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  if (!getEffectiveApiKey(config)) {
    return {
      ok: false,
      message: MISSING_KEY_ERROR,
      latencyMs: 0,
    };
  }

  const start = performance.now();
  try {
    const { modelUsed } = await callZhipuGLM(
      config,
      'You are a connectivity test endpoint. Reply strictly with {"status":"ok"}.',
      'Reply {"status":"ok"}',
      undefined,
      {
        timeoutMs: 15000,
        maxTokens: 64,
        parseJson: false,
      }
    );
    const latencyMs = Math.round(performance.now() - start);
    return {
      ok: true,
      message: `智谱 ${modelUsed} 连接成功！响应耗时 ${latencyMs}ms`,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const message = err instanceof Error ? err.message : '连接测试失败，请检查智谱 API Key';
    return {
      ok: false,
      message,
      latencyMs,
    };
  }
}
