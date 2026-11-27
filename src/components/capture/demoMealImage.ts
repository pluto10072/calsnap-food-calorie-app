export interface DemoMealSample {
  id: string;
  label: string;
  hint: string;
  dataUrl: string;
}

interface DemoSceneSpec {
  id: string;
  label: string;
  hint: string;
  bgStart: string;
  bgEnd: string;
  tableAccent: string;
  badgeText: string;
  dishes: Array<{
    cx: number;
    cy: number;
    r: number;
    plateColor: string;
    rimColor: string;
    fillMain: string;
    fillAccent: string;
    garnish: string;
    tag: string;
  }>;
}

const DEMO_SCENES: DemoSceneSpec[] = [
  {
    id: 'home_combo',
    label: '家常两菜一饭',
    hint: '宫保鸡丁 番茄炒蛋 白米饭',
    bgStart: '#2A231E',
    bgEnd: '#1B1613',
    tableAccent: '#3D3128',
    badgeText: '中式家常工作餐 · 演示样图',
    dishes: [
      {
        cx: 265,
        cy: 235,
        r: 132,
        plateColor: '#F7F5F0',
        rimColor: '#E4DEC9',
        fillMain: '#C85A32',
        fillAccent: '#E09F3E',
        garnish: '#2D6A4F',
        tag: '宫保鸡丁',
      },
      {
        cx: 545,
        cy: 235,
        r: 126,
        plateColor: '#F7F5F0',
        rimColor: '#E4DEC9',
        fillMain: '#E63946',
        fillAccent: '#F6C945',
        garnish: '#40916C',
        tag: '番茄炒蛋',
      },
      {
        cx: 405,
        cy: 445,
        r: 108,
        plateColor: '#2B3A42',
        rimColor: '#4A606B',
        fillMain: '#FAF8F2',
        fillAccent: '#EAE5D8',
        garnish: '#52796F',
        tag: '白米饭',
      },
    ],
  },
  {
    id: 'lanzhou_noodles',
    label: '兰州牛肉面',
    hint: '兰州牛肉面 卤蛋 黄瓜',
    bgStart: '#231F1D',
    bgEnd: '#161412',
    tableAccent: '#362F2B',
    badgeText: '手工牛肉拉面 · 演示样图',
    dishes: [
      {
        cx: 355,
        cy: 305,
        r: 178,
        plateColor: '#1E293B',
        rimColor: '#475569',
        fillMain: '#B94A28',
        fillAccent: '#F5E1A4',
        garnish: '#22C55E',
        tag: '兰州牛肉面',
      },
      {
        cx: 605,
        cy: 215,
        r: 86,
        plateColor: '#F5F3EE',
        rimColor: '#DDD6C5',
        fillMain: '#7F4F24',
        fillAccent: '#D4A373',
        garnish: '#A98467',
        tag: '五香卤蛋',
      },
      {
        cx: 600,
        cy: 410,
        r: 92,
        plateColor: '#F5F3EE',
        rimColor: '#DDD6C5',
        fillMain: '#38A169',
        fillAccent: '#9AE6B4',
        garnish: '#DC2626',
        tag: '凉拌黄瓜',
      },
    ],
  },
  {
    id: 'fit_salad',
    label: '轻食鸡胸沙拉',
    hint: '轻食 鸡胸肉 沙拉 冰美式',
    bgStart: '#1D2421',
    bgEnd: '#121715',
    tableAccent: '#2B3630',
    badgeText: '高蛋白轻食餐 · 演示样图',
    dishes: [
      {
        cx: 350,
        cy: 315,
        r: 175,
        plateColor: '#FAF9F6',
        rimColor: '#E5E3DC',
        fillMain: '#4D9A62',
        fillAccent: '#E9C46A',
        garnish: '#E76F51',
        tag: '鸡胸轻食碗',
      },
      {
        cx: 600,
        cy: 245,
        r: 88,
        plateColor: '#E2E8F0',
        rimColor: '#CBD5E1',
        fillMain: '#2C1B12',
        fillAccent: '#6F4E37',
        garnish: '#94A3B8',
        tag: '冰美式',
      },
      {
        cx: 590,
        cy: 430,
        r: 72,
        plateColor: '#FAF9F6',
        rimColor: '#E5E3DC',
        fillMain: '#FEFCE8',
        fillAccent: '#FACC15',
        garnish: '#F59E0B',
        tag: '水煮蛋',
      },
    ],
  },
  {
    id: 'beef_brisket',
    label: '番茄牛腩配西兰花',
    hint: '番茄牛腩 西兰花 糙米饭',
    bgStart: '#26201E',
    bgEnd: '#181412',
    tableAccent: '#3B302C',
    badgeText: '均衡高蛋白正餐 · 演示样图',
    dishes: [
      {
        cx: 270,
        cy: 240,
        r: 132,
        plateColor: '#F5F2EB',
        rimColor: '#E0D7C6',
        fillMain: '#B9382C',
        fillAccent: '#8C3B2B',
        garnish: '#40916C',
        tag: '番茄牛腩',
      },
      {
        cx: 540,
        cy: 245,
        r: 120,
        plateColor: '#F5F2EB',
        rimColor: '#E0D7C6',
        fillMain: '#2E7D32',
        fillAccent: '#66BB6A',
        garnish: '#FEF3C7',
        tag: '蒜蓉西兰花',
      },
      {
        cx: 405,
        cy: 445,
        r: 104,
        plateColor: '#374151',
        rimColor: '#6B7280',
        fillMain: '#D6C7B2',
        fillAccent: '#B59E82',
        garnish: '#78716C',
        tag: '糙米饭',
      },
    ],
  },
];

