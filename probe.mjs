// probe.mjs — 节气庭院的逻辑自测（Node 直接跑，不用浏览器）。
// 跑通：翻土/播种/浇水/生长/收获/卖钱/订单/害虫/伴种/蜂箱/终局全路径，零错误。
// 用法：node probe.mjs

import {
  newGameState, makeRng, plotIndex, tillPlot, plantSeed, waterPlot,
  harvestPlot, clearPlot, buySeeds, sellHarvest, sellAllHarvest,
  deliverOrder, makeOrder, endDay, isMature, growthStage, marigoldNearby,
  beehiveNearby, scarecrowNearby, applyTool, swatPest, placeStructure,
} from './game/src/state.js';
import { CROPS } from './game/src/config.js';
import { termAt, isInSeason, growthDaysFor, sellPriceFor, signatureCropFor, isSignatureCrop } from './game/src/terms.js';
import { stateForUrl } from './game/src/shots.js';

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}

console.log('== 1. 开局 ==');
{
  const s = newGameState(7);
  check('开局 60 文', s.coins === 60, `got ${s.coins}`);
  check('开局立春第 1 天', termAt(s.termIndex).name === '立春' && s.dayInTerm === 1);
  check('开局 40 格全空', s.plots.length === 40 && s.plots.every((p) => !p.tilled && !p.crop));
  check('开局有 2 单', s.orders.length === 2);
  check('默认工具是水壶', s.tool === 'water');
}

console.log('== 2. 翻土 / 播种 / 浇水 / 生长 / 收获 ==');
{
  const s = newGameState(7);
  tillPlot(s, plotIndex(0, 0));
  check('翻土后 tilled', s.plots[plotIndex(0, 0)].tilled);
  s.selectedSeed = 'bokchoy';
  plantSeed(s, plotIndex(0, 0));
  const p = s.plots[plotIndex(0, 0)];
  check('种下小白菜', p.crop === 'bokchoy' && p.growth === 0);
  check('立春种白菜是宜种', isInSeason('bokchoy', 0));
  check('宜种生长 1 天（原 2 天）', growthDaysFor('bokchoy', 0) === 1);
  check('宜种售价 12（原 8 的 1.5 倍）', sellPriceFor('bokchoy', 0) === 16, `got ${sellPriceFor('bokchoy', 0)}`); // 立春的节气之菜是小白菜，售价翻倍
  waterPlot(s, plotIndex(0, 0));
  check('浇水后水汽 2', s.plots[plotIndex(0, 0)].moisture === 2);
  endDay(s, makeRng(11));
  check('浇过水过夜长 1', s.plots[plotIndex(0, 0)].growth === 1);
  check('过夜后还是立春第 2 天', s.dayInTerm === 2);
  check('小白菜成熟了', isMature(s, s.plots[plotIndex(0, 0)]));
  harvestPlot(s, plotIndex(0, 0));
  check('收了 1 斤进筐', (s.harvest.bokchoy || 0) === 1);
  check('收后地块保留翻土', s.plots[plotIndex(0, 0)].tilled && !s.plots[plotIndex(0, 0)].crop);
  sellHarvest(s, 'bokchoy');
  check('卖菜得钱（节气之菜价 16）', s.coins === 60 + 16, `got ${s.coins}`);
}

console.log('== 3. 不浇水不长；水汽跨天保留 ==');
{
  const s = newGameState(7);
  tillPlot(s, plotIndex(1, 0));
  s.selectedSeed = 'tomato';
  plantSeed(s, plotIndex(1, 0));
  endDay(s, makeRng(3)); // 晴天干土
  check('没浇水不长', s.plots[plotIndex(1, 0)].growth === 0);
  waterPlot(s, plotIndex(1, 0));
  s.weatherToday = 'cloudy';
  endDay(s, makeRng(3));
  check('阴天浇水后长 1 且水汽保留', s.plots[plotIndex(1, 0)].growth === 1 && s.plots[plotIndex(1, 0)].moisture === 2);
  s.weatherToday = 'sunny';
  endDay(s, makeRng(3));
  check('晴天水汽减 1', s.plots[plotIndex(1, 0)].moisture === 1);
}

