// terms.js — 二十四节气历：节气推进、季节查询、宜种判断。
// 一年 24 节气 × 3 天 = 72 天一局；走完大寒即满一年，可继续下一轮。

import { SOLAR_TERMS, DAYS_PER_TERM, CROPS } from './config.js';

/** 当前节气对象：{ name, season }。termIndex 为 0..23。 */
export function termAt(termIndex) {
  return SOLAR_TERMS[((termIndex % 24) + 24) % 24];
}

/** 该节气的 6 个同季节气（竖排节气历用），并标出当前是第几个。 */
export function seasonTerms(termIndex) {
  const season = termAt(termIndex).season;
  const list = SOLAR_TERMS.map((t, i) => ({ ...t, index: i }))
    .filter((t) => t.season === season);
  return { season, list, currentPos: list.findIndex((t) => t.index === ((termIndex % 24) + 24) % 24) };
}

/** 作物在当前节气是否宜种。 */
export function isInSeason(cropId, termIndex) {
  const crop = CROPS[cropId];
  if (!crop) return false;
  return crop.terms.includes(termAt(termIndex).name);
}

/** 本节气的“节气之菜”：宜种且能卖的作物里售价最高的那个。
 * 每节气只有一个，画面上金圈标出、售价翻倍，是整局的种菜方向。 */
export function signatureCropFor(termIndex) {
  const name = termAt(termIndex).name;
  let best = null;
  for (const id of Object.keys(CROPS)) {
    const crop = CROPS[id];
    if (crop.sell <= 0) continue;
    if (!crop.terms.includes(name)) continue;
    if (!best || crop.sell > CROPS[best].sell) best = id;
  }
  return best;
}

/** 某作物是不是当前节气的节气之菜。 */
export function isSignatureCrop(cropId, termIndex) {
  return signatureCropFor(termIndex) === cropId;
}

/** 宜种时的生长天数（快 1 天，最少 1 天）与售价（+50%）。 */
export function growthDaysFor(cropId, termIndex) {
  const crop = CROPS[cropId];
  return Math.max(1, crop.days - (isInSeason(cropId, termIndex) ? 1 : 0));
}

/** 节气之菜售价翻倍；其余宜种作物 +50%。 */
export function sellPriceFor(cropId, termIndex) {
  const crop = CROPS[cropId];
  if (isSignatureCrop(cropId, termIndex)) return crop.sell * 2;
  return isInSeason(cropId, termIndex) ? Math.round(crop.sell * 1.5) : crop.sell;
}

/** 天数推进：返回 { termIndex, dayInTerm }。 */
export function advanceDay(termIndex, dayInTerm) {
  let day = dayInTerm + 1;
  let term = termIndex;
  if (day > DAYS_PER_TERM) {
    day = 1;
    term = termIndex + 1;
  }
  return { termIndex: term, dayInTerm: day };
}

/** 一年走完了吗（大寒第 3 天结束）。 */
export function yearFinished(termIndex, dayInTerm) {
  return termIndex >= 23 && dayInTerm >= DAYS_PER_TERM;
}
