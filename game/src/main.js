// main.js — 入口：开局、动画循环、鼠标键盘接线。
// 第一帧在 load 后同步画出，截图工具直接拍到完整画面。

import { W, H, drawGame, pickAt, plotRect } from './render.js';
import { stateForUrl } from './shots.js';
import { toLogical, handleClick, handlePlaceClick, handleKey } from './input.js';
import { endDay, makeRng } from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261202);
const state = stateForUrl(location.search, seed);
const rng = makeRng(seed + 5);

const ui = {
  hover: null,
  mouse: null,
  watering: 0,
  help: false,
  placing: null,
  time: 0,
};

// 截图模式：把水壶光标定在一株成熟菜上、水花定格，
// 让截图里一眼看到“手持浇水壶在浇水”。只影响 ?shot= 的摆拍，正常游玩不受影响。
// v4：特写镜头（state.camera）时不放水壶——水壶按逻辑坐标画，特写下会飘在错位上。
const shotMode = params.has('shot');
if (shotMode && state.tool === 'water' && !state.camera) {
  const r = plotRect(1);
  ui.mouse = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  ui.hover = { kind: 'plot', index: 1 };
  ui.watering = 1;
}

function announce() {
  if (!statusEl) return;
  statusEl.textContent = `${state.message} 现在是${state.termIndex + 1}个节气第${state.dayInTerm}天，${state.coins}文。`;
}

function frame(now) {
  ui.time = now || 0;
  if (ui.watering > 0 && !shotMode) ui.watering = Math.max(0, ui.watering - 0.05);
  drawGame(ctx, state, ui);
  requestAnimationFrame(frame);
}

canvas.addEventListener('mousemove', (e) => {
  const p = toLogical(canvas, e.clientX, e.clientY);
  ui.mouse = p;
  ui.hover = pickAt(p.x, p.y);
  canvas.style.cursor = ui.hover.kind === 'none' ? 'default' : 'pointer';
});

canvas.addEventListener('mouseleave', () => {
  ui.mouse = null;
  ui.hover = null;
});

canvas.addEventListener('click', (e) => {
  const p = toLogical(canvas, e.clientX, e.clientY);
  if (ui.placing) {
    handlePlaceClick(state, ui, p.x, p.y);
  } else {
    handleClick(state, ui, p.x, p.y);
  }
  announce();
});

window.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
  if (handleKey(state, ui, e.key)) announce();
});

// 每天收摊时蜂群归巢：这里只留一个轻量环境动画——
// 蜜蜂位置由 render 按时间算，不占状态。
drawGame(ctx, state, ui);
announce();
requestAnimationFrame(frame);

// 让 probe 与截图脚本能读到当前状态（不影响玩法）。
window.__garden = { state, ui };
export { state, ui, endDay };