let sampleCursor = 0;

/**
 * Generates a realistic styled plated-meal preview JPEG via Canvas so users
 * without a camera or API key can test the full capture -> scan -> review flow.
 */
export function generateDemoMealPhoto(): DemoMealSample {
  const scene = DEMO_SCENES[sampleCursor % DEMO_SCENES.length];
  sampleCursor += 1;

  const width = 800;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return {
      id: scene.id,
      label: scene.label,
      hint: scene.hint,
      dataUrl: '',
    };
  }

  // Warm tabletop gradient
  const bgGrad = ctx.createRadialGradient(width * 0.5, height * 0.45, 60, width * 0.5, height * 0.5, 520);
  bgGrad.addColorStop(0, scene.tableAccent);
  bgGrad.addColorStop(0.65, scene.bgStart);
  bgGrad.addColorStop(1, scene.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle wood-grain horizontal texture lines
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 2;
  for (let y = 30; y < height; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.3, y + 6, width * 0.7, y - 6, width, y + 2);
    ctx.stroke();
  }

  // Chopsticks on the right edge for Chinese meal atmosphere
  ctx.save();
  ctx.translate(690, 320);
  ctx.rotate(-0.08);
  ctx.fillStyle = '#8B5E3C';
  ctx.beginPath();
  ctx.roundRect(-8, -190, 9, 360, 4);
  ctx.roundRect(12, -185, 9, 360, 4);
  ctx.fill();
  ctx.restore();

  // Draw each plated dish
  for (const dish of scene.dishes) {
    // Soft plate drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = dish.plateColor;
    ctx.beginPath();
    ctx.arc(dish.cx, dish.cy, dish.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rim highlight
    ctx.strokeStyle = dish.rimColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(dish.cx, dish.cy, dish.r - 6, 0, Math.PI * 2);
    ctx.stroke();

    // Inner food surface
    const innerR = dish.r * 0.78;
    const foodGrad = ctx.createRadialGradient(
      dish.cx - innerR * 0.25,
      dish.cy - innerR * 0.25,
      innerR * 0.1,
      dish.cx,
      dish.cy,
      innerR
    );
    foodGrad.addColorStop(0, dish.fillAccent);
    foodGrad.addColorStop(0.75, dish.fillMain);
    foodGrad.addColorStop(1, dish.fillMain);
    ctx.fillStyle = foodGrad;
    ctx.beginPath();
    ctx.arc(dish.cx, dish.cy, innerR, 0, Math.PI * 2);
    ctx.fill();

    // Organic plated chunks / texture dots
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + (dish.cx % 7);
      const dist = innerR * (0.22 + ((i * 37) % 50) / 100);
      const px = dish.cx + Math.cos(angle) * dist;
      const py = dish.cy + Math.sin(angle) * dist;
      const dotR = innerR * (0.09 + ((i * 19) % 10) / 100);
      ctx.fillStyle = i % 3 === 0 ? dish.garnish : i % 2 === 0 ? dish.fillAccent : 'rgba(255,255,255,0.16)';
      ctx.globalAlpha = i % 3 === 0 ? 0.85 : 0.6;
      ctx.beginPath();
      ctx.ellipse(px, py, dotR * 1.2, dotR * 0.85, angle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(
      dish.cx - innerR * 0.3,
      dish.cy - innerR * 0.3,
      innerR * 0.32,
      innerR * 0.14,
      -0.6,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Dish label pill
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    const textW = ctx.measureText(dish.tag).width;
    const pillW = textW + 28;
    const pillH = 36;
    const pillX = dish.cx - pillW / 2;
    const pillY = dish.cy + dish.r - 22;

    ctx.fillStyle = 'rgba(17, 17, 19, 0.78)';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 18);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dish.tag, dish.cx, pillY + pillH / 2 + 1);
  }

  return {
    id: scene.id,
    label: scene.label,
    hint: scene.hint,
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
  };
}
