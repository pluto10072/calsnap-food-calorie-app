import { CHINESE_FOODS } from '../data/chineseFoods';
import type {
  AIAnalysisResult,
  AIConfig,
  AIProviderId,
  CookingOilLevel,
  DishItem,
  FoodDBItem,
} from '../types';
import { parseDataUrl } from './imageUtils';
import {
  AI_PROVIDER_PRESETS,
  calculateHealthScore,
  dishFromFoodDB,
  recalculateDishItem,
  recalculateMealTotals,
} from './nutritionCalc';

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

/**
 * Extracts a JSON object from messy LLM responses (handles <think> tags,
 * ```json fences, and leading/trailing prose).
 */
function extractJsonObject(rawText: string): RawAIResponse {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  // Try direct parse first
  try {
    const direct = JSON.parse(withoutThink) as unknown;
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as RawAIResponse;
    }
  } catch {
    // Fall through to fence/brace extraction
  }

  // Try extracting fenced json block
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

  // Balanced JSON object scan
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
            // Keep scanning in case there's another block
          }
        }
      }
    }
  }

  throw new Error('AI 返回结果无法解析为结构化营养数据，请重试或切换更稳定的视觉模型');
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

  // If AI gave macros but 0 calories, derive calories from macros
  const effectiveCal =
    rawCal > 0 ? rawCal : Math.round(rawP * 4 + rawC * 4 + rawF * 9);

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

function normalizeAnalysisResult(
  raw: RawAIResponse,
  providerUsed: AIProviderId,
  isDemoResult: boolean
): AIAnalysisResult {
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
    providerUsed,
    isDemoResult,
  };
}

// ==================== Transport Layer (Direct & Optional CORS Proxy) ====================

function resolveBaseUrl(config: AIConfig): string {
  const raw = (config.baseUrl || AI_PROVIDER_PRESETS[config.provider]?.defaultBaseUrl || '').trim();
  return raw.replace(/\/+$/, '');
}

function resolveModel(config: AIConfig): string {
  return (config.model || AI_PROVIDER_PRESETS[config.provider]?.defaultModel || '').trim();
}

function formatHttpError(status: number, bodyText: string, provider: AIProviderId): string {
  const providerName = AI_PROVIDER_PRESETS[provider]?.shortName ?? provider;
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string };
      message?: string;
    };
    detail = parsed.error?.message || parsed.message || '';
  } catch {
    detail = bodyText.slice(0, 140);
  }

  if (status === 401 || status === 403) {
    return `${providerName} 鉴权失败（HTTP ${status}）：请检查 API Key 是否填写正确或已过期。${detail ? `（${detail}）` : ''}`;
  }
  if (status === 404) {
    return `${providerName} 接口或模型不存在（HTTP 404）：请检查 Base URL 和模型名称是否正确。${detail ? `（${detail}）` : ''}`;
  }
  if (status === 429) {
    return `${providerName} 请求频率或免费额度受限（HTTP 429）：请稍后再试或切换其他免费模型。`;
  }
  if (status >= 500) {
    return `${providerName} 服务暂时繁忙（HTTP ${status}），请稍后重试。`;
  }
  return `${providerName} 请求失败（HTTP ${status}）${detail ? `：${detail}` : ''}`;
}

async function performJsonFetch(
  targetUrl: string,
  headers: Record<string, string>,
  body: unknown,
  config: AIConfig,
  timeoutMs = 45000
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const proxyUrl = config.proxyUrl?.trim();

  try {
    let response: Response;
    if (proxyUrl) {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl,
          method: 'POST',
          headers,
          body,
        }),
        signal: controller.signal,
      });
    } else {
      response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    }

    const rawText = await response.text();
    if (!response.ok) {
      throw new Error(formatHttpError(response.status, rawText, config.provider));
    }

    try {
      return JSON.parse(rawText) as unknown;
    } catch {
      throw new Error('接口返回了非 JSON 响应，请检查接口地址或代理配置是否正确');
    }
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        throw new Error('AI 识别超时（超过 45 秒），请检查网络状况或换一张较小的图片重试');
      }
      if (
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed')
      ) {
        if (config.provider === 'ollama') {
          throw new Error(
            '无法连接本地 Ollama 服务：请确认已启动 Ollama 且配置了环境变量 OLLAMA_ORIGINS="*"，并检查局域网地址是否正确。'
          );
        }
        throw new Error(
          '网络请求被拦截或连接失败（常见原因：网络不通、或该自定义接口不支持浏览器 CORS 跨域）。建议切换支持直连的智谱 GLM-4V-Flash / Gemini，或在设置中配置代理地址（/api/proxy）。'
        );
      }
      throw err;
    }
    throw new Error('未知网络错误，请稍后重试');
  } finally {
    clearTimeout(timer);
  }
}

