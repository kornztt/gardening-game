// state.js — 节气庭院的全部玩法状态与规则（纯逻辑，不碰 DOM，可被 probe 直接跑）。
// 地块、土壤水汽跨天保留、节气加成、害虫与伴种、蜂箱授粉、订单与修缮目标都在这里。

import {
  GARDEN_COLS, GARDEN_ROWS, CROPS, START_COINS, START_SEEDS,
  GOAL_ORDERS, GOAL_COINS, SHOP,
} from './config.js';
import { termAt, isInSeason, growthDaysFor, sellPriceFor, advanceDay } from './terms.js';

/** 小随机数：mulberry32，可播种，截图与 probe 共用确定性。 */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function plotCount() {
  return GARDEN_COLS * GARDEN_ROWS;
}

export function plotIndex(col, row) {
  return row * GARDEN_COLS + col;
}

export function plotColRow(index) {
  return { col: index % GARDEN_COLS, row: Math.floor(index / GARDEN_COLS) };
}

export function emptyPlot() {
  return { tilled: false, moisture: 0, crop: null, growth: 0, plantedTerm: -1, aphids: false, structure: null };
}

export function newGameState(seed = 20261202) {
  const state = {
    seed,
    coins: START_COINS,
    seeds: { ...START_SEEDS },
    harvest: {},           // cropId -> 斤数
    plots: Array.from({ length: plotCount() }, () => emptyPlot()),
    termIndex: 0,          // 立春
    dayInTerm: 1,
    dayTotal: 1,
    weatherToday: 'sunny',
    weatherTomorrow: 'cloudy',
    tool: 'water',
    selectedSeed: 'bokchoy',
    hasHose: false,
    orders: [],
    ordersDone: 0,
    message: '立春到了，先翻土，再播种，浇上水。',
    log: [],
    won: false,
    yearDone: false,
    nextOrderId: 1,
    bees: [],              // 授粉蜜蜂 {x, y, tx, ty}，渲染用
    crows: [],             // 停在成熟菜上的乌鸦 {plot}
    stats: { planted: 0, watered: 0, harvested: 0, sold: 0, orders: 0 },
  };
  state.orders.push(makeOrder(state, seed));
  state.orders.push(makeOrder(state, seed + 7));
  return state;
}

/** 邻近地块（含斜角），曼哈顿或切比雪夫距离内。 */
export function neighborsOf(index, radius = 1) {
  const { col, row } = plotColRow(index);
  const out = [];
  for (let r = row - radius; r <= row + radius; r++) {
    for (let c = col - radius; c <= col + radius; c++) {
      if (c === col && r === row) continue;
      if (c < 0 || c >= GARDEN_COLS || r < 0 || r >= GARDEN_ROWS) continue;
      out.push(plotIndex(c, r));
    }
  }
  return out;
}

export function marigoldNearby(state, index) {
  return neighborsOf(index, 1).some((i) => state.plots[i].crop === 'marigold' && state.plots[i].growth >= growthDaysFor('marigold', state.termIndex));
}

export function beehiveNearby(state, index, radius = 2) {
  return neighborsOf(index, radius).some((i) => state.plots[i].structure === 'beehive');
}

export function scarecrowNearby(state, index, radius = 2) {
  return neighborsOf(index, radius).some((i) => state.plots[i].structure === 'scarecrow');
}

export function isMature(state, plot) {
  if (!plot.crop) return false;
  return plot.growth >= growthDaysFor(plot.crop, plot.plantedTerm);
}

export function growthStage(state, plot) {
  if (!plot.crop) return -1;
  const days = growthDaysFor(plot.crop, plot.plantedTerm);
  const frac = plot.growth / days;
  if (frac <= 0) return 0;
  if (frac < 0.4) return 1;
  if (frac < 0.75) return 2;
  if (frac < 1) return 3;
  return 4;
}

function say(state, text) {
  state.message = text;
  state.log.unshift(text);
  if (state.log.length > 4) state.log.pop();
}

// ---- 玩家操作：每个都立即生效并给一句话反馈 ----