console.log('== 4. 节气推进：3 天一节气 ==');
{
  const s = newGameState(7);
  endDay(s, makeRng(1));
  endDay(s, makeRng(2));
  check('第 3 天还是立春', termAt(s.termIndex).name === '立春' && s.dayInTerm === 3);
  endDay(s, makeRng(3));
  check('第 4 天进雨水', termAt(s.termIndex).name === '雨水' && s.dayInTerm === 1);
}

console.log('== 5. 雨天自动浇水；霜冻伤苗 ==');
{
  const s = newGameState(7);
  s.weatherToday = 'rain';
  for (let c = 0; c < 4; c++) tillPlot(s, plotIndex(c, 0));
  endDay(s, makeRng(9));
  check('雨后全园水汽 2', s.plots.slice(0, 4).every((p) => p.moisture === 2));
  const s2 = newGameState(7);
  s2.termIndex = 20; // 立冬，冬天
  tillPlot(s2, plotIndex(0, 0));
  s2.selectedSeed = 'bokchoy';
  plantSeed(s2, plotIndex(0, 0));
  s2.plots[plotIndex(0, 0)].growth = 1;
  s2.weatherToday = 'frost';
  waterPlot(s2, plotIndex(0, 0));
  endDay(s2, makeRng(4));
  check('霜冻幼苗掉生长', s2.plots[plotIndex(0, 0)].growth === 0, `got ${s2.plots[plotIndex(0, 0)].growth}`);
}

console.log('== 6. 订单：交单赚钱，目标达成 ==');
{
  const s = newGameState(7);
  s.harvest = { tomato: 4 };
  const order = { id: 99, cropId: 'tomato', count: 3, reward: 70, termName: '小满', done: false };
  s.orders = [order];
  deliverOrder(s, 99);
  check('交单得 70 文剩 1 斤', s.coins === 130 && s.harvest.tomato === 1, `coins ${s.coins}`);
  check('订单计数 1', s.ordersDone === 1);
  s.ordersDone = 4;
  s.coins = 290;
  s.harvest = { tomato: 4 };
  const order2 = { id: 100, cropId: 'tomato', count: 2, reward: 20, termName: '小满', done: false };
  s.orders = [order2];
  deliverOrder(s, 100);
  check('第 5 单 + 300 文达成修缮', s.won === true, `won ${s.won} coins ${s.coins}`);
}

console.log('== 7. 万寿菊驱蚜、蜂箱授粉、稻草人 ==');
{
  const s = newGameState(7);
  // 万寿菊开花护邻
  tillPlot(s, plotIndex(0, 0));
  s.selectedSeed = 'marigold';
  plantSeed(s, plotIndex(0, 0));
  s.plots[plotIndex(0, 0)].growth = 2; // 开花
  check('开花万寿菊护邻', marigoldNearby(s, plotIndex(1, 0)) === true);
  check('不开花不护', (() => { const s2 = newGameState(7); tillPlot(s2, plotIndex(0, 0)); s2.selectedSeed = 'marigold'; plantSeed(s2, plotIndex(0, 0)); return marigoldNearby(s2, plotIndex(1, 0)) === false; })());
  // 蜂箱 +1 收成
  const s3 = newGameState(7);
  s3.coins = 200;
  tillPlot(s3, plotIndex(0, 0));
  placeStructure(s3, plotIndex(0, 0), 'beehive');
  check('蜂箱花 40 文', s3.coins === 160 && s3.plots[plotIndex(0, 0)].structure === 'beehive');
  check('蜂箱 2 格内授粉', beehiveNearby(s3, plotIndex(2, 0)) === true);
  tillPlot(s3, plotIndex(1, 0));
  s3.selectedSeed = 'tomato';
  plantSeed(s3, plotIndex(1, 0));
  s3.plots[plotIndex(1, 0)].growth = 5;
  harvestPlot(s3, plotIndex(1, 0));
  check('授粉多收 1 斤', (s3.harvest.tomato || 0) === 2, `got ${s3.harvest.tomato}`);
  // 稻草人
  const s4 = newGameState(7);
  s4.coins = 200;
  tillPlot(s4, plotIndex(4, 4));
  placeStructure(s4, plotIndex(4, 4), 'scarecrow');
  check('稻草人 2 格内护菜', scarecrowNearby(s4, plotIndex(5, 4)) === true);
  check('稻草人 3 格外不护', scarecrowNearby(s4, plotIndex(0, 0)) === false);
}

