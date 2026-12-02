// shots.js — 截图预设：?shot=start|play|harvest|order&seed=N
// 只摆状态，不改规则：每个预设都是一局真实进行到的样子，
// 菜床多阶段、浇水壶在手、种子与收获库存、节气历同屏可见。

import { CROPS } from './config.js';
import { newGameState, plotIndex, makeRng, endDay } from './state.js';
import { growthDaysFor } from './terms.js';

/** 在一格里种下指定作物并长到指定阶段（阶段按天数折算）。 */
function plantAt(state, col, row, cropId, stage) {
  const i = plotIndex(col, row);
  const p = state.plots[i];
  p.tilled = true;
  p.moisture = stage >= 4 ? 1 : 2;
  p.crop = cropId;
  p.plantedTerm = state.termIndex;
  const days = growthDaysFor(cropId, state.termIndex);
  p.growth = stage === 0 ? 0 : stage === 1 ? 1 : stage === 2 ? Math.ceil(days * 0.5) : stage === 3 ? days - 1 : days;
}

function tillAt(state, col, row, moisture = 0) {
  const p = state.plots[plotIndex(col, row)];
  p.tilled = true;
  p.moisture = moisture;
}

/** 开局：立春第 1 天，刚翻好土、播下第一茬，多阶段同屏。 */
function shotStart(state) {
  state.tool = 'water';
  plantAt(state, 0, 0, 'bokchoy', 1);
  plantAt(state, 1, 0, 'bokchoy', 2);
  plantAt(state, 2, 0, 'bokchoy', 4);
  plantAt(state, 3, 0, 'radish', 1);
  plantAt(state, 4, 0, 'radish', 3);
  plantAt(state, 5, 0, 'bean', 2);
  plantAt(state, 6, 0, 'bean', 4);
  plantAt(state, 7, 0, 'marigold', 4);
  plantAt(state, 0, 1, 'cucumber', 1);
  plantAt(state, 1, 1, 'cucumber', 3);
  plantAt(state, 2, 1, 'tomato', 2);
  plantAt(state, 3, 1, 'tomato', 4);
  plantAt(state, 4, 1, 'corn', 1);
  plantAt(state, 5, 1, 'corn', 3);
  plantAt(state, 6, 1, 'pumpkin', 2);
  plantAt(state, 7, 1, 'eggplant', 4);
  tillAt(state, 0, 2, 2);
  tillAt(state, 1, 2, 2);
  tillAt(state, 2, 2, 0);
  tillAt(state, 3, 2, 0);
  plantAt(state, 4, 2, 'bokchoy', 1);
  plantAt(state, 5, 2, 'radish', 2);
  plantAt(state, 6, 2, 'bean', 0);
  plantAt(state, 7, 2, 'cucumber', 1);
  plantAt(state, 0, 3, 'tomato', 0);
  plantAt(state, 1, 3, 'corn', 1);
  plantAt(state, 2, 3, 'pumpkin', 0);
  plantAt(state, 3, 3, 'eggplant', 1);
  tillAt(state, 4, 3, 1);
  tillAt(state, 5, 3, 1);
  plantAt(state, 6, 3, 'marigold', 2);
  tillAt(state, 7, 3, 0);
  for (let c = 0; c < 8; c++) tillAt(state, c, 4, c % 2);
  // v4：开局那张底下两行别留大片空棕土——补几株刚播的嫩芽，仍是第 1 天的样子
  plantAt(state, 0, 4, 'bokchoy', 1);
  plantAt(state, 2, 4, 'radish', 1);
  plantAt(state, 4, 4, 'bean', 0);
  plantAt(state, 6, 4, 'cucumber', 1);
  plantAt(state, 7, 4, 'marigold', 1);
  state.plots[plotIndex(5, 0)].aphids = true;
  state.message = '立春到了，先翻土，再播种，浇上水。';
  return state;
}

/** 进行中：立冬，霜冻将至，蚜虫、蜜蜂、稻草人都在画面里。
 * v3：四张截图各一季——立春（春）、夏至（夏）、秋分（秋）、立冬（冬），
 * 冬天的雪景第一次出现在联系表里；节气之菜是萝卜（立冬宜种、售价最高）。
 * v4：特写镜头——焦点 (340,175)、1.9 倍，成熟萝卜的白根和绿顶占满画面。
 * 焦点 x 取 340 而不是 300：(0,0) 那株成熟萝卜的“可收”正好压在左缘会被
 * 裁成半截字，右移 40 后它整个出框，左缘只剩一小条土。 */
