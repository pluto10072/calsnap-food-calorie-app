export interface CompressedImageResult {
  base64: string;
  mimeType: string;
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Splits a base64 DataURL into mimeType and raw base64 payload.
 */
export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (match) {
    return {
      mimeType: match[1] || 'image/jpeg',
      base64: match[2],
    };
  }
  return {
    mimeType: 'image/jpeg',
    base64: dataUrl.replace(/^data:[^,]+,/, ''),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败，请重新选择或拍摄一张清晰的食物照片'));
    img.src = src;
  });
}

async function resolveInputToImage(
  fileOrDataUrl: File | Blob | string
): Promise<HTMLImageElement> {
  if (typeof fileOrDataUrl === 'string') {
    return loadImageElement(fileOrDataUrl);
  }

  const objectUrl = URL.createObjectURL(fileOrDataUrl);
  try {
    return await loadImageElement(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function renderToJpegCanvas(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): CompressedImageResult {
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;

  if (!naturalWidth || !naturalHeight) {
    throw new Error('无法读取图片尺寸，请换一张图片重试');
  }

  const longest = Math.max(naturalWidth, naturalHeight);
  const scale = longest > maxDim ? maxDim / longest : 1;
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前浏览器不支持 Canvas 图片压缩');
  }

  // Fill white background before JPEG encoding so transparent PNGs do not turn black
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const mimeType = 'image/jpeg';
  const clampedQuality = Math.min(0.95, Math.max(0.3, quality));
  const dataUrl = canvas.toDataURL(mimeType, clampedQuality);
  const { base64 } = parseDataUrl(dataUrl);

  return {
    base64,
    mimeType,
    dataUrl,
    width,
    height,
  };
}

/**
 * Compresses a user photo to a clean JPEG suitable for Vision LLM APIs.
 * Defaults to max 1024px longest edge and 0.82 JPEG quality.
 */
export async function compressImageForAI(
  fileOrDataUrl: File | Blob | string,
  maxDim = 1024,
  quality = 0.82
): Promise<CompressedImageResult> {
  const img = await resolveInputToImage(fileOrDataUrl);
  return renderToJpegCanvas(img, maxDim, quality);
}

/**
 * Generates a compact JPEG DataURL thumbnail for local IndexedDB meal records.
 * Defaults to max 280px longest edge and 0.72 JPEG quality (~15-30 KB).
 */
export async function createMealThumbnail(
  fileOrDataUrl: File | Blob | string,
  maxDim = 280,
  quality = 0.72
): Promise<string> {
  const img = await resolveInputToImage(fileOrDataUrl);
  const { dataUrl } = renderToJpegCanvas(img, maxDim, quality);
  return dataUrl;
}