async function callProviderLLM(
  config: AIConfig,
  systemPrompt: string,
  userText: string,
  imageDataUrl?: string,
  timeoutMs = 45000
): Promise<string> {
  const provider = config.provider;
  const preset = AI_PROVIDER_PRESETS[provider];

  if (preset.requiresApiKey && !config.apiKey.trim()) {
    throw new Error(`尚未配置 ${preset.shortName} 的 API Key，请先在「我的 → AI 模型设置」中填写`);
  }

  const baseUrl = resolveBaseUrl(config);
  const model = resolveModel(config);

  if (!baseUrl) {
    throw new Error('缺少模型接口地址（Base URL），请在 AI 模型设置中补全');
  }
  if (!model) {
    throw new Error('缺少模型名称，请在 AI 模型设置中选择或填写视觉模型');
  }

  // 1. Google Gemini Native REST API
  if (provider === 'gemini') {
    const endpoint = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
    const parts: Array<Record<string, unknown>> = [{ text: userText }];
    if (imageDataUrl) {
      const { mimeType, base64 } = parseDataUrl(imageDataUrl);
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: base64,
        },
      });
    }

    const payload = {
      system_instruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    };

    const data = (await performJsonFetch(
      endpoint,
      { 'Content-Type': 'application/json' },
      payload,
      config,
      timeoutMs
    )) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('\n')
      .trim();

    if (!text) {
      throw new Error('Gemini 未返回有效内容，可能触发了安全过滤，请换一张清晰的食物照片重试');
    }
    return text;
  }

  // 2. Local Ollama API (/api/chat)
  if (provider === 'ollama') {
    const endpoint = `${baseUrl}/api/chat`;
    const userMessage: Record<string, unknown> = {
      role: 'user',
      content: userText,
    };
    if (imageDataUrl) {
      const { base64 } = parseDataUrl(imageDataUrl);
      userMessage.images = [base64];
    }

    const payload = {
      model,
      stream: false,
      format: 'json',
      messages: [
        { role: 'system', content: systemPrompt },
        userMessage,
      ],
      options: {
        temperature: 0.2,
      },
    };

    const data = (await performJsonFetch(
      endpoint,
      { 'Content-Type': 'application/json' },
      payload,
      config,
      timeoutMs
    )) as {
      message?: { content?: string };
    };

    const text = data.message?.content?.trim();
    if (!text) {
      throw new Error('本地 Ollama 模型未返回有效内容，请确认已拉取支持视觉的模型（如 qwen2.5vl）');
    }
    return text;
  }

  // 3. OpenAI-compatible API (Zhipu GLM-4V-Flash, Alibaba Qwen-VL, SiliconFlow, OpenRouter, etc.)
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const userContent: unknown = imageDataUrl
    ? [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ]
    : userText;

  const payload: Record<string, unknown> = {
    model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
  };

  // Note: Omit response_format for vision models on Zhipu/Qwen to avoid 400 errors on GLM-4V-Flash
  if (!imageDataUrl && provider === 'openai_compatible') {
    payload.response_format = { type: 'json_object' };
  }

  const data = (await performJsonFetch(
    endpoint,
    {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    payload,
    config,
    timeoutMs
  )) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  };

  const rawContent = data.choices?.[0]?.message?.content;
  let text = '';
  if (typeof rawContent === 'string') {
    text = rawContent.trim();
  } else if (Array.isArray(rawContent)) {
    text = rawContent
      .map((part) => part.text ?? '')
      .join('\n')
      .trim();
  }

  if (!text) {
    throw new Error('AI 模型返回内容为空，请重试或检查所选模型是否支持图像识别');
  }
  return text;
}

// ==================== Realistic Offline Demo Mode ====================

interface DemoPreset {
  keywords: string[];
  title: string;
  dishes: Array<{ foodId: string; grams?: number; label?: string; oilLevel?: CookingOilLevel }>;
  summary: string;
}