function shotPlay(state) {
  state.camera = { x: 340, y: 175, zoom: 1.9 };
  state.termIndex = 18; // 立冬
  state.dayInTerm = 2;
  state.dayTotal = 56;
  state.coins = 128;
  state.weatherToday = 'frost';
  state.weatherTomorrow = 'sunny';
  state.tool = 'water';
  state.selectedSeed = 'radish';
  plantAt(state, 0, 0, 'radish', 4);
  plantAt(state, 1, 0, 'radish', 3);
  plantAt(state, 2, 0, 'radish', 2);
  plantAt(state, 3, 0, 'bokchoy', 4);
  plantAt(state, 4, 0, 'bokchoy', 1);
  plantAt(state, 5, 0, 'pumpkin', 3);
  plantAt(state, 6, 0, 'pumpkin', 4);
  plantAt(state, 7, 0, 'marigold', 4);
  plantAt(state, 0, 1, 'bokchoy', 4);
  plantAt(state, 1, 1, 'bokchoy', 2);
  plantAt(state, 2, 1, 'radish', 4);
  plantAt(state, 3, 1, 'radish', 1);
  plantAt(state, 4, 1, 'pumpkin', 3);
  plantAt(state, 5, 1, 'pumpkin', 4);
  plantAt(state, 6, 1, 'corn', 2);
  plantAt(state, 7, 1, 'corn', 1);
  tillAt(state, 0, 2, 2);
  tillAt(state, 1, 2, 2);
  tillAt(state, 2, 2, 1);
  plantAt(state, 3, 2, 'radish', 2);
  plantAt(state, 4, 2, 'bokchoy', 3);
  plantAt(state, 5, 2, 'pumpkin', 1);
  plantAt(state, 6, 2, 'corn', 3);
  plantAt(state, 7, 2, 'marigold', 2);
  // 蜂箱 + 稻草人
  tillAt(state, 0, 3, 0);
  state.plots[plotIndex(0, 3)].structure = 'beehive';
  tillAt(state, 7, 3, 0);
  state.plots[plotIndex(7, 3)].structure = 'scarecrow';
  plantAt(state, 1, 3, 'marigold', 4);
  plantAt(state, 2, 3, 'radish', 4);
  plantAt(state, 3, 3, 'bokchoy', 2);
  plantAt(state, 4, 3, 'pumpkin', 1);
  plantAt(state, 5, 3, 'corn', 2);
  plantAt(state, 6, 3, 'marigold', 1);
  for (let c = 0; c < 8; c++) tillAt(state, c, 4, c % 2);
  plantAt(state, 0, 4, 'radish', 1);
  plantAt(state, 2, 4, 'bokchoy', 0);
  plantAt(state, 4, 4, 'radish', 1);
  plantAt(state, 7, 4, 'marigold', 2);
  // v4：蚜虫从 (0,0) 移到 (2,0)——特写窗口左缘在逻辑 x≈74，(0,0) 的
  // “蚜虫！点它”红字会被裁成半截碎字；(2,0) 在画面正中
  state.plots[plotIndex(2, 0)].aphids = true;
  state.crows = [{ plot: plotIndex(6, 0) }];
  state.harvest = { radish: 3, bokchoy: 2, pumpkin: 1 };
  state.orders = [
    { id: 11, cropId: 'radish', count: 4, reward: 72, termName: '小雪', done: false },
    { id: 12, cropId: 'bokchoy', count: 3, reward: 55, termName: '大雪', done: false },
  ];
  state.message = '立冬了，霜冻伤苗：萝卜耐寒多收点，幼苗别忘护。';
  return state;
}

/** 丰收：夏至，满园成熟菜，筐是满的，订单可交。
 * v4：特写镜头——焦点 (380,180)、1.9 倍，左 2/3 不再是 40 格棕板，
 * 而是几株占满画面的大番茄、南瓜、玉米。 */
function shotHarvest(state) {
  state.camera = { x: 380, y: 180, zoom: 1.9 };
  state.termIndex = 9; // 夏至
  state.dayInTerm = 2;
  state.dayTotal = 29;
  state.coins = 214;
  state.weatherToday = 'sunny';
  state.weatherTomorrow = 'cloudy';
  state.tool = 'water';
  state.selectedSeed = 'pumpkin';
  plantAt(state, 0, 0, 'tomato', 4);
  plantAt(state, 1, 0, 'tomato', 4);
  plantAt(state, 2, 0, 'tomato', 4);
  plantAt(state, 3, 0, 'pumpkin', 4);
  plantAt(state, 4, 0, 'pumpkin', 4);
  plantAt(state, 5, 0, 'corn', 4);
  plantAt(state, 6, 0, 'corn', 4);
  plantAt(state, 7, 0, 'corn', 3);
  plantAt(state, 0, 1, 'cucumber', 4);
  plantAt(state, 1, 1, 'cucumber', 4);
  plantAt(state, 2, 1, 'eggplant', 4);
  plantAt(state, 3, 1, 'eggplant', 4);
  plantAt(state, 4, 1, 'bean', 4);
  plantAt(state, 5, 1, 'bean', 3);
  plantAt(state, 6, 1, 'bokchoy', 4);
  plantAt(state, 7, 1, 'marigold', 4);
  plantAt(state, 0, 2, 'tomato', 3);
  plantAt(state, 1, 2, 'pumpkin', 2);
  plantAt(state, 2, 2, 'corn', 2);
  plantAt(state, 3, 2, 'cucumber', 4);
  plantAt(state, 4, 2, 'eggplant', 4);
  plantAt(state, 5, 2, 'bean', 4);
  plantAt(state, 6, 2, 'bokchoy', 3);
  plantAt(state, 7, 2, 'tomato', 3);
  tillAt(state, 0, 3, 0);
  state.plots[plotIndex(0, 3)].structure = 'beehive';
  tillAt(state, 7, 3, 0);
  state.plots[plotIndex(7, 3)].structure = 'scarecrow';
  plantAt(state, 1, 3, 'marigold', 4);
  plantAt(state, 2, 3, 'tomato', 4);
  plantAt(state, 3, 3, 'corn', 4);
  plantAt(state, 4, 3, 'pumpkin', 3);
  plantAt(state, 5, 3, 'cucumber', 2);
  plantAt(state, 6, 3, 'marigold', 4);
  for (let c = 0; c < 8; c++) tillAt(state, c, 4, c % 2);
  plantAt(state, 0, 4, 'bokchoy', 1);
  plantAt(state, 1, 4, 'radish', 2);
  plantAt(state, 3, 4, 'bean', 1);
  plantAt(state, 5, 4, 'tomato', 0);
  plantAt(state, 7, 4, 'corn', 1);
  state.harvest = { tomato: 6, pumpkin: 2, corn: 4, cucumber: 3, eggplant: 2, bean: 2 };
  state.orders = [
    { id: 21, cropId: 'tomato', count: 4, reward: 78, termName: '小暑', done: false },
    { id: 22, cropId: 'corn', count: 3, reward: 64, termName: '大暑', done: false },
  ];
  state.ordersDone = 3;
  state.message = '夏至丰收，满园都熟了：先收番茄和南瓜，再交小暑那单。';
  return state;
}

