import { CHINESE_FOODS } from '../data/chineseFoods';
import type {
  AIAnalysisResult,
  AIConfig,
  CookingOilLevel,
  DishItem,
  FoodDBItem,
} from '../types';
import {
  calculateHealthScore,
  dishFromFoodDB,
  getEffectiveApiKey,
  recalculateDishItem,
  recalculateMealTotals,
  ZHIPU_DEFAULT_BASE_URL,
  ZHIPU_FALLBACK_MODELS,
} from './nutritionCalc';

const MISSING_KEY_ERROR =
  '尚未填写智谱免费 API Key，请前往「我的 → 智谱 AI 识图」粘贴后即可拍照识别';

const ZHIPU_ENDPOINT = `${ZHIPU_DEFAULT_BASE_URL.replace(/\/+$/, '')}/chat/completions`;

const VISION_SYSTEM_PROMPT = `你是「食刻 CalSnap」的专业中餐与全球饮食视觉营养师。
请仔细识别照片中的**所有独立菜品、主食、饮品和配菜**（尤其擅长中餐多人合菜、外卖盒饭、面粉汤锅、轻食沙拉、奶茶咖啡），并估算用户眼前实际食用的分量与营养成分。

你必须**仅输出一个合法的 JSON 对象**（不要输出 Markdown 代码块标记，不要附加任何解释性文字），严格遵循以下结构：
{
  "title": "本餐简短中文标题（例如：宫保鸡丁配白米饭）",
  "items": [
    {
      "name": "中文标准菜名（例如：宫保鸡丁）",
      "englishName": "English name (optional)",
      "category": "staple | home_dish | noodle_soup | meat | vegetable | drink | fruit | snack | fast_food",
      "portionGrams": 160,
      "portionLabel": "中式日常分量描述（例如：1小份 / 1碗 / 半盘 / 1杯）",
      "oilLevel": "light | normal | heavy",
      "calories": 280,
      "protein": 22.5,
      "carbs": 14.0,
      "fat": 15.0,
      "fiber": 1.8,
      "confidence": 0.9,
      "notes": "简短识别依据（如：中式炒菜含花生与烹调油）"
    }
  ],
  "healthScore": 7,
  "aiSummary": "一句温暖鼓励且实用的中文营养点评（35-65字，指出亮点并给出一句轻量化搭配建议）"
}

重要规则：
1. 若照片有多个菜（如一碗米饭 + 两个炒菜 + 一杯饮品），必须拆分为多个独立 item，不要合并成一项。
2. 中餐炒菜、川湘菜、麻辣烫、盖浇饭请结合表面油光合理评估隐形烹调油，并标注准确的 oilLevel（light=清蒸水煮少油, normal=常规家常炒菜, heavy=重油红油外卖油炸）。
3. calories / protein / carbs / fat / fiber 必须为该份 portionGrams 对应的**实际份量总值**（不是每100g的值），数值为非负数字。
4. healthScore 为 1-10 的整数。
5. 如果照片中完全没有食物，items 返回空数组，并在 aiSummary 友好提示用户重新拍摄清晰的餐食照片。`;

const TEXT_PARSE_SYSTEM_PROMPT = `你是「食刻 CalSnap」的中文自然语言饮食记录营养师。
根据用户的中文餐食描述，拆分为每道独立食物，估算中式常见分量（如 1碗米饭=150g、半份=80-100g、1个鸡蛋=50g、1杯奶茶=500ml），并计算准确的热量与三大营养素。

必须**仅输出合法 JSON**（不要输出 Markdown 代码块，不要附加多余文字），格式如下：
{
  "title": "简短中文餐食标题",
  "items": [
    {
      "name": "中文菜名",
      "category": "staple | home_dish | noodle_soup | meat | vegetable | drink | fruit | snack | fast_food",
      "portionGrams": 150,
      "portionLabel": "1碗",
      "oilLevel": "light | normal | heavy",
      "calories": 174,
      "protein": 3.9,
      "carbs": 38.9,
      "fat": 0.5,
      "fiber": 0.5,
      "confidence": 0.9,
      "notes": "按常见分量估算"
    }
  ],
  "healthScore": 8,
  "aiSummary": "一句温暖实用的中文营养点评（30-60字）"
}`;

const REFINE_SYSTEM_PROMPT = `你是「食刻 CalSnap」的营养修正助手。
用户刚刚对已识别的餐食提出了文字修正意见（例如修改分量、增减菜品、替换食材、调整油量、修改做法或糖度）。
请结合“当前识别结果 JSON”和“用户修正说明”（以及原图，如有），返回修正后的完整 JSON 对象。

必须**仅输出合法 JSON**，保持相同的 schema：
{
  "title": "更新后的中文餐食标题",
  "items": [ ...更新后的菜品数组... ],
  "healthScore": 8,
  "aiSummary": "一句更新后的中文营养点评（30-60字）"
}`;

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
}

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
 * and `<answer>` tags before JSON extraction so `glm-4.6v-flash` and
 * `glm-4.1v-thinking-flash` outputs always parse cleanly.
 */
