// input.js — 鼠标与键盘：把屏幕坐标换成游戏操作。
// 只做翻译：点什么、按什么键，实际改状态的是 state.js 的函数。

import { W, H, pickAt } from './render.js';
import {
  applyTool, endDay, sellAllHarvest, deliverOrder, buySeeds, placeStructure,
  swatPest, makeRng,
} from './state.js';
import { TOOLS, CROPS } from './config.js';
import { sfx, setMuted, isMuted } from './sound.js';

/** canvas 像素 -> 逻辑坐标（canvas 固定 1280×720，CSS 可能缩放）。 */
export function toLogical(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * W,
    y: ((clientY - rect.top) / rect.height) * H,
  };
}

/**
 * 点击处理。返回 true 表示点中了可操作的东西。
 * ui: { help, mouse, watering }，由 main.js 传进来并就地改。
 */
export function handleClick(state, ui, x, y) {
  if (ui.help) { ui.help = false; return true; }
  if (state.won) { state.won = false; return true; }
  const hit = pickAt(x, y);
  if (hit.kind === 'none') return false;
  if (hit.kind === 'plot') {
    const plot = state.plots[hit.index];
    if (plot.aphids) {
      swatPest(state, hit.index);
      sfx.pest();
      return true;
    }
    const before = state.message;
    applyTool(state, hit.index);
    if (state.tool === 'water') { ui.watering = 1; sfx.water(); }
    else if (state.tool === 'seed' && state.message !== before) sfx.plant();
    else if (state.tool === 'harvest' && state.message !== before) sfx.harvest();
    else if (state.tool === 'hoe') sfx.till();
    return true;
  }
  if (hit.kind === 'tool') {
    state.tool = hit.tool;
    return true;
  }
  if (hit.kind === 'seed') {
    if (state.selectedSeed === hit.crop && state.tool === 'seed') {
      buySeeds(state, hit.crop, 1); // 再点一次：买一包
    } else {
      state.selectedSeed = hit.crop;
      state.tool = 'seed';
      state.message = `拿起${CROPS[hit.crop].name}种子，点一块翻好的地播下。再点一次买一包。`;
    }
    return true;
  }
  if (hit.kind === 'shop') {
    if (hit.item === 'hose') {
      if (state.hasHose) return true;
      if (state.coins < 50) return true;
      state.coins -= 50;
      state.hasHose = true;
      state.message = '水管接好了，水壶一次浇三格。';
      sfx.coin();
      return true;
    }
    // 蜂箱 / 稻草人：先选一种，再点一块翻好的地放下。
    ui.placing = hit.item;
    state.message = hit.item === 'beehive'
      ? '点一块翻好的空地放蜂箱。'
      : '点一块翻好的空地立稻草人。';
    return true;
  }
  if (hit.kind === 'order') {
    const order = state.orders[hit.slot];
    if (order) {
      const before = state.coins;
      deliverOrder(state, order.id);
      if (state.coins > before) sfx.coin();
      if (state.won) sfx.win();
    }
    return true;
  }
  if (hit.kind === 'endday') {
    endDay(state);
    sfx.day();
    if (state.won) sfx.win();
    return true;
  }
  if (hit.kind === 'sellall') {
    const before = state.coins;
    sellAllHarvest(state);
    if (state.coins > before) sfx.coin();
    return true;
  }
  if (hit.kind === 'help') {
    ui.help = true;
    return true;
  }
  return false;
}

/** 点地块放蜂箱 / 稻草人（shop 点后进入 placing 模式）。 */
export function handlePlaceClick(state, ui, x, y) {
  if (!ui.placing) return false;
  const hit = pickAt(x, y);
  if (hit.kind !== 'plot') { ui.placing = null; return true; }
  placeStructure(state, hit.index, ui.placing);
  ui.placing = null;
  return true;
}

/** 键盘：1-5 换工具，空格结束今天，H 帮助，M 静音。 */
export function handleKey(state, ui, key) {
  if (key === ' ') {
    endDay(state);
    sfx.day();
    return true;
  }
  if (key === 'h' || key === 'H' || key === '?') { ui.help = !ui.help; return true; }
  if (key === 'm' || key === 'M') {
    setMuted(!isMuted());
    state.message = isMuted() ? '声音关了，按 M 再打开。' : '声音开了。';
    return true;
  }
  const tool = TOOLS.find((t) => t.key === key);
  if (tool) { state.tool = tool.id; return true; }
  return false;
}

export { makeRng };