const DEMO_MEAL_PRESETS: DemoPreset[] = [
  {
    keywords: ['宫保', '番茄', '米饭', '盒饭', '工作餐', '中餐', 'lunch', 'rice'],
    title: '家常两菜一饭',
    dishes: [
      { foodId: 'cn_kung_pao_chicken', grams: 150, label: '1小份 (150g)' },
      { foodId: 'cn_tomato_egg', grams: 130, label: '1小份 (130g)' },
      { foodId: 'cn_white_rice', grams: 150, label: '1碗 (150g)' },
    ],
    summary:
      '【演示结果】经典中式家常搭配，蛋白质与碳水均衡；若在控脂期可点上方「少油」微调炒菜用油，或把白米饭调为 0.75 倍。在「设置」填入免费智谱 GLM-4V-Flash 或 Gemini Key 即可开启真实拍照识图！',
  },
  {
    keywords: ['面', '拉面', '牛肉面', '黄瓜', 'noodle', 'ramen'],
    title: '兰州牛肉面配卤蛋黄瓜',
    dishes: [
      { foodId: 'cn_lanzhou_noodles', grams: 480, label: '1碗 (480g)' },
      { foodId: 'cn_tea_egg', grams: 55, label: '1个 (55g)' },
      { foodId: 'cn_smashed_cucumber', grams: 120, label: '1小盘 (120g)' },
    ],
    summary:
      '【演示结果】加一颗卤蛋和凉拌黄瓜大幅提升了面食的蛋白与清爽度；建议少喝面汤可减少隐形钠与油脂摄入。可在设置中配置免费 AI 模型启用真实识别。',
  },
  {
    keywords: ['沙拉', '轻食', '鸡胸', '咖啡', '美式', 'salad', 'coffee', 'fit'],
    title: '轻食鸡胸肉沙拉配冰美式',
    dishes: [
      { foodId: 'cn_chicken_salad', grams: 320, label: '1盒标准 (320g)' },
      { foodId: 'cn_boiled_egg', grams: 50, label: '1个 (50g)' },
      { foodId: 'cn_iced_americano', grams: 450, label: '1大杯 (450ml)' },
    ],
    summary:
      '【演示结果】高蛋白低脂控卡范本，饱腹感强且膳食纤维充足！点击下方「AI 修正」可试试直接输入“沙拉酱多放了一勺”体验智能调整。',
  },
  {
    keywords: ['牛腩', '牛肉', '西兰花', '糙米', 'beef', 'dinner'],
    title: '番茄牛腩配蒜蓉西兰花',
    dishes: [
      { foodId: 'cn_tomato_beef_brisket', grams: 180, label: '1小份 (180g)' },
      { foodId: 'cn_garlic_broccoli', grams: 150, label: '1小份 (150g)' },
      { foodId: 'cn_brown_rice', grams: 150, label: '1碗 (150g)' },
    ],
    summary:
      '【演示结果】优质牛肉蛋白 + 西兰花纤维 + 慢碳糙米，营养结构非常优秀！配置免费 Gemini / 智谱 API Key 后可精准识别任意真实餐盘。',
  },
  {
    keywords: ['早', '包子', '豆浆', '蛋', 'breakfast', 'baozi'],
    title: '中式元气早餐',
    dishes: [
      { foodId: 'cn_pork_baozi', grams: 85, label: '1个 (85g)' },
      { foodId: 'cn_boiled_egg', grams: 50, label: '1个 (50g)' },
      { foodId: 'cn_unsweetened_soymilk', grams: 300, label: '1杯 (300ml)' },
    ],
    summary:
      '【演示结果】热乎均衡的中式早餐，蛋白与碳水比例舒适，无糖豆浆帮您稳住上午血糖。随时可在设置中一键接入免费视觉模型。',
  },
  {
    keywords: ['鱼', '鲈鱼', '青菜', '汤', 'fish', 'cantonese'],
    title: '清蒸鲈鱼配清炒时蔬',
    dishes: [
      { foodId: 'cn_steamed_bass', grams: 160, label: '半条可食部 (160g)' },
      { foodId: 'cn_stirfry_greens', grams: 150, label: '1小份 (150g)' },
      { foodId: 'cn_seaweed_egg_soup', grams: 250, label: '1碗 (250ml)' },
      { foodId: 'cn_white_rice', grams: 120, label: '大半碗 (120g)' },
    ],
    summary:
      '【演示结果】清蒸烹饪锁住优质深海/淡水鱼蛋白且油脂极低，是非常友好的减脂正餐组合！在设置里配置免费 API Key 即可解锁真实识图。',
  },
];