function stripReasoningWrappers(rawText: string): string {
  return rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|begin_of_box\|>\s*\[[\s\S]*?\]\s*<\|end_of_box\|>/gi, '')
    .replace(/<\|(?:begin|end)_of_box\|>/gi, '')
    .replace(/<\/?answer>/gi, '')
    .trim();
}

/**
 * Extracts a JSON object from LLM responses (handles <think> tags,
 * <|begin_of_box|> wrappers, ```json fences, and leading/trailing prose).
 */
function extractJsonObject(rawText: string): RawAIResponse {
  const withoutThink = stripReasoningWrappers(rawText);

  try {
    const direct = JSON.parse(withoutThink) as unknown;
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as RawAIResponse;
    }
  } catch {
    // Fall through to fence/brace extraction
  }

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(withoutThink);
  if (fenceMatch?.[1]) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim()) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as RawAIResponse;
      }
    } catch {
      // Continue to balanced brace scan
    }
  }

  const startIdx = withoutThink.indexOf('{');
  if (startIdx >= 0) {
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
          try {
            const parsed = JSON.parse(slice) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              return parsed as RawAIResponse;
            }
          } catch {
            // Keep scanning
          }
        }
      }
    }
  }

  throw new Error('智谱 AI 返回结果无法解析为结构化营养数据，请稍后重试或换一张更清晰的食物照片');
}

