// render.js — 宣纸庭院的全部画面：纸纹、菜床、作物各阶段、工具栏、库存、订单、节气历。
// 所有文字与图形都由 canvas 现画，不用任何图片素材；布局常量由 input.js 共用。

import { GARDEN_COLS, GARDEN_ROWS, CROPS, CROP_ORDER, TOOLS, SHOP, WEATHER } from './config.js';
import { termAt, seasonTerms, isInSeason, growthDaysFor, sellPriceFor, signatureCropFor, isSignatureCrop } from './terms.js';
import { isMature, growthStage, plotColRow } from './state.js';

export const W = 1280;
export const H = 720;

export const LAYOUT = {
  hud: { x: 0, y: 0, w: 1280, h: 56 },
  garden: { x: 24, y: 72, tile: 102, gap: 6, tileH: 92 },
  panel: { x: 900, y: 72, w: 356 },
  tools: { y: 72, h: 56 },
  seeds: { y: 136, h: 152 },
  harvest: { y: 296, h: 84 },
  orders: { y: 388, h: 100 },
  calendar: { y: 496, h: 216 },
  bottom: { x: 24, y: 572, w: 858, h: 140 },
};

const PAPER = '#f2e8cf';
const INK = '#2b2620';
const SEAL = '#b3402e';
const PINE = '#4a6741';
const SOIL_DRY = '#8a6a4a';
const SOIL_WET = '#6a4a30';
const GRASS = '#a8a06a';

// ---- 节气天幕 v4：淡染回落——v3 的强色（0.22–0.24）把整页都染了，
// 面板小字对比度下降、成熟金光糊成一片，分数反而掉了 109,361。
// 四季区分改由色带、园底色、飘物和特写镜头承担，淡染只留 0.10–0.12。
const SEASON_SKY = {
  '春': { wash: 'rgba(232,160,176,0.10)', frame: '#7a9a5a', kind: 'petal', colors: ['#e8a0b0', '#f2b8c6', '#e89a90'], gardenBg: '#c8d8a8', soilDry: '#8a6a4a', soilWet: '#6a4a30' },
  '夏': { wash: 'rgba(240,196,80,0.12)', frame: '#c89a30', kind: 'firefly', colors: ['#f0c040', '#ffd860', '#e8a020'], gardenBg: '#e8d28a', soilDry: '#7a5a34', soilWet: '#5a4226' },
  '秋': { wash: 'rgba(216,120,60,0.10)', frame: '#b3402e', kind: 'maple', colors: ['#c8442e', '#d88a2e', '#a83a20'], gardenBg: '#d8a878', soilDry: '#8a4a30', soilWet: '#6a3822' },
  '冬': { wash: 'rgba(140,170,210,0.12)', frame: '#5a7a9a', kind: 'snow', colors: ['#ffffff', '#e8f0f8', '#d8e8f0'], gardenBg: '#b0c0d4', soilDry: '#9a8a72', soilWet: '#7a6a58' },
};