let demoRotationIndex = 0;

function buildDemoAnalysis(hint?: string): AIAnalysisResult {
  const foodMap = new Map(CHINESE_FOODS.map((f) => [f.id, f]));
  const lowerHint = (hint ?? '').toLowerCase();

  let selected: DemoPreset | undefined;
  if (lowerHint) {
    selected = DEMO_MEAL_PRESETS.find((preset) =>
      preset.keywords.some((kw) => lowerHint.includes(kw.toLowerCase()))
    );
  }

  if (!selected) {
    selected = DEMO_MEAL_PRESETS[demoRotationIndex % DEMO_MEAL_PRESETS.length];
    demoRotationIndex += 1;
  }

  const items: DishItem[] = [];
  for (const spec of selected.dishes) {
    const food = foodMap.get(spec.foodId);
    if (!food) continue;
    let dish = dishFromFoodDB(food, spec.grams, spec.label);
    if (spec.oilLevel) {
      dish = recalculateDishItem({ ...dish, oilLevel: spec.oilLevel });
    }
    dish.confidence = 0.92;
    items.push(dish);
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

  return {
    title: selected.title,
    items,
    healthScore,
    aiSummary: selected.summary,
    providerUsed: 'demo',
    isDemoResult: true,
  };
}

// ==================== Local Chinese Natural-Language Meal Parser ====================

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

    // Character overlap fallback for compound Chinese dish names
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
      // Fallback estimated custom dish if not found in food DB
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
        ? `已通过本地中餐词库为您解析 ${items.length} 项食物，共约 ${totals.totalCalories} 千卡（蛋白质 ${totals.totalProtein}g）。您可以随时滑动分量倍率或切换少油/重油精准微调。`
        : '未能从文字中提取到具体食物，请尝试输入如“一碗米饭、半份番茄炒蛋、一杯冰美式”。',
    providerUsed: 'demo',
    isDemoResult: true,
  };
}