console.log('== 8. 蚜虫：停长、可点掉 ==');
{
  const s = newGameState(7);
  tillPlot(s, plotIndex(0, 0));
  s.selectedSeed = 'bokchoy';
  plantSeed(s, plotIndex(0, 0));
  waterPlot(s, plotIndex(0, 0));
  s.plots[plotIndex(0, 0)].aphids = true;
  endDay(s, makeRng(21));
  check('有蚜虫不长', s.plots[plotIndex(0, 0)].growth === 0);
  swatPest(s, plotIndex(0, 0));
  check('点掉蚜虫', s.plots[plotIndex(0, 0)].aphids === false);
}

console.log('== 9. 工具分发与买种子、清格 ==');
{
  const s = newGameState(7);
  s.tool = 'hoe';
  applyTool(s, plotIndex(2, 2));
  check('锄头翻土', s.plots[plotIndex(2, 2)].tilled);
  s.tool = 'shovel';
  applyTool(s, plotIndex(2, 2));
  check('铲子清格', !s.plots[plotIndex(2, 2)].tilled);
  const before = s.coins;
  buySeeds(s, 'tomato', 2);
  check('买 2 包番茄种子花 16 文', s.coins === before - 16 && s.seeds.tomato === 4, `coins ${s.coins} seeds ${s.seeds.tomato}`);
  const poor = newGameState(7);
  poor.coins = 2;
  buySeeds(poor, 'pumpkin', 1);
  check('钱不够买不成', poor.coins === 2 && poor.seeds.pumpkin === 1);
}

console.log('== 10. 完整一局模拟：60 天零错误 ==');
{
  const s = newGameState(42);
  const rng = makeRng(42);
  const tools = ['hoe', 'seed', 'water', 'harvest'];
  for (let day = 0; day < 60; day++) {
    for (let i = 0; i < 40; i++) {
      const r = rng();
      const p = s.plots[i];
      if (!p.tilled && r < 0.5) { s.tool = 'hoe'; applyTool(s, i); }
      else if (p.tilled && !p.crop && r < 0.6) {
        const ids = Object.keys(CROPS);
        s.selectedSeed = ids[Math.floor(rng() * ids.length)];
        if ((s.seeds[s.selectedSeed] || 0) === 0) buySeeds(s, s.selectedSeed, 1);
        s.tool = 'seed'; applyTool(s, i);
      } else if (p.tilled && p.crop && p.moisture < 2 && r < 0.7) { s.tool = 'water'; applyTool(s, i); }
      else if (p.crop && isMature(s, p)) { s.tool = 'harvest'; applyTool(s, i); }
    }
    if (rng() < 0.5) sellAllHarvest(s);
    for (const o of [...s.orders]) {
      if ((s.harvest[o.cropId] || 0) >= o.count) deliverOrder(s, o.id);
    }
    endDay(s, makeRng(1000 + day));
  }
  check('60 天后还在跑', s.dayTotal === 61);
  check('60 天进了节气', s.termIndex >= 19, `term ${s.termIndex}`);
  check('种过菜', s.stats.planted > 20, `planted ${s.stats.planted}`);
  check('收过菜', s.stats.harvested > 0, `harvested ${s.stats.harvested}`);
  check('钱没变负', s.coins >= 0, `coins ${s.coins}`);
  check('没有 NaN 状态', s.plots.every((p) => Number.isFinite(p.growth) && Number.isFinite(p.moisture)));
}

