// config.js — 节气庭院的全部静态配置：作物、节气、价格、订单。
// 只放数据，不放逻辑；数值调在这里，逻辑在 state.js / crops.js 里。

export const GARDEN_COLS = 8;
export const GARDEN_ROWS = 5;

// 二十四节气，一年一局，每节气 3 天。season: 春 夏 秋 冬。
export const SOLAR_TERMS = [
  { name: '立春', season: '春' }, { name: '雨水', season: '春' },
  { name: '惊蛰', season: '春' }, { name: '春分', season: '春' },
  { name: '清明', season: '春' }, { name: '谷雨', season: '春' },
  { name: '立夏', season: '夏' }, { name: '小满', season: '夏' },
  { name: '芒种', season: '夏' }, { name: '夏至', season: '夏' },
  { name: '小暑', season: '夏' }, { name: '大暑', season: '夏' },
  { name: '立秋', season: '秋' }, { name: '处暑', season: '秋' },
  { name: '白露', season: '秋' }, { name: '秋分', season: '秋' },
  { name: '寒露', season: '秋' }, { name: '霜降', season: '秋' },
  { name: '立冬', season: '冬' }, { name: '小雪', season: '冬' },
  { name: '大雪', season: '冬' }, { name: '冬至', season: '冬' },
  { name: '小寒', season: '冬' }, { name: '大寒', season: '冬' },
];
export const DAYS_PER_TERM = 3;

// 作物：id、名字、颜色、生长天数、种子价、售价、宜种节气、形状、果实。
// 宜种节气内播种：长得快 1 天，售价 +50%；反季照样能种，只是不加成。
export const CROPS = {
  bokchoy:  { name: '小白菜', leaf: '#5d8a4a', fruit: '#7fae5f', days: 2, seed: 3,  sell: 8,  terms: ['立春', '雨水', '惊蛰', '春分'], shape: 'leafy', tip: '春菜，快收' },
  radish:   { name: '萝卜',   leaf: '#4a6741', fruit: '#d8e8d0', days: 3, seed: 4,  sell: 12, terms: ['秋分', '寒露', '霜降', '立冬'], shape: 'root',  tip: '秋萝卜，耐放' },
  bean:     { name: '豆角',   leaf: '#3f7a3a', fruit: '#8fce6e', days: 3, seed: 5,  sell: 15, terms: ['谷雨', '小满', '芒种'],          shape: 'vine',  tip: '爬架结果多' },
  cucumber: { name: '黄瓜',   leaf: '#4e7d3c', fruit: '#6fae4e', days: 4, seed: 6,  sell: 18, terms: ['立夏', '小满', '芒种', '夏至'], shape: 'vine',  tip: '夏瓜，需水多' },
  eggplant: { name: '茄子',   leaf: '#5a4a6e', fruit: '#7a5a9e', days: 4, seed: 6,  sell: 20, terms: ['立夏', '小暑', '大暑'],          shape: 'fruit', tip: '喜热怕霜' },
  tomato:   { name: '番茄',   leaf: '#4a7a3a', fruit: '#c8442e', days: 5, seed: 8,  sell: 26, terms: ['小满', '芒种', '夏至', '小暑'], shape: 'fruit', tip: '夏末正红' },
  corn:     { name: '玉米',   leaf: '#6a8a3a', fruit: '#e8c84a', days: 5, seed: 7,  sell: 24, terms: ['谷雨', '立夏', '小满'],          shape: 'tall',  tip: '高秆，遮阴' },
  pumpkin:  { name: '南瓜',   leaf: '#4a6e35', fruit: '#d88a2e', days: 6, seed: 10, sell: 34, terms: ['立夏', '小暑', '大暑', '立秋'], shape: 'fruit', tip: '压秧长得大' },
  // 万寿菊不是菜，是伴种：开花后驱蚜，邻近地块不受蚜虫。
  marigold: { name: '万寿菊', leaf: '#4a7a3a', fruit: '#e8a020', days: 2, seed: 4,  sell: 0,  terms: ['惊蛰', '春分', '清明', '谷雨', '立夏', '小满'], shape: 'flower', tip: '伴种驱蚜' },
};

export const CROP_ORDER = ['bokchoy', 'radish', 'bean', 'cucumber', 'eggplant', 'tomato', 'corn', 'pumpkin', 'marigold'];

// 工具：id、名字、快捷键、说明。
export const TOOLS = [
  { id: 'hoe',     name: '锄头',   key: '1', tip: '翻土开床' },
  { id: 'seed',    name: '播种',   key: '2', tip: '点种子再点地' },
  { id: 'water',   name: '浇水壶', key: '3', tip: '浇水催长' },
  { id: 'harvest', name: '收获',   key: '4', tip: '收成熟的菜' },
  { id: 'shovel',  name: '铲子',   key: '5', tip: '清除一格' },
];

export const SHOP = {
  beehive:   { name: '蜂箱',   cost: 40, tip: '蜜蜂授粉，邻近 +1 收成' },
  scarecrow: { name: '稻草人', cost: 30, tip: '赶乌鸦，护成熟的菜' },
  hose:      { name: '水管',   cost: 50, tip: '水壶一次浇三格' },
};

export const START_COINS = 60;
export const START_SEEDS = { bokchoy: 4, radish: 2, bean: 2, cucumber: 2, eggplant: 1, tomato: 2, corn: 2, pumpkin: 1, marigold: 2 };
export const GOAL_ORDERS = 5;   // 完成 5 单
export const GOAL_COINS = 300;  // 攒够 300 文
export const ORDER_REWARD_MIN = 40;
export const ORDER_REWARD_MAX = 90;

// 天气：id、名字、说明。
export const WEATHER = {
  sunny:  { name: '晴', tip: '晒一天，土干得快' },
  cloudy: { name: '阴', tip: '土干得慢' },
  rain:   { name: '雨', tip: '雨水浇遍全园' },
  frost:  { name: '霜', tip: '霜冻伤苗，幼苗掉生长' },
};