export function tillPlot(state, index) {
  const p = state.plots[index];
  if (p.tilled) return say(state, '这块地已经翻过了。');
  if (p.structure) return say(state, '这里放着东西，先铲掉再翻。');
  p.tilled = true;
  say(state, '翻好一床土，可以播种了。');
}

export function plantSeed(state, index) {
  const p = state.plots[index];
  const id = state.selectedSeed;
  const crop = CROPS[id];
  if (!p.tilled) return say(state, '先用锄头翻土再播种。');
  if (p.crop || p.structure) return say(state, '这格已经有东西了。');
  if ((state.seeds[id] || 0) <= 0) return say(state, `${crop.name}种子没了，去买一点吧。`);
  state.seeds[id] -= 1;
  p.crop = id;
  p.growth = 0;
  p.plantedTerm = state.termIndex;
  state.stats.planted += 1;
  const bonus = isInSeason(id, state.termIndex) ? '正值宜种节气，长得快、卖得贵。' : '不在宜种节气，也能长，只是慢一点。';
  say(state, `种下${crop.name}。${bonus}`);
}

export function waterPlot(state, index) {
  const targets = [index];
  if (state.hasHose) {
    const { col, row } = plotColRow(index);
    if (col + 1 < GARDEN_COLS) targets.push(plotIndex(col + 1, row));
    if (col - 1 >= 0) targets.push(plotIndex(col - 1, row));
  }
  let n = 0;
  for (const i of targets) {
    const p = state.plots[i];
    if (!p.tilled || p.moisture >= 2) continue;
    p.moisture = 2;
    n += 1;
  }
  if (n === 0) return say(state, '这里不用浇：要么没翻土，要么已经浇透了。');
  state.stats.watered += n;
  say(state, n > 1 ? `水管一次浇了 ${n} 格，土都喝饱了。` : '浇透了，今晚菜能长一截。');
}

export function harvestPlot(state, index) {
  const p = state.plots[index];
  if (!p.crop) return say(state, '这里没种东西。');
  if (!isMature(state, p)) {
    const days = growthDaysFor(p.crop, p.plantedTerm);
    return say(state, `${CROPS[p.crop].name}还没熟，再长 ${days - p.growth} 天。`);
  }
  let yield_ = 1;
  if (beehiveNearby(state, index)) yield_ += 1; // 蜜蜂授粉 +1
  if (p.crop === 'marigold') {
    // 万寿菊开花后留在地里继续驱蚜，不收。
    return say(state, '万寿菊开着花，留着它驱蚜虫。');
  }
  state.harvest[p.crop] = (state.harvest[p.crop] || 0) + yield_;
  state.stats.harvested += yield_;
  const name = CROPS[p.crop].name;
  state.plots[index] = { ...emptyPlot(), tilled: true, moisture: p.moisture };
  say(state, yield_ > 1 ? `收了 ${yield_} 斤${name}，蜜蜂授粉多收了一斤。` : `收了 1 斤${name}，放进筐里了。`);
}

export function clearPlot(state, index) {
  const p = state.plots[index];
  if (!p.tilled && !p.crop && !p.structure) return say(state, '这里本来就是空地。');
  state.plots[index] = emptyPlot();
  say(state, '清掉一格，重新来过。');
}

export function buySeeds(state, cropId, count = 1) {
  const crop = CROPS[cropId];
  const cost = crop.seed * count;
  if (state.coins < cost) return say(state, `钱不够，${crop.name}种子 ${cost} 文一包。`);
  state.coins -= cost;
  state.seeds[cropId] = (state.seeds[cropId] || 0) + count;
  say(state, `买了 ${count} 包${crop.name}种子，花了 ${cost} 文。`);
}

export function placeStructure(state, index, kind) {
  const p = state.plots[index];
  const item = SHOP[kind];
  if (state.coins < item.cost) return say(state, `钱不够，${item.name}要 ${item.cost} 文。`);
  if (!p.tilled) return say(state, '先翻土，再放东西。');
  if (p.crop || p.structure) return say(state, '这格已经有东西了。');
  state.coins -= item.cost;
  p.structure = kind;
  say(state, `${item.name}放好了。${item.tip}`);
}