function normalizeRawDish(raw: RawAIDish): DishItem | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;

  const portionGrams = Math.max(5, Math.round(toSafeNumber(raw.portionGrams, 150)));
  const portionLabel =
    typeof raw.portionLabel === 'string' && raw.portionLabel.trim()
      ? raw.portionLabel.trim()
      : `${portionGrams}g`;
  const oilLevel = toSafeOilLevel(raw.oilLevel);

  const rawCal = Math.max(0, toSafeNumber(raw.calories, 0));
  const rawP = Math.max(0, toSafeNumber(raw.protein, 0));
  const rawC = Math.max(0, toSafeNumber(raw.carbs, 0));
  const rawF = Math.max(0, toSafeNumber(raw.fat, 0));
  const rawFiber = Math.max(0, toSafeNumber(raw.fiber, 0));

  const effectiveCal = rawCal > 0 ? rawCal : Math.round(rawP * 4 + rawC * 4 + rawF * 9);

  // Back-normalize baseMacros against oilLevel so initial display equals AI's estimate
  // while toggling oilLevel afterwards produces smooth deterministic deltas
  const portionRatio = portionGrams / 150;
  let baseCal = effectiveCal;
  let baseFat = rawF;

  if (oilLevel === 'heavy') {
    const extraFat = 6 * portionRatio;
    const extraCal = 54 * portionRatio;
    if (rawF >= extraFat + 0.5 && effectiveCal >= extraCal + 10) {
      baseFat = rawF - extraFat;
      baseCal = effectiveCal - extraCal;
    }
  } else if (oilLevel === 'light' && rawF > 0) {
    const maxCap = (35 / 9) * portionRatio;
    const restoredFat = Math.min(rawF / 0.85 - rawF, maxCap);
    baseFat = rawF + restoredFat;
    baseCal = effectiveCal + restoredFat * 9;
  }

  const confidenceRaw = toSafeNumber(raw.confidence, 0.86);
  const confidence =
    confidenceRaw > 1
      ? Math.min(1, confidenceRaw / 100)
      : Math.min(1, Math.max(0.1, confidenceRaw));

  const dish: DishItem = {
    id: createId('dish'),
    name,
    englishName: typeof raw.englishName === 'string' ? raw.englishName.trim() : undefined,
    category: typeof raw.category === 'string' ? raw.category.trim() : undefined,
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
    notes: typeof raw.notes === 'string' ? raw.notes.trim() : undefined,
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

// ==================== Built-in Zhipu GLM-4.6V-Flash Transport ====================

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

async function performZhipuFetch(
  apiKey: string,
  model: string,
  body: unknown,
  proxyUrl?: string,
  timeoutMs = 45000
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
      throw new Error('智谱接口返回了非 JSON 响应，请检查网络连接后重试');
    }
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        throw new Error('智谱 AI 识别超时，请检查网络连接或换一张清晰度适中的照片重试');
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

interface ZhipuCallResult {
  text: string;
  modelUsed: string;
}

/**
 * Calls built-in Zhipu vision models with automatic fallback across ZHIPU_FALLBACK_MODELS
 * (`glm-4.6v-flash` -> `glm-4.1v-thinking-flash` -> `glm-4v-flash`).
 * IMPORTANT: Combines instructions & user text into a single `role: 'user'` message
 * without `role: 'system'` and without `response_format` for strict Zhipu API compatibility.
 */
async function callZhipuGLM(
  config: AIConfig,
  systemPrompt: string,
  userText: string,
  imageDataUrl?: string,
  timeoutMs = 45000
): Promise<ZhipuCallResult> {
  const apiKey = getEffectiveApiKey(config);
  if (!apiKey) {
    throw new Error(MISSING_KEY_ERROR);
  }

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
    const payload = {
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'user',
          content: userContent,
        },
      ],
    };

    try {
      const data = (await performZhipuFetch(
        apiKey,
        model,
        payload,
        config.proxyUrl,
        timeoutMs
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
        throw new Error(`智谱 ${model} 返回内容为空，请重新拍摄一张清晰的食物照片重试`);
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
    /^(?:今天|刚才|刚刚|早上|中午|晚上|早餐|午餐|晚餐|加餐|我)?(?:吃了|喝了|吃|喝|点了一份|点了|来一份|来个|配了|加了|还有|外加)+/g,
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

function findBestFoodMatch(query: string, foodDb: FoodDBItem[]): FoodDBItem | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  let bestItem: FoodDBItem | null = null;
  let bestScore = 0;

  for (const food of foodDb) {
    const nameLower = food.name.toLowerCase();
    const baseName = nameLower.replace(/[（(][^）)]*[）)]/g, '').trim();
    let score = 0;

    if (nameLower === q || baseName === q) {
      score = 120;
    } else if (food.aliases.some((a) => a.toLowerCase() === q)) {
      score = 110;
    } else if (nameLower.includes(q) && q.length >= 2) {
      score = 85 - Math.abs(baseName.length - q.length) * 2;
    } else if (q.includes(baseName) && baseName.length >= 2) {
      score = 80 + baseName.length * 3;
    } else {
      for (const alias of food.aliases) {
        const al = alias.toLowerCase();
        if (al.length >= 2 && (q.includes(al) || al.includes(q))) {
          score = Math.max(score, 72 + Math.min(al.length, q.length) * 2);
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

  return bestScore >= 32 ? bestItem : null;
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
      dish = recalculateDishItem({
        ...dish,
        multiplier: effectiveMultiplier,
        oilLevel: parsed.oilOverride ?? dish.oilLevel,
        confidence: 0.9,
        notes: '内置中餐食库本地解析',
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
        category: 'home_dish',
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
        notes: '未命中食库，按常规家常菜估算（可点分量微调）',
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
        ? `已通过内置中餐食库本地解析 ${items.length} 项食物，共约 ${totals.totalCalories} 千卡（蛋白质 ${totals.totalProtein}g）。您可以随时微调分量或用油量。`
        : '未能从文字中提取到具体食物，请尝试输入如“一碗白米饭、半份番茄炒蛋、一杯冰美式”。',
    providerUsed: 'zhipu',
    isDemoResult: false,
  };
}

// ==================== Public Exported AI Vision Functions ====================

/**
 * Analyzes a meal photo using built-in Zhipu GLM-4V-Flash.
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

  const userPrompt = hint?.trim()
    ? `请识别这张餐食照片中的所有食物并估算热量和营养成分。用户补充说明：「${hint.trim()}」。仅输出 JSON。`
    : '请识别这张餐食照片中的所有食物并估算热量和营养成分，按中餐常见餐具和分量判断克重与用油量。仅输出 JSON。';

  const { text: rawText } = await callZhipuGLM(config, VISION_SYSTEM_PROMPT, userPrompt, imageDataUrl);
  const parsed = extractJsonObject(rawText);
  return normalizeAnalysisResult(parsed);
}

/**
 * Refines an existing meal analysis using natural-language user correction
 * via built-in Zhipu GLM-4.6V-Flash (with automatic model fallback).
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

  const { text: rawText } = await callZhipuGLM(
    config,
    REFINE_SYSTEM_PROMPT,
    userPrompt,
    imageDataUrl
  );
  const parsed = extractJsonObject(rawText);
  return normalizeAnalysisResult(parsed);
}

/**
 * Parses a natural-language Chinese meal description into structured dishes.
 * Uses built-in Zhipu GLM-4.6V-Flash when an API key is configured, and gracefully
 * falls back to the local 144-food Chinese parser offline when no key is set.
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

  const userPrompt = `用户餐食描述：「${trimmed}」\n请拆分为各道菜品并估算分量、热量与宏量营养素。仅输出 JSON。`;

  const { text: rawText } = await callZhipuGLM(config, TEXT_PARSE_SYSTEM_PROMPT, userPrompt);
  const parsed = extractJsonObject(rawText);
  return normalizeAnalysisResult(parsed);
}

/**
 * Tests connectivity and API credentials for built-in Zhipu GLM-4.6V-Flash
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
      15000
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