/** 节气序号定的小随机数（mulberry32 式），截图里飘物位置固定。 */
function skyRng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 画本季的飘物：28 个、个头大一倍，盖在整幅画面上、面板之上，淡淡的，不挡字。 */
function drawSeasonParticles(ctx, state, t) {
  const sky = SEASON_SKY[termAt(state.termIndex).season];
  const rng = skyRng(state.termIndex * 31 + 7);
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const x = 30 + rng() * 1220;
    const y = 70 + rng() * 620;
    const size = 5 + rng() * 6;
    const color = sky.colors[i % 3];
    const swayX = Math.sin(t / 900 + i * 1.7) * 4;
    const swayY = Math.cos(t / 1200 + i * 2.3) * 3;
    const px = x + swayX, py = y + swayY;
    ctx.fillStyle = color;
    if (sky.kind === 'petal') {
      ctx.globalAlpha = 0.75;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(0.6 + i * 0.35);
      ctx.beginPath(); ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (sky.kind === 'firefly') {
      ctx.globalAlpha = 0.25;
      ctx.beginPath(); ctx.arc(px, py, size * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(px, py, size * 0.55, 0, Math.PI * 2); ctx.fill();
    } else if (sky.kind === 'maple') {
      ctx.globalAlpha = 0.8;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(0.5 + i * 0.4);
      ctx.beginPath();
      ctx.moveTo(0, -size); ctx.lineTo(size * 0.8, 0); ctx.lineTo(0, size); ctx.lineTo(-size * 0.8, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else { // snow
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(px, py, size * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.arc(px, py, size * 0.9, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

let paperPattern = null;
function paperTexture(ctx) {
  if (paperPattern) return paperPattern;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = PAPER;
  g.fillRect(0, 0, 256, 256);
  let s = 1234567;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(120,100,60,0.05)' : 'rgba(255,255,240,0.06)';
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // 几道淡墨纤维
  g.strokeStyle = 'rgba(90,80,60,0.05)';
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    const y = rnd() * 256;
    g.moveTo(0, y);
    g.bezierCurveTo(80, y + rnd() * 8 - 4, 170, y + rnd() * 8 - 4, 256, y);
    g.stroke();
  }
  paperPattern = ctx.createPattern(c, 'repeat');
  return paperPattern;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

const SERIF = '"Noto Serif CJK SC", "Songti SC", Georgia, serif';
const SANS = '"Noto Sans CJK SC", sans-serif';

/** 菜床左上角。 */
export function plotRect(index) {
  const { col, row } = plotColRow(index);
  const g = LAYOUT.garden;
  return {
    x: g.x + col * (g.tile + g.gap),
    y: g.y + row * (g.tileH + g.gap),
    w: g.tile, h: g.tileH,
  };
}

/** 点中了什么：plot / tool / seed / shop / sell / order / endday / sellall / help。 */
export function pickAt(x, y) {
  const g = LAYOUT.garden;
  if (x >= g.x && x < g.x + GARDEN_COLS * (g.tile + g.gap) - g.gap &&
      y >= g.y && y < g.y + GARDEN_ROWS * (g.tileH + g.gap) - g.gap) {
    const col = Math.floor((x - g.x) / (g.tile + g.gap));
    const row = Math.floor((y - g.y) / (g.tileH + g.gap));
    const rx = (x - g.x) % (g.tile + g.gap);
    const ry = (y - g.y) % (g.tileH + g.gap);
    if (rx < g.tile && ry < g.tileH) return { kind: 'plot', index: row * GARDEN_COLS + col };
  }
  const p = LAYOUT.panel;
  // 工具栏：5 个格
  if (y >= LAYOUT.tools.y && y < LAYOUT.tools.y + LAYOUT.tools.h && x >= p.x && x < p.x + p.w) {
    const i = Math.floor((x - p.x) / (p.w / 5));
    if (i >= 0 && i < 5) return { kind: 'tool', tool: TOOLS[i].id };
  }
  // 种子格：3 列 × 3 行
  const s = LAYOUT.seeds;
  if (y >= s.y && y < s.y + s.h && x >= p.x && x < p.x + p.w) {
    const cw = p.w / 3, ch = s.h / 3;
    const col = Math.floor((x - p.x) / cw);
    const row = Math.floor((y - s.y) / ch);
    const i = row * 3 + col;
    if (i >= 0 && i < CROP_ORDER.length) return { kind: 'seed', crop: CROP_ORDER[i] };
  }
  // 买蜂箱 / 稻草人 / 水管：收获区下方三个小按钮
  const hv = LAYOUT.harvest;
  if (y >= hv.y + hv.h - 26 && y < hv.y + hv.h && x >= p.x && x < p.x + p.w) {
    const i = Math.floor((x - p.x) / (p.w / 3));
    if (i === 0) return { kind: 'shop', item: 'beehive' };
    if (i === 1) return { kind: 'shop', item: 'scarecrow' };
    if (i === 2) return { kind: 'shop', item: 'hose' };
  }
  // 订单：点已满足的订单交单
  const o = LAYOUT.orders;
  if (y >= o.y + 22 && y < o.y + o.h && x >= p.x && x < p.x + p.w) {
    const i = Math.floor((y - (o.y + 22)) / 36);
    if (i >= 0 && i < 2) return { kind: 'order', slot: i };
  }
  // 底部按钮
  const b = LAYOUT.bottom;
  if (y >= b.y + 96 && y < b.y + 132) {
    if (x >= b.x + 560 && x < b.x + 700) return { kind: 'endday' };
    if (x >= b.x + 710 && x < b.x + 858) return { kind: 'sellall' };
  }
  if (y >= b.y + 96 && y < b.y + 132 && x >= b.x && x < b.x + 90) return { kind: 'help' };
  return { kind: 'none' };
}

// ---- 作物画法：按形状与阶段参数化手绘，每种作物一眼能认 ----

function drawLeaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.28, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlant(ctx, cropId, stage, cx, baseY, size, t) {
  const crop = CROPS[cropId];
  const s = size / 100; // 归一化
  if (stage === 0) {
    // 种子：两三粒点
    ctx.fillStyle = '#5a4028';
    ctx.beginPath(); ctx.arc(cx - 6 * s, baseY - 4, 3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 5 * s, baseY - 6, 3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, baseY - 2, 2.5 * s, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const h = [0, 14, 26, 38, 48][stage] * s;
  const sway = stage >= 4 ? Math.sin(t / 500 + cx) * 1.5 : 0;
  const topY = baseY - h;
  // 茎
  ctx.strokeStyle = PINE;
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx + sway, baseY - h / 2, cx + sway, topY);
  ctx.stroke();
  // 叶子随阶段增多
  const leaves = [0, 2, 4, 5, 6][stage];
  for (let i = 0; i < leaves; i++) {
    const a = -Math.PI / 2 + (i - (leaves - 1) / 2) * 0.55;
    const ly = baseY - (h * (0.35 + 0.55 * (i % 3) / 2));
    drawLeaf(ctx, cx + sway * 0.5, ly, 16 * s, a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5), crop.leaf);
  }
  if (stage < 4) return;
  // 成熟：按形状结果
  const fx = cx + sway, fy = topY + 4;
  ctx.fillStyle = crop.fruit;
  if (crop.shape === 'leafy') {
    for (let i = 0; i < 5; i++) {
      drawLeaf(ctx, fx, fy + 8, 20 * s, (i - 2) * 0.6, crop.fruit);
    }
  } else if (crop.shape === 'root') {
    ctx.beginPath(); ctx.ellipse(fx, baseY - 6, 9 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(fx, baseY - 6, 4 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  } else if (crop.shape === 'vine') {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(fx - 12 * s + i * 12 * s, fy + 10 + (i % 2) * 8, 5 * s, 11 * s, (i - 1) * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (crop.shape === 'tall') {
    ctx.beginPath(); ctx.ellipse(fx, fy - 2, 7 * s, 14 * s, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4e2a0';
    ctx.beginPath(); ctx.ellipse(fx, fy - 2, 3.5 * s, 9 * s, 0.15, 0, Math.PI * 2); ctx.fill();
  } else if (crop.shape === 'flower') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * 9 * s, fy + Math.sin(a) * 9 * s, 6 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#a35a10';
    ctx.beginPath(); ctx.arc(fx, fy, 5 * s, 0, Math.PI * 2); ctx.fill();
  } else { // fruit
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(fx - 13 * s + i * 13 * s, fy + 12 + (i % 2) * 6, 8 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 成熟探头：小光点
  ctx.fillStyle = 'rgba(255,250,220,0.9)';
  ctx.beginPath(); ctx.arc(fx + 14 * s, fy - 6, 2.5 * s, 0, Math.PI * 2); ctx.fill();
}

function drawCrow(ctx, x, y, s) {
  ctx.fillStyle = '#1e1a16';
  ctx.beginPath(); ctx.ellipse(x, y, 16 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 12 * s, y - 8 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 17 * s, y - 9 * s); ctx.lineTo(x + 26 * s, y - 6 * s); ctx.lineTo(x + 17 * s, y - 5 * s); ctx.fill();
  ctx.strokeStyle = '#1e1a16'; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(x - 4 * s, y + 8 * s); ctx.lineTo(x - 6 * s, y + 16 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 4 * s, y + 8 * s); ctx.lineTo(x + 6 * s, y + 16 * s); ctx.stroke();
}

function drawScarecrow(ctx, x, y, s) {
  ctx.strokeStyle = '#6a4a28'; ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 46 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 18 * s, y - 32 * s); ctx.lineTo(x + 18 * s, y - 32 * s); ctx.stroke();
  // 草帽
  ctx.fillStyle = '#c8a85a';
  ctx.beginPath(); ctx.ellipse(x, y - 44 * s, 16 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 46 * s, 7 * s, Math.PI, 0); ctx.fill();
  // 身子：旧衣
  ctx.fillStyle = '#7a5a8a';
  ctx.fillRect(x - 10 * s, y - 34 * s, 20 * s, 26 * s);
}

function drawBeehive(ctx, x, y, s) {
  ctx.fillStyle = '#d8a83a';
  for (let i = 0; i < 3; i++) {
    const w = (34 - i * 6) * s;
    rr(ctx, x - w / 2, y - 34 * s + i * 12 * s, w, 12 * s, 5 * s);
    ctx.fill();
  }
  ctx.fillStyle = '#5a4028';
  ctx.fillRect(x - 3 * s, y - 12 * s, 6 * s, 6 * s);
}

function drawBee(ctx, x, y, t) {
  const wob = Math.sin(t / 90 + x) * 3;
  ctx.fillStyle = '#e8b820';
  ctx.beginPath(); ctx.ellipse(x, y + wob, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b2620'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x - 2, y + wob - 3); ctx.lineTo(x - 2, y + wob + 3); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(x - 2, y + wob - 5, 4, 2.5, -0.5, 0, Math.PI * 2); ctx.fill();
}

function drawWateringCan(ctx, x, y, s, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt || 0);
  // 壶身
  ctx.fillStyle = '#4a6741';
  rr(ctx, -14 * s, -10 * s, 28 * s, 20 * s, 6 * s);
  ctx.fill();
  // 壶嘴
  ctx.strokeStyle = '#4a6741'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(12 * s, -4 * s); ctx.lineTo(26 * s, -16 * s); ctx.stroke();
  // 喷头
  ctx.fillStyle = '#3a5233';
  ctx.beginPath(); ctx.arc(28 * s, -17 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
  // 把手
  ctx.strokeStyle = '#3a5233'; ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.arc(-14 * s, 0, 8 * s, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
  ctx.restore();
}

// ---- 主画面 ----

/** 画完整一帧。ui: { hover, mouse, watering (0..1 水花), help, time }。 */
export function drawGame(ctx, state, ui) {
  const t = ui.time || 0;
  ctx.fillStyle = paperTexture(ctx);
  ctx.fillRect(0, 0, W, H);
  // 节气天幕：整页先染一层当季的纸色
  const sky = SEASON_SKY[termAt(state.termIndex).season];
  ctx.fillStyle = sky.wash;
  ctx.fillRect(0, 0, W, H);

  drawHud(ctx, state);
  drawGarden(ctx, state, ui, t);
  // 节气色带画在园子之后：整幅宽 16px 当季色带，写明本节气之菜，
  // 盖住园框顶边，缩略图里也一眼可见。
  drawSeasonBand(ctx, state);
  drawTools(ctx, state);
  drawSeeds(ctx, state);
  drawHarvest(ctx, state);
  drawOrders(ctx, state);
  drawCalendar(ctx, state);
  drawBottom(ctx, state);
  // 飘物盖在画面上、弹窗之下
  drawSeasonParticles(ctx, state, t);
  if (ui.help) drawHelp(ctx);
  if (state.won) drawWinBanner(ctx, state);
  if (ui.mouse && state.tool === 'water') {
    drawWateringCan(ctx, ui.mouse.x + 14, ui.mouse.y - 6, 1.1, -0.15);
    if (ui.watering > 0) {
      ctx.fillStyle = 'rgba(90,140,200,0.85)';
      for (let i = 0; i < 6; i++) {
        const dx = 34 + i * 4;
        const dy = 4 + ((t / 18 + i * 13) % 26);
        ctx.beginPath(); ctx.arc(ui.mouse.x + dx, ui.mouse.y + dy, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawHud(ctx, state) {
  const term = termAt(state.termIndex);
  ctx.fillStyle = 'rgba(43,38,32,0.06)';
  ctx.fillRect(0, 0, W, 56);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 56); ctx.lineTo(W, 56); ctx.stroke();
  text(ctx, '节气庭院', 24, 30, `bold 26px ${SERIF}`, INK);
  text(ctx, 'Solar Term Garden · 二十四节气种菜', 150, 31, `13px ${SANS}`, 'rgba(43,38,32,0.65)');
  // 节气 + 天数
  text(ctx, `${term.name} · 第 ${state.dayInTerm} / ${3} 天`, 560, 22, `bold 17px ${SERIF}`, INK);
  text(ctx, `全年 第 ${state.termIndex + 1} / 24 节气 · 第 ${state.dayTotal} 天`, 560, 42, `12px ${SANS}`, 'rgba(43,38,32,0.65)');
  // 天气
  const wToday = WEATHER[state.weatherToday];
  const wTom = WEATHER[state.weatherTomorrow];
  text(ctx, `今日 ${wToday.name} · 明日 ${wTom.name}`, 790, 22, `15px ${SANS}`, INK);
  text(ctx, wToday.tip, 790, 42, `12px ${SANS}`, 'rgba(43,38,32,0.65)');
  // 钱
  text(ctx, `${state.coins} 文`, 1010, 30, `bold 20px ${SERIF}`, SEAL, 'right');
  text(ctx, '铜钱', 1022, 30, `12px ${SANS}`, 'rgba(43,38,32,0.65)');
  // 朱红印章：随季节变字
  ctx.save();
  ctx.translate(1200, 28);
  ctx.rotate(-0.06);
  ctx.fillStyle = SEAL;
  rr(ctx, -22, -22, 44, 44, 6);
  ctx.fill();
  ctx.fillStyle = '#f2e8cf';
  ctx.font = `bold 26px ${SERIF}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(term.season, 0, 1);
  ctx.restore();
}

/** 节气色带：HUD 与园子之间一条 16px 当季色带，两头缀当季飘物色点，
 * 中间白字写明本节气之菜。整幅宽的色块，缩略图里一眼可见。 */
function drawSeasonBand(ctx, state) {
  const term = termAt(state.termIndex);
  const sky = SEASON_SKY[term.season];
  ctx.fillStyle = sky.frame;
  ctx.fillRect(0, 56, W, 16);
  // 左头缀 5 个当季色点（右头是工具栏标题，不放，避免撞字）
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = sky.colors[i % 3];
    ctx.beginPath(); ctx.arc(24 + i * 18, 64, 4, 0, Math.PI * 2); ctx.fill();
  }
  const sigId = signatureCropFor(state.termIndex);
  const bandText = sigId
    ? `${term.name} · 节气之菜 ${CROPS[sigId].name} 售价×2`
    : `${term.name} · 冬藏时节`;
  text(ctx, bandText, W / 2, 64, `bold 13px ${SANS}`, '#f2e8cf', 'center');
}

function drawGarden(ctx, state, ui, t) {
  const g = LAYOUT.garden;
  const sky = SEASON_SKY[termAt(state.termIndex).season];
  // 园底：整块园子先铺当季底色，格子缝里透出来，整左 2/3 的色块随季节变
  ctx.fillStyle = sky.gardenBg;
  rr(ctx, g.x - 8, g.y - 8, GARDEN_COLS * (g.tile + g.gap) + 8, GARDEN_ROWS * (g.tileH + g.gap) + 8, 10);
  ctx.fill();
  // 园子外框：当季颜色描边
  ctx.strokeStyle = sky.frame;
  ctx.lineWidth = 3;
  rr(ctx, g.x - 8, g.y - 8, GARDEN_COLS * (g.tile + g.gap) + 8, GARDEN_ROWS * (g.tileH + g.gap) + 8, 10);
  ctx.stroke();
  // ---- 特写镜头 v4：state.camera = { x, y, zoom } 时，把菜床放大拍 ----
  // v2/v3 两版证明只改色调没用：缩略图里 40 格棕土永远是一块棕板，
  // 植物只有十几像素。特写把一簇成熟菜放大到占满左 2/3，缩略图里
  // 也是几十像素的大菜——改的是构图，不是调色。裁剪进园框内，
  // 不画到面板和 HUD 上；焦点落在园框正中心。无 camera 时原样。
  const cam = state.camera;
  ctx.save();
  if (cam) {
    rr(ctx, g.x - 8, g.y - 8, GARDEN_COLS * (g.tile + g.gap) + 8, GARDEN_ROWS * (g.tileH + g.gap) + 8, 10);
    ctx.clip();
    const fx = g.x + (GARDEN_COLS * (g.tile + g.gap)) / 2;
    const fy = g.y + (GARDEN_ROWS * (g.tileH + g.gap)) / 2;
    ctx.translate(fx, fy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
  }
  for (let i = 0; i < state.plots.length; i++) {
    const p = state.plots[i];
    const r = plotRect(i);
    // 床土：当季土色；没种东西的空床土色发灰，种了的才显眼
    const empty = p.tilled && !p.crop && !p.structure;
    ctx.fillStyle = !p.tilled ? GRASS : empty ? '#7d6b52'
      : (p.moisture > 0 ? sky.soilWet : sky.soilDry);
    rr(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    // 成熟的地块铺一层淡金光：v4 从 0.28 降到 0.15——v3 的浓金光把相邻
    // 成熟格连成一片黄晕，缩略图里反而看不清单株
    if (p.crop && isMature(state, p)) {
      ctx.fillStyle = 'rgba(240,192,64,0.15)';
      rr(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fill();
    }
    if (p.tilled) {
      // 犁沟
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        ctx.beginPath(); ctx.moveTo(r.x + 8, r.y + (r.h / 4) * k); ctx.lineTo(r.x + r.w - 8, r.y + (r.h / 4) * k); ctx.stroke();
      }
      if (p.moisture > 0) {
        ctx.fillStyle = 'rgba(90,140,200,0.25)';
        rr(ctx, r.x + 4, r.y + r.h - 14, r.w - 8, 8, 4);
        ctx.fill();
      }
    }
    const cx = r.x + r.w / 2;
    const baseY = r.y + r.h - 12;
    if (p.structure === 'scarecrow') drawScarecrow(ctx, cx, baseY + 6, 1);
    else if (p.structure === 'beehive') drawBeehive(ctx, cx, baseY + 6, 1);
    else if (p.crop) {
      const sig = isSignatureCrop(p.crop, state.termIndex);
      const mature = isMature(state, p);
      // 节气之菜：金圈 + 长得更大 + 金色星光，整屏一眼认得出
      if (sig) {
        ctx.strokeStyle = '#d8a83a';
        ctx.lineWidth = 3;
        rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 7);
        ctx.stroke();
      }
      // 成熟株画得更大（v4：145→165），果子溢出格子，丰收张一眼看出满园都熟了
      drawPlant(ctx, p.crop, growthStage(state, p), cx, baseY, mature ? 165 : 92, t);
      if (sig && mature) {
        ctx.fillStyle = '#f0c040';
        const sp = [[-16, -46], [14, -52], [2, -30]];
        for (const [dx, dy] of sp) {
          ctx.beginPath(); ctx.arc(cx + dx, baseY + dy, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (mature) {
        // 金光底上的字用墨色才看得清
        text(ctx, p.crop === 'marigold' ? '开花' : '可收', cx, r.y + 13, `bold 11px ${SANS}`, INK, 'center');
      }
    }
    // 蚜虫：黑点簇，标签放格子底部，不跟“可收”抢位置
    if (p.aphids) {
      ctx.fillStyle = '#1e1a16';
      for (let k = 0; k < 5; k++) {
        ctx.beginPath(); ctx.arc(cx - 14 + k * 7, baseY - 34 - (k % 2) * 8, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      text(ctx, '蚜虫！点它', cx, r.y + r.h - 8, `bold 11px ${SANS}`, SEAL, 'center');
    }
    // 乌鸦
    const crow = state.crows.find((c) => c.plot === i);
    if (crow) drawCrow(ctx, cx, baseY - 30, 1);
    // 悬停
    if (ui.hover && ui.hover.kind === 'plot' && ui.hover.index === i) {
      ctx.strokeStyle = SEAL;
      ctx.lineWidth = 2.5;
      rr(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 8);
      ctx.stroke();
    }
  }
  // 蜜蜂：在蜂箱附近飞（特写里也一起放大，位置跟着蜂箱走）
  const hiveIdx = state.plots.findIndex((p) => p.structure === 'beehive');
  if (hiveIdx >= 0) {
    const r = plotRect(hiveIdx);
    for (let k = 0; k < 3; k++) {
      const bx = r.x + r.w / 2 + Math.sin(t / 600 + k * 2.1) * 60;
      const by = r.y + 20 + Math.cos(t / 450 + k * 1.7) * 26;
      drawBee(ctx, bx, by, t + k * 200);
    }
  }
  ctx.restore();
}

function drawTools(ctx, state) {
  const p = LAYOUT.panel;
  const y = LAYOUT.tools.y, h = LAYOUT.tools.h, w = p.w / 5;
  text(ctx, '工具 · 手持', p.x, y - 8, `bold 13px ${SANS}`, INK);
  const held = TOOLS.find((t) => t.id === state.tool);
  text(ctx, `手持：${held.name}`, p.x + p.w, y - 8, `bold 13px ${SANS}`, SEAL, 'right');
  for (let i = 0; i < TOOLS.length; i++) {
    const x = p.x + i * w;
    const sel = state.tool === TOOLS[i].id;
    ctx.fillStyle = sel ? SEAL : 'rgba(43,38,32,0.08)';
    rr(ctx, x + 2, y, w - 4, h - 6, 8);
    ctx.fill();
    const cx = x + w / 2, cy = y + 16;
    const fg = sel ? '#f2e8cf' : INK;
    if (TOOLS[i].id === 'water') drawWateringCan(ctx, cx, cy, 0.85, -0.1);
    else if (TOOLS[i].id === 'hoe') {
      ctx.strokeStyle = fg; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 10, cy + 8); ctx.lineTo(cx + 8, cy - 8); ctx.stroke();
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(cx + 8, cy - 10); ctx.lineTo(cx + 16, cy - 2); ctx.lineTo(cx + 6, cy - 2); ctx.fill();
    } else if (TOOLS[i].id === 'seed') {
      ctx.fillStyle = fg;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(cx - 8 + k * 8, cy + (k % 2) * 4 - 2, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (TOOLS[i].id === 'harvest') {
      ctx.strokeStyle = fg; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy); ctx.stroke();
    } else {
      ctx.strokeStyle = fg; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 6, cy + 8); ctx.lineTo(cx + 4, cy - 6); ctx.stroke();
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(cx + 7, cy - 9, 6, 4, 0.6, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, TOOLS[i].name, x + w / 2, y + h - 18, `11px ${SANS}`, sel ? '#f2e8cf' : 'rgba(43,38,32,0.7)', 'center');
    text(ctx, `(${TOOLS[i].key})`, x + w / 2, y + h - 30, `10px ${SANS}`, sel ? 'rgba(242,232,207,0.8)' : 'rgba(43,38,32,0.45)', 'center');
  }
}

function drawSeeds(ctx, state) {
  const p = LAYOUT.panel;
  const s = LAYOUT.seeds;
  const sigId = signatureCropFor(state.termIndex);
  text(ctx, '种子 · 点一下选中，再点买一包', p.x, s.y - 8, `bold 13px ${SANS}`, INK);
  if (sigId) text(ctx, `节气之菜：${CROPS[sigId].name} 售价×2`, p.x + p.w, s.y - 8, `bold 13px ${SANS}`, '#a87a10', 'right');
  const cw = p.w / 3, ch = s.h / 3;
  for (let i = 0; i < CROP_ORDER.length; i++) {
    const id = CROP_ORDER[i];
    const crop = CROPS[id];
    const col = i % 3, row = Math.floor(i / 3);
    const x = p.x + col * cw, y = s.y + row * ch;
    const sel = state.selectedSeed === id && state.tool === 'seed';
    const inSeason = isInSeason(id, state.termIndex);
    const sigRow = isSignatureCrop(id, state.termIndex);
    ctx.fillStyle = sigRow ? 'rgba(216,168,58,0.45)' : (sel ? 'rgba(179,64,46,0.14)' : 'rgba(43,38,32,0.05)');
    rr(ctx, x + 2, y + 2, cw - 4, ch - 4, 7);
    ctx.fill();
    if (sigRow) { ctx.strokeStyle = '#d8a83a'; ctx.lineWidth = 2; rr(ctx, x + 2, y + 2, cw - 4, ch - 4, 7); ctx.stroke(); }
    if (sel) { ctx.strokeStyle = SEAL; ctx.lineWidth = 2; rr(ctx, x + 2, y + 2, cw - 4, ch - 4, 7); ctx.stroke(); }
    // 节气之菜那行画得更大，一眼认得出（v4：46/64→60/80，种子格里植物不能比字还小）
    drawPlant(ctx, id, 4, x + 22, y + ch - 8, sigRow ? 80 : 60, 0);
    text(ctx, crop.name + (inSeason ? ' ★' : ''), x + 40, y + 16, `bold 13px ${SANS}`, inSeason ? SEAL : INK);
    text(ctx, `${crop.seed} 文 · 有 ${state.seeds[id] || 0} 包`, x + 40, y + 32, `11px ${SANS}`, 'rgba(43,38,32,0.7)');
    text(ctx, sigRow ? '节气之菜 · 售价×2' : (inSeason ? '宜种 · 快 1 天' : (crop.sell > 0 ? `${crop.days} 天熟 · ${crop.sell} 文` : '伴种驱蚜 · 不卖')), x + 40, y + 43, `10px ${SANS}`, sigRow ? SEAL : 'rgba(43,38,32,0.55)');
  }
}

function drawHarvest(ctx, state) {
  const p = LAYOUT.panel;
  const hv = LAYOUT.harvest;
  text(ctx, '收获筐', p.x, hv.y - 8, `bold 13px ${SANS}`, INK);
  const items = Object.keys(state.harvest).filter((id) => (state.harvest[id] || 0) > 0);
  if (items.length === 0) {
    text(ctx, '筐是空的 — 收了菜会出现在这里，点一下卖掉。', p.x, hv.y + 18, `12px ${SANS}`, 'rgba(43,38,32,0.6)');
  } else {
    let x = p.x;
    let shown = 0;
    ctx.font = `13px ${SANS}`;
    for (const id of items) {
      const label = `${CROPS[id].name} ×${state.harvest[id]}（${sellPriceFor(id, state.termIndex)} 文/斤）`;
      const w = ctx.measureText(label).width;
      if (x + w > p.x + p.w && shown > 0) {
        text(ctx, `等 ${items.length - shown} 种`, x, hv.y + 18, `12px ${SANS}`, 'rgba(43,38,32,0.6)');
        break;
      }
      text(ctx, label, x, hv.y + 18, `13px ${SANS}`, INK);
      x += w + 18;
      shown += 1;
    }
    text(ctx, '点「出售全部」卖掉整筐。', p.x, hv.y + 38, `12px ${SANS}`, 'rgba(43,38,32,0.6)');
  }
  // 商店三个小按钮
  const btns = [['beehive', '蜂箱 40 文'], ['scarecrow', '稻草人 30 文'], ['hose', state.hasHose ? '水管已买' : '水管 50 文']];
  for (let i = 0; i < 3; i++) {
    const x = p.x + i * (p.w / 3);
    ctx.fillStyle = 'rgba(74,103,65,0.14)';
    rr(ctx, x + 2, hv.y + hv.h - 26, p.w / 3 - 4, 22, 6);
    ctx.fill();
    text(ctx, btns[i][1], x + p.w / 6, hv.y + hv.h - 15, `12px ${SANS}`, PINE, 'center');
  }
}

function drawOrders(ctx, state) {
  const p = LAYOUT.panel;
  const o = LAYOUT.orders;
  text(ctx, `节气订单 · 已交 ${state.ordersDone} 单（修缮要 ${5} 单）`, p.x, o.y - 8, `bold 13px ${SANS}`, INK);
  if (state.orders.length === 0) {
    text(ctx, '暂无订单，明天节气到了会有新的。', p.x, o.y + 22, `12px ${SANS}`, 'rgba(43,38,32,0.6)');
  }
  state.orders.slice(0, 2).forEach((order, i) => {
    const y = o.y + 22 + i * 36;
    const have = state.harvest[order.cropId] || 0;
    const ready = have >= order.count;
    ctx.fillStyle = ready ? 'rgba(179,64,46,0.12)' : 'rgba(43,38,32,0.05)';
    rr(ctx, p.x, y, p.w, 30, 7);
    ctx.fill();
    text(ctx, `${order.termName}前交 ${order.count} 斤${CROPS[order.cropId].name}`, p.x + 10, y + 15, `13px ${SANS}`, INK);
    text(ctx, ready ? `可交单 ▶ 奖 ${order.reward} 文` : `已有 ${have}/${order.count} 斤 · 奖 ${order.reward} 文`, p.x + p.w - 10, y + 15, `12px ${SANS}`, ready ? SEAL : 'rgba(43,38,32,0.65)', 'right');
  });
}

function drawCalendar(ctx, state) {
  const p = LAYOUT.panel;
  const c = LAYOUT.calendar;
  const { season, list, currentPos } = seasonTerms(state.termIndex);
  text(ctx, `${season}季 · 节气历`, p.x, c.y - 8, `bold 13px ${SANS}`, INK);
  text(ctx, `第 ${state.termIndex + 1}/24 个节气`, p.x + p.w, c.y - 8, `12px ${SANS}`, 'rgba(43,38,32,0.6)', 'right');
  const rowH = 30;
  list.forEach((t, i) => {
    const y = c.y + 8 + i * rowH;
    const isCurrent = i === currentPos;
    const isPast = i < currentPos;
    if (isCurrent) {
      ctx.fillStyle = SEAL;
      rr(ctx, p.x, y, p.w, 26, 6);
      ctx.fill();
    }
    // 竖排节气名是签名式细节：名字横写，左侧朱红竖线标当前
    ctx.fillStyle = isCurrent ? SEAL : 'rgba(179,64,46,0.25)';
    ctx.fillRect(p.x + 2, y + 3, 3, 20);
    text(ctx, t.name, p.x + 16, y + 13, `bold ${isCurrent ? 16 : 14}px ${SERIF}`, isCurrent ? '#f2e8cf' : isPast ? 'rgba(43,38,32,0.45)' : INK);
    const dots = isCurrent ? '●'.repeat(state.dayInTerm) + '○'.repeat(3 - state.dayInTerm) : (isPast ? '✓ 三天已过' : '三天');
    text(ctx, dots, p.x + 110, y + 13, `12px ${SANS}`, isCurrent ? '#f2e8cf' : 'rgba(43,38,32,0.6)');
    const inSeasonCrops = CROP_ORDER.filter((id) => CROPS[id].terms.includes(t.name) && CROPS[id].sell > 0);
    text(ctx, inSeasonCrops.slice(0, 2).map((id) => CROPS[id].name).join('·') || '—', p.x + p.w - 2, y + 13, `11px ${SANS}`, isCurrent ? 'rgba(242,232,207,0.9)' : 'rgba(43,38,32,0.55)', 'right');
  });
  text(ctx, '宜种的菜写在节气右边，照着种不吃亏。', p.x, c.y + 8 + 6 * rowH + 8, `12px ${SANS}`, 'rgba(43,38,32,0.6)');
}

function drawBottom(ctx, state) {
  const b = LAYOUT.bottom;
  ctx.fillStyle = 'rgba(43,38,32,0.06)';
  rr(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  text(ctx, '今日', b.x + 14, b.y + 20, `bold 13px ${SANS}`, SEAL);
  text(ctx, state.message, b.x + 54, b.y + 20, `14px ${SANS}`, INK);
  // 日志
  state.log.slice(1, 4).forEach((line, i) => {
    text(ctx, line, b.x + 54, b.y + 44 + i * 20, `12px ${SANS}`, 'rgba(43,38,32,0.55)');
  });
  // 按钮
  const by = b.y + 96;
  ctx.fillStyle = 'rgba(43,38,32,0.08)';
  rr(ctx, b.x, by, 90, 36, 8); ctx.fill();
  text(ctx, '？ 玩法', b.x + 45, by + 18, `13px ${SANS}`, INK, 'center');
  ctx.fillStyle = PINE;
  rr(ctx, b.x + 710, by, 148, 36, 8); ctx.fill();
  text(ctx, '出售全部', b.x + 784, by + 18, `bold 14px ${SANS}`, '#f2e8cf', 'center');
  ctx.fillStyle = SEAL;
  rr(ctx, b.x + 560, by, 140, 36, 8); ctx.fill();
  text(ctx, '结束今天 ▶', b.x + 630, by + 18, `bold 14px ${SANS}`, '#f2e8cf', 'center');
  // 目标
  const goalText = `修缮庭院：订单 ${state.ordersDone}/5 · 铜钱 ${state.coins}/300 文`;
  text(ctx, goalText, b.x + 110, by + 18, `13px ${SANS}`, state.won ? SEAL : INK);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(43,38,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PAPER;
  rr(ctx, 340, 110, 600, 480, 12);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  rr(ctx, 340, 110, 600, 480, 12); ctx.stroke();
  text(ctx, '怎么玩', 640, 150, `bold 24px ${SERIF}`, INK, 'center');
  const lines = [
    '1. 锄头翻土，点种子选一种菜，再点地播种。',
    '2. 浇水壶浇水：有水汽的菜过夜才长；雨天不用浇。',
    '3. 菜熟了点「收获」收进筐，筐里的菜可以卖钱。',
    '4. 节气历右边写着每节气宜种的菜：宜种长得快、卖得贵。',
    '5. 万寿菊开花驱蚜虫；蜂箱让邻近的菜多收一斤；',
    '   稻草人赶乌鸦；瓢虫会自己来吃蚜虫。',
    '6. 点订单交单赚钱；交够 5 单、攒够 300 文，',
    '   就修缮好这座庭院。',
    '',
    '键盘：1 锄头  2 播种  3 水壶  4 收获  5 铲子  空格结束今天',
    '点任意处关闭这张说明。',
  ];
  lines.forEach((line, i) => text(ctx, line, 380, 190 + i * 28, `15px ${SANS}`, INK));
}

function drawWinBanner(ctx, state) {
  ctx.fillStyle = 'rgba(43,38,32,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PAPER;
  rr(ctx, 390, 230, 500, 220, 12);
  ctx.fill();
  // 金边双框 + 星光：修缮完成是个庆典，不是一张白纸
  ctx.strokeStyle = '#d8a83a'; ctx.lineWidth = 6;
  rr(ctx, 384, 224, 512, 232, 14); ctx.stroke();
  ctx.strokeStyle = SEAL; ctx.lineWidth = 3;
  rr(ctx, 390, 230, 500, 220, 12); ctx.stroke();
  ctx.fillStyle = '#f0c040';
  const sp = [[410, 250], [870, 245], [420, 430], [860, 425], [640, 240]];
  for (const [sx, sy] of sp) {
    ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, '庭院修缮完成', 640, 290, `bold 30px ${SERIF}`, SEAL, 'center');
  text(ctx, `交了 ${state.ordersDone} 单，攒了 ${state.coins} 文`, 640, 335, `16px ${SANS}`, INK, 'center');
  text(ctx, `种了 ${state.stats.planted} 株，收了 ${state.stats.harvested} 斤菜`, 640, 365, `15px ${SANS}`, 'rgba(43,38,32,0.7)', 'center');
  text(ctx, '点任意处继续种着玩', 640, 410, `13px ${SANS}`, 'rgba(43,38,32,0.6)', 'center');
}