export function sellHarvest(state, cropId) {
  const n = state.harvest[cropId] || 0;
  if (n <= 0) return say(state, '筐里没有这个菜。');
  const price = sellPriceFor(cropId, state.termIndex);
  const total = n * price;
  state.coins += total;
  state.harvest[cropId] = 0;
  state.stats.sold += n;
  say(state, `卖了 ${n} 斤${CROPS[cropId].name}，得了 ${total} 文。`);
  checkGoal(state);
}

export function sellAllHarvest(state) {
  let total = 0;
  let kinds = 0;
  for (const id of Object.keys(state.harvest)) {
    const n = state.harvest[id] || 0;
    if (n <= 0) continue;
    total += n * sellPriceFor(id, state.termIndex);
    state.stats.sold += n;
    state.harvest[id] = 0;
    kinds += 1;
  }
  if (kinds === 0) return say(state, '筐是空的，先去收菜。');
  state.coins += total;
  say(state, `一筐菜全卖了，得了 ${total} 文。`);
  checkGoal(state);
}

// ---- 订单 ----

export function makeOrder(state, salt = 0) {
  const rng = makeRng(state.seed + state.dayTotal * 31 + salt + state.nextOrderId * 17);
  const sellable = Object.keys(CROPS).filter((id) => CROPS[id].sell > 0);
  const cropId = sellable[Math.floor(rng() * sellable.length)];
  const count = 2 + Math.floor(rng() * 3); // 2..4 斤
  const reward = 40 + Math.floor(rng() * 51);
  const term = termAt(state.termIndex + 1 + Math.floor(rng() * 2));
  return {
    id: state.nextOrderId++,
    cropId,
    count,
    reward,
    termName: term.name,
    done: false,
  };
}

export function deliverOrder(state, orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order || order.done) return say(state, '这单已经交过了。');
  const have = state.harvest[order.cropId] || 0;
  if (have < order.count) {
    return say(state, `还差 ${order.count - have} 斤${CROPS[order.cropId].name}，先去种。`);
  }
  state.harvest[order.cropId] -= order.count;
  state.coins += order.reward;
  order.done = true;
  state.ordersDone += 1;
  state.stats.orders += 1;
  say(state, `交了 ${order.count} 斤${CROPS[order.cropId].name}，订单结了 ${order.reward} 文。`);
  state.orders = state.orders.filter((o) => !o.done);
  if (state.orders.length < 2) state.orders.push(makeOrder(state, 101));
  checkGoal(state);
}

export function checkGoal(state) {
  if (!state.won && state.ordersDone >= GOAL_ORDERS && state.coins >= GOAL_COINS) {
    state.won = true;
    say(state, '修缮庭院的目标达到了！朱门、青瓦、菜畦都齐了。');
  }
}

// ---- 天气 ----

export function rollWeather(state, rng) {
  const term = termAt(state.termIndex);
  const season = term.season;
  const r = rng();
  if (season === '冬' && r < 0.18) return 'frost';
  if (season === '春' && r < 0.35) return 'rain';
  if (season === '夏' && r < 0.28) return 'rain';
  if (r < 0.12) return 'rain';
  if (r < 0.35) return 'cloudy';
  return 'sunny';
}

// ---- 过一天：天气先生效，再生长、水汽、害虫、节气 ----