/** 终局：秋分，订单交满、目标达成，庭院修缮完成。 */
function shotOrder(state) {
  state.termIndex = 15; // 秋分
  state.dayInTerm = 3;
  state.dayTotal = 48;
  state.coins = 342;
  state.weatherToday = 'sunny';
  state.weatherTomorrow = 'sunny';
  state.tool = 'water';
  state.selectedSeed = 'radish';
  plantAt(state, 0, 0, 'radish', 4);
  plantAt(state, 1, 0, 'radish', 3);
  plantAt(state, 2, 0, 'radish', 2);
  plantAt(state, 3, 0, 'bokchoy', 4);
  plantAt(state, 4, 0, 'bokchoy', 1);
  plantAt(state, 5, 0, 'pumpkin', 4);
  plantAt(state, 6, 0, 'pumpkin', 3);
  plantAt(state, 7, 0, 'marigold', 4);
  plantAt(state, 0, 1, 'corn', 4);
  plantAt(state, 1, 1, 'corn', 2);
  plantAt(state, 2, 1, 'tomato', 4);
  plantAt(state, 3, 1, 'eggplant', 3);
  plantAt(state, 0, 2, 'radish', 2);
  plantAt(state, 1, 2, 'bokchoy', 3);
  plantAt(state, 2, 2, 'pumpkin', 2);
  plantAt(state, 3, 2, 'corn', 3);
  plantAt(state, 4, 2, 'tomato', 2);
  plantAt(state, 5, 2, 'eggplant', 4);
  plantAt(state, 6, 2, 'bean', 3);
  plantAt(state, 7, 2, 'cucumber', 1);
  tillAt(state, 0, 3, 0);
  state.plots[plotIndex(0, 3)].structure = 'beehive';
  tillAt(state, 7, 3, 0);
  state.plots[plotIndex(7, 3)].structure = 'scarecrow';
  plantAt(state, 1, 3, 'marigold', 4);
  plantAt(state, 2, 3, 'radish', 4);
  plantAt(state, 3, 3, 'bokchoy', 2);
  plantAt(state, 4, 3, 'tomato', 3);
  plantAt(state, 5, 3, 'corn', 2);
  for (let c = 0; c < 8; c++) tillAt(state, c, 4, c % 2);
  plantAt(state, 0, 4, 'radish', 1);
  plantAt(state, 2, 4, 'bokchoy', 0);
  plantAt(state, 4, 4, 'bean', 1);
  plantAt(state, 6, 4, 'marigold', 2);
  state.harvest = { radish: 5, bokchoy: 2 };
  state.orders = [
    { id: 31, cropId: 'radish', count: 4, reward: 66, termName: '寒露', done: false },
  ];
  state.ordersDone = 5;
  state.won = true;
  state.stats = { planted: 64, watered: 120, harvested: 58, sold: 41, orders: 5 };
  state.message = '修缮庭院的目标达到了！朱门、青瓦、菜畦都齐了。';
  return state;
}

/** 按 URL 参数摆出截图状态；无参数则开新局。 */
export function stateForUrl(search, seed = 20261202) {
  const params = new URLSearchParams(search || '');
  const shot = params.get('shot');
  const state = newGameState(seed);
  if (shot === 'start') return shotStart(state);
  if (shot === 'play') return shotPlay(state);
  if (shot === 'harvest') return shotHarvest(state);
  if (shot === 'order') return shotOrder(state);
  return state;
}

export { CROPS, makeRng, endDay };