console.log('== 11. 阶段函数 ==');
{
  const s = newGameState(7);
  tillPlot(s, plotIndex(0, 0));
  s.selectedSeed = 'pumpkin';
  plantSeed(s, plotIndex(0, 0));
  const p = s.plots[plotIndex(0, 0)];
  check('刚种是 0 阶段', growthStage(s, p) === 0);
  p.growth = 3;
  check('半程是 2 阶段', growthStage(s, p) === 2);
  p.growth = 6;
  check('长满是 4 阶段', growthStage(s, p) === 4);
}

console.log('== 12. 节气之菜：每节气一个，售价翻倍 ==');
{
  check('立春节气之菜是小白菜', signatureCropFor(0) === 'bokchoy');
  check('夏至节气之菜是番茄', signatureCropFor(9) === 'tomato');
  check('谷雨节气之菜是玉米', signatureCropFor(5) === 'corn');
  check('秋分节气之菜是萝卜', signatureCropFor(15) === 'radish');
  check('节气之菜售价翻倍：番茄 26→52', sellPriceFor('tomato', 9) === 52);
  check('非节气之菜宜种仍 +50%：黄瓜 18→27', sellPriceFor('cucumber', 9) === 27);
  check('反季节气之菜不加成：番茄立春 26', sellPriceFor('tomato', 0) === 26);
  check('isSignatureCrop 判对', isSignatureCrop('tomato', 9) === true && isSignatureCrop('cucumber', 9) === false);
}

console.log('== 13. 四季四色：四张截图各一季，立冬节气之菜是萝卜 ==');
{
  check('开始是立春', stateForUrl('?shot=start&seed=1').termIndex === 0);
  check('丰收是夏至', stateForUrl('?shot=harvest&seed=1').termIndex === 9);
  check('进行中是立冬', stateForUrl('?shot=play&seed=1').termIndex === 18);
  check('终局是秋分', stateForUrl('?shot=order&seed=1').termIndex === 15);
  check('四季各不相同', new Set([0, 9, 18, 15].map((i) => termAt(i).season)).size === 4);
  check('立冬季气之菜是萝卜', signatureCropFor(18) === 'radish');
  check('立冬萝卜售价翻倍 12→24', sellPriceFor('radish', 18) === 24);
  check('小雪也是冬天', termAt(19).season === '冬');
  check('立冬那张有霜天气', stateForUrl('?shot=play&seed=1').weatherToday === 'frost');
}

console.log('== 14. 特写镜头 v4：丰收与进行中是特写，开局与终局是全景 ==');
{
  const harvest = stateForUrl('?shot=harvest&seed=1');
  const play = stateForUrl('?shot=play&seed=1');
  const start = stateForUrl('?shot=start&seed=1');
  const order = stateForUrl('?shot=order&seed=1');
  check('丰收有特写镜头', harvest.camera && harvest.camera.zoom > 1);
  check('进行中有特写镜头', play.camera && play.camera.zoom > 1);
  check('开局无特写（全景）', !start.camera);
  check('终局无特写（全景）', !order.camera);
  check('特写焦点落在园子里面', harvest.camera.x > 24 && harvest.camera.x < 882 && harvest.camera.y > 72 && harvest.camera.y < 562);
  check('特写倍率 1.5–2.5 之间', harvest.camera.zoom >= 1.5 && harvest.camera.zoom <= 2.5 && play.camera.zoom >= 1.5 && play.camera.zoom <= 2.5);
  check('特写不改变节气', harvest.termIndex === 9 && play.termIndex === 18);
  check('特写不改变节气之菜', signatureCropFor(harvest.termIndex) === 'tomato' && signatureCropFor(play.termIndex) === 'radish');
  check('开局底行补了嫩芽', start.plots[plotIndex(0, 4)].crop === 'bokchoy' && start.plots[plotIndex(6, 4)].crop === 'cucumber');
  check('进行中蚜虫不在第 0 列（特写左缘不裁红字）', play.plots.findIndex((p) => p.aphids) % 8 !== 0);
}

console.log(`\nprobe: ${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