export function endDay(state, rng = makeRng(state.seed + state.dayTotal * 7919)) {
  const weather = state.weatherToday;
  const term = termAt(state.termIndex);

  // 雨天：全园浇透；霜冻：幼苗掉 1 生长。
  for (const p of state.plots) {
    if (!p.tilled) continue;
    if (weather === 'rain') p.moisture = 2;
  }
  // 生长：有水汽才长；蚜虫的地块不长。
  for (let i = 0; i < state.plots.length; i++) {
    const p = state.plots[i];
    if (!p.crop || p.structure) continue;
    if (weather === 'frost' && !isMature(state, p)) {
      p.growth = Math.max(0, p.growth - 1);
      continue;
    }
    if (p.moisture > 0 && !p.aphids) p.growth += 1;
  }
  // 水汽：晴天干 1 格，阴天干 0 格（留到明天），雨天已浇满。
  for (const p of state.plots) {
    if (weather === 'sunny') p.moisture = Math.max(0, p.moisture - 1);
  }
  // 害虫：蚜虫找没万寿菊护着的菜；乌鸦盯成熟的菜（稻草人护 2 格）。
  // 昨夜来的乌鸦先偷（玩家有一整天时间赶走或立稻草人），再招新乌鸦留到明夜。
  for (const crow of state.crows) {
    const p = state.plots[crow.plot];
    if (p && p.crop && isMature(state, p) && !scarecrowNearby(state, crow.plot)) {
      const name = CROPS[p.crop].name;
      state.plots[crow.plot] = { ...emptyPlot(), tilled: true, moisture: p.moisture };
      say(state, `乌鸦叼走了一株${name}！稻草人能赶走它们。`);
    }
  }
  state.crows = [];
  spawnPests(state, rng);
  // 瓢虫吃蚜虫：有蚜虫的地块一半几率被瓢虫清理。
  for (const p of state.plots) {
    if (p.aphids && rng() < 0.5) {
      p.aphids = false;
      say(state, '瓢虫来了，把蚜虫吃干净了。');
    }
  }

  // 推进一天 / 节气。
  const next = advanceDay(state.termIndex, state.dayInTerm);
  state.termIndex = next.termIndex;
  state.dayInTerm = next.dayInTerm;
  state.dayTotal += 1;
  state.weatherToday = state.weatherTomorrow;
  state.weatherTomorrow = rollWeather(state, rng);
  if (state.dayInTerm === 1) {
    say(state, `${termAt(state.termIndex).name}到了，${seasonAdvice(termAt(state.termIndex))}`);
    if (state.orders.length < 3 && rng() < 0.7) state.orders.push(makeOrder(state, 55));
  }
  if (state.termIndex >= 24 && !state.yearDone) {
    state.yearDone = true;
    say(state, '一年过去了，大寒已过，新一年的庭院照样可以种。');
    state.termIndex = 0;
  }
  return state;
}

function seasonAdvice(term) {
  const tips = {
    春: '春菜宜种，雨水多，少浇点。',
    夏: '夏瓜正当时，记得天天浇水。',
    秋: '秋萝卜好价，霜降前收完。',
    冬: '冬天种得少，留神霜冻伤苗。',
  };
  return tips[term.season] || '';
}

function spawnPests(state, rng) {
  // 蚜虫：每块有菜的地 8% 几率；有开花万寿菊邻着则免疫。
  for (let i = 0; i < state.plots.length; i++) {
    const p = state.plots[i];
    if (!p.crop || p.crop === 'marigold' || p.aphids) continue;
    if (marigoldNearby(state, i)) continue;
    if (rng() < 0.08) p.aphids = true;
  }
  // 乌鸦：成熟的菜每株 6% 几率引来一只。
  for (let i = 0; i < state.plots.length; i++) {
    const p = state.plots[i];
    if (!p.crop || !isMature(state, p)) continue;
    if (rng() < 0.06) state.crows.push({ plot: i });
  }
}

/** 点一只蚜虫 / 赶一只乌鸦（点地块上的虫子）。 */
export function swatPest(state, index) {
  const p = state.plots[index];
  if (p.aphids) {
    p.aphids = false;
    say(state, '捏掉了蚜虫，菜又能长了。');
    return true;
  }
  return false;
}

/** 工具点击一格：按当前工具分发。 */
export function applyTool(state, index) {
  if (state.won) return say(state, '庭院已经修缮好了，可以继续种着玩。');
  switch (state.tool) {
    case 'hoe': return tillPlot(state, index);
    case 'seed': return plantSeed(state, index);
    case 'water': return waterPlot(state, index);
    case 'harvest': return harvestPlot(state, index);
    case 'shovel': return clearPlot(state, index);
    default: return tillPlot(state, index);
  }
}