function refineLocallyInDemo(
  current: AIAnalysisResult,
  userCorrection: string
): AIAnalysisResult {
  const text = userCorrection.trim();
  let directiveText = text;
  let updatedItems = current.items.map((item) => ({ ...item }));
  const appliedNotes: string[] = [];

  // 1. Remove dish ("去掉米饭", "没吃鸡蛋", "不要沙拉")
  const removeMatch = /(?:去掉|删掉|删除|没吃|不要|减去)\s*([^\s，,。；;]+)/.exec(directiveText);
  if (removeMatch?.[1]) {
    const target = removeMatch[1];
    directiveText = directiveText.replace(removeMatch[0], ' ');
    const beforeLen = updatedItems.length;
    updatedItems = updatedItems.filter(
      (item) => !item.name.includes(target) && !target.includes(item.name)
    );
    if (updatedItems.length < beforeLen) {
      appliedNotes.push(`已移除「${target}」`);
    }
  }

  // Extract add-dish clause early so its text (e.g. "加一个水煮蛋" or "加半份沙拉")
  // never triggers portion/oil directives on existing dishes; apply addition in step 5.
  let addPayload: string | undefined;
  const addMatch = /(?:加上|加了|再加|还有|外加|多吃了|配了|加(?!倍))\s*([^，,。；;]+)/.exec(
    directiveText
  );
  if (addMatch?.[1]) {
    addPayload = addMatch[1].trim();
    directiveText = directiveText.replace(addMatch[0], ' ');
  }

  const foodByName = new Map(CHINESE_FOODS.map((f) => [f.name, f]));
  const findMentionedIndices = (sourceText: string): number[] => {
    const matched: number[] = [];
    updatedItems.forEach((item, idx) => {
      const shortName = item.name.replace(/[（(][^）)]*[）)]/g, '');
      const dbEntry = foodByName.get(item.name);
      const aliasMatched =
        dbEntry?.aliases.some((alias) => alias.length >= 2 && sourceText.includes(alias)) ?? false;
      const suffixMatched = shortName.length >= 3 && sourceText.includes(shortName.slice(-2));
      if (
        sourceText.includes(shortName) ||
        sourceText.includes(item.name) ||
        aliasMatched ||
        suffixMatched
      ) {
        matched.push(idx);
      }
    });
    return matched;
  };

  const targetIndices = findMentionedIndices(directiveText);
  const indicesToModify =
    targetIndices.length > 0 ? targetIndices : updatedItems.map((_, idx) => idx);

  // 2. Explicit gram change (e.g. "米饭只有100g" / "改成200克")
  const explicitGramMatch = /(\d+(?:\.\d+)?)\s*(g|克|ml|毫升)/i.exec(directiveText);
  if (explicitGramMatch && updatedItems.length > 0) {
    const newGrams = Math.max(10, Math.round(parseFloat(explicitGramMatch[1])));
    const idx = targetIndices[0] ?? 0;
    const item = updatedItems[idx];
    const newMult = Math.max(0.1, Math.min(10, newGrams / Math.max(1, item.baseGrams)));
    updatedItems[idx] = recalculateDishItem({
      ...item,
      multiplier: newMult,
      portionLabel: `${newGrams}g`,
    });
    appliedNotes.push(`已将「${item.name}」调整为约 ${newGrams}g`);
  }

  // 3. Relative portion adjustment ("只吃了一半", "半份", "双份", "两份")
  if (/只吃了一半|吃了一半|剩了一半|半份|一半/.test(directiveText) && !explicitGramMatch) {
    for (const idx of indicesToModify) {
      const item = updatedItems[idx];
      updatedItems[idx] = recalculateDishItem({
        ...item,
        multiplier: Math.max(0.25, Math.round(item.multiplier * 0.5 * 100) / 100),
      });
    }
    appliedNotes.push('已按减半分量重新计算');
  } else if (/双份|两份|加倍|多一倍/.test(directiveText) && !explicitGramMatch) {
    for (const idx of indicesToModify) {
      const item = updatedItems[idx];
      updatedItems[idx] = recalculateDishItem({
        ...item,
        multiplier: Math.min(4, Math.round(item.multiplier * 2 * 100) / 100),
      });
    }
    appliedNotes.push('已按双倍分量重新计算');
  }

  // 4. Oil level adjustment (only from directiveText; guard Sichuan "水煮牛肉/水煮鱼/水煮肉片" & "水煮蛋")
  const oilClauses = directiveText
    .split(/[，,。；;\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  const lightOilRegex = /(?:少油|清淡|去油|涮了水|过水|水煮(?!牛肉|鱼|肉片|蛋))/;
  const heavyOilRegex = /(?:重油|偏油|多油|很油|红油|外卖偏油|油多)/;

  const lightClause = oilClauses.find((c) => lightOilRegex.test(c));
  const heavyClause = oilClauses.find((c) => heavyOilRegex.test(c));

  if (lightClause && updatedItems.length > 0) {
    const mentioned = findMentionedIndices(lightClause);
    const oilTargets =
      mentioned.length > 0
        ? mentioned
        : updatedItems
            .map((item, idx) => (item.category !== 'drink' ? idx : -1))
            .filter((idx) => idx >= 0);
    for (const idx of oilTargets) {
      updatedItems[idx] = recalculateDishItem({
        ...updatedItems[idx],
        oilLevel: 'light',
      });
    }
    appliedNotes.push('已切换为「少油清淡」估算');
  } else if (heavyClause && updatedItems.length > 0) {
    const mentioned = findMentionedIndices(heavyClause);
    const oilTargets =
      mentioned.length > 0
        ? mentioned
        : updatedItems
            .map((item, idx) => (item.category !== 'drink' ? idx : -1))
            .filter((idx) => idx >= 0);
    for (const idx of oilTargets) {
      updatedItems[idx] = recalculateDishItem({
        ...updatedItems[idx],
        oilLevel: 'heavy',
      });
    }
    appliedNotes.push('已切换为「重油外卖」估算');
  }

  // 5. Add dish ("加一个水煮蛋", "加一杯冰美式", "还有一碗米饭") - applied after existing edits
  if (addPayload) {
    const added = parseMealLocallyFromText(addPayload, CHINESE_FOODS);
    if (added.items.length > 0) {
      updatedItems.push(...added.items);
      appliedNotes.push(`已新增 ${added.items.map((i) => i.name).join('、')}`);
    }
  }

  const totals = recalculateMealTotals(updatedItems);
  const healthScore = calculateHealthScore(
    {
      calories: totals.totalCalories,
      protein: totals.totalProtein,
      carbs: totals.totalCarbs,
      fat: totals.totalFat,
      fiber: totals.totalFiber,
    },
    updatedItems
  );

  const summaryPrefix =
    appliedNotes.length > 0
      ? `【演示修正】${appliedNotes.join('，')}。`
      : `【演示修正】已记录备注「${text}」。`;

  return {
    title:
      updatedItems.length > 0
        ? updatedItems.length === 1
          ? updatedItems[0].name
          : current.title
        : '已清空餐食',
    items: updatedItems,
    healthScore,
    aiSummary: `${summaryPrefix}当前总热量约 ${totals.totalCalories} 千卡，蛋白质 ${totals.totalProtein}g。配置真实 AI Key 后可理解任意复杂口语修正。`,
    providerUsed: 'demo',
    isDemoResult: true,
  };
}

// ==================== Public Exported AI Vision Functions ====================

/**
 * Analyzes a meal photo using the configured Vision LLM provider,
 * or returns a curated multi-dish Chinese preset in Demo Mode.
 */
export async function analyzeMealPhoto(
  imageDataUrl: string,
  config: AIConfig,
  hint?: string
): Promise<AIAnalysisResult> {
  if (config.provider === 'demo') {
    // Brief realistic delay so scanning UI animation feels smooth
    await new Promise((resolve) => setTimeout(resolve, 650));
    return buildDemoAnalysis(hint);
  }

  const userPrompt = hint?.trim()
    ? `请识别这张餐食照片中的所有食物并估算热量和营养成分。用户补充说明：「${hint.trim()}」。仅输出 JSON。`
    : '请识别这张餐食照片中的所有食物并估算热量和营养成分，按中餐常见餐具和分量判断克重与用油量。仅输出 JSON。';

  const rawText = await callProviderLLM(
    config,
    VISION_SYSTEM_PROMPT,
    userPrompt,
    imageDataUrl
  );
  const parsed = extractJsonObject(rawText);
  return normalizeAnalysisResult(parsed, config.provider, false);
}

/**
 * Refines an existing meal analysis using natural-language user correction
 * ("Fix Result / AI 修正" workflow).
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

  if (config.provider === 'demo') {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return refineLocallyInDemo(current, trimmed);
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

  const rawText = await callProviderLLM(
    config,
    REFINE_SYSTEM_PROMPT,
    userPrompt,
    imageDataUrl
  );
  const parsed = extractJsonObject(rawText);
  return normalizeAnalysisResult(parsed, config.provider, false);
}

/**
 * Parses a natural-language Chinese meal description into structured dishes.
 * Uses configured AI when available, and falls back cleanly to our local Chinese
 * food & quantity parser in demo mode (or when API key is not yet entered).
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

  const preset = AI_PROVIDER_PRESETS[config.provider];
  const shouldUseLocal =
    config.provider === 'demo' || (preset.requiresApiKey && !config.apiKey.trim());

  if (shouldUseLocal) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return parseMealLocallyFromText(trimmed, foodDb.length > 0 ? foodDb : CHINESE_FOODS);
  }

  const userPrompt = `用户餐食描述：「${trimmed}」\n请拆分为各道菜品并估算分量、热量与宏量营养素。仅输出 JSON。`;

  const rawText = await callProviderLLM(config, TEXT_PARSE_SYSTEM_PROMPT, userPrompt);
  const parsed = extractJsonObject(rawText);
  return normalizeAnalysisResult(parsed, config.provider, false);
}

/**
 * Tests connectivity and API credentials for the currently configured AI provider.
 */
export async function testAIConnection(
  config: AIConfig
): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  if (config.provider === 'demo') {
    return {
      ok: true,
      message:
        '当前为离线演示模式，可直接体验拍照与文字记餐。切换智谱 GLM-4V-Flash 或 Gemini 并填入免费 Key 即可启用真实 AI 识图。',
      latencyMs: 0,
    };
  }

  const start = performance.now();
  try {
    const reply = await callProviderLLM(
      config,
      'You are a connectivity test endpoint. Reply with a short JSON object {"status":"ok"}.',
      'Reply {"status":"ok"}',
      undefined,
      15000
    );
    const latencyMs = Math.round(performance.now() - start);
    const preset = AI_PROVIDER_PRESETS[config.provider];
    return {
      ok: true,
      message: `${preset.shortName}（${resolveModel(config)}）连接成功！响应耗时 ${latencyMs}ms${reply ? '' : ''}`,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const message = err instanceof Error ? err.message : '连接测试失败，请检查配置';
    return {
      ok: false,
      message,
      latencyMs,
    };
  }
}
