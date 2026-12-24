import crypto from 'node:crypto';
import { shuffle, addLog } from './util.js';

// ── 기본 수치 (단위: 만) ──
export const SALARY = 200;
export const BAIL = 100;
export const AIRPORT_FEE = 50;
export const ISLAND_TURNS = 3;
export const TAKEOVER_MULT = 1.5;
export const START_MONEY = { normal: 2000, rich: 3000 };
export const LEVEL_NAMES = ['빈 땅', '별장 1', '별장 2', '빌딩', '호텔'];
export const BUILD_MULT = [0, 0.5, 0.5, 1, 1]; // 그 단계로 올리는 비용 (땅값 배수)
export const TOLL_MULT = [0.2, 0.6, 1.0, 1.6, 2.5]; // 단계별 통행료 (땅값 배수)
const PLAYER_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316'];
const N = 32;

export const GROUPS = [
  { name: '동남아시아', color: '#a3e635' },
  { name: '중동·남아시아', color: '#fbbf24' },
  { name: '아프리카', color: '#fb923c' },
  { name: '남아메리카', color: '#f472b6' },
  { name: '중북부 유럽', color: '#c084fc' },
  { name: '서유럽', color: '#60a5fa' },
  { name: '북아메리카', color: '#2dd4bf' },
  { name: '아시아 허브', color: '#f87171' },
];

const C = (name, short, group, price) => ({ type: 'city', name, short, group, price });
const CHANCE = { type: 'chance', name: '행운 카드', short: '행운' };

/** 9x9 격자 테두리 32칸 (0 = 오른쪽 아래 모서리에서 출발해 왼쪽 → 위 → 오른쪽 → 아래 순서로 한 바퀴) */
export const CELLS = [
  { type: 'start', name: '출발', short: '출발' },
  C('하노이', '하노이', 0, 50),
  CHANCE,
  C('방콕', '방콕', 0, 60),
  C('뭄바이', '뭄바이', 1, 80),
  C('두바이', '두바이', 1, 90),
  { type: 'tax', name: '관광세', short: '관광세', tax: 'flat', amount: 80 },
  C('이스탄불', '이스탄', 1, 100),
  { type: 'island', name: '휴양섬', short: '휴양섬' },
  C('카이로', '카이로', 2, 110),
  C('나이로비', '나이로', 2, 110),
  C('케이프타운', '케이프', 2, 130),
  CHANCE,
  C('리마', '리마', 3, 140),
  C('부에노스아이레스', '부에노', 3, 140),
  C('리우데자네이루', '리우', 3, 160),
  { type: 'festival', name: '축제', short: '축제' },
  C('프라하', '프라하', 4, 170),
  CHANCE,
  C('빈', '빈', 4, 170),
  C('스톡홀름', '스톡홀', 4, 190),
  { type: 'park', name: '시민 공원', short: '공원' },
  C('마드리드', '마드리', 5, 200),
  C('로마', '로마', 5, 200),
  { type: 'airport', name: '공항', short: '공항' },
  C('베를린', '베를린', 5, 220),
  C('토론토', '토론토', 6, 240),
  C('시카고', '시카고', 6, 240),
  { type: 'tax', name: '재산세', short: '재산세', tax: 'rate', rate: 0.1, min: 50 },
  C('샌프란시스코', '샌프란', 6, 260),
  C('싱가포르', '싱가폴', 7, 300),
  C('서울', '서울', 7, 350),
];
export const ISLAND = 8;
export const FESTIVAL = 16;
export const PARK = 21;
export const AIRPORT = 24;

export const CARDS = [
  { id: 'tailwind', kind: 'moveTo', to: 0, text: '순풍을 만났습니다! 출발 칸으로 이동해 월급을 받습니다.' },
  { id: 'ticket', kind: 'moveTo', to: AIRPORT, text: '항공권 당첨! 공항으로 이동합니다.' },
  { id: 'invite', kind: 'moveTo', to: FESTIVAL, text: '초대장 도착! 축제 칸으로 이동합니다.' },
  { id: 'stroll', kind: 'moveTo', to: PARK, text: '산책하기 좋은 날, 시민 공원으로 이동합니다.' },
  { id: 'business', kind: 'moveTo', to: 31, text: '출장 명령! 서울로 이동합니다.' },
  { id: 'lost', kind: 'step', n: -3, text: '길을 잘못 들었습니다. 3칸 뒤로 갑니다.' },
  { id: 'shortcut', kind: 'step', n: 4, text: '지름길 발견! 4칸 앞으로 갑니다.' },
  { id: 'vacation', kind: 'island', text: '강제 휴가! 휴양섬으로 바로 갑니다. (월급 없음)' },
  { id: 'lottery', kind: 'gain', amount: 150, text: '복권 당첨! 150만을 받습니다.' },
  { id: 'scholar', kind: 'gain', amount: 100, text: '장학금 100만을 받습니다.' },
  { id: 'birthday', kind: 'collect', amount: 20, text: '생일 축하합니다! 모든 플레이어에게 20만씩 받습니다.' },
  { id: 'dividend', kind: 'perCity', amount: 15, text: '투자 배당! 보유한 도시마다 15만씩 받습니다.' },
  { id: 'speeding', kind: 'pay', amount: 50, text: '과속 벌금 50만을 기금에 냅니다.' },
  { id: 'tour', kind: 'pay', amount: 80, text: '단체 여행 경비 80만을 기금에 냅니다.' },
  { id: 'repair', kind: 'repair', amount: 25, text: '건물 정기 점검! 건물 1단계마다 25만을 냅니다.' },
  { id: 'audit', kind: 'audit', text: '세무 조사! 현금의 10%를 기금에 냅니다.' },
  { id: 'escape', kind: 'escape', text: '무료 탈출권을 얻었습니다. 휴양섬에서 바로 나올 수 있습니다.' },
  { id: 'shield', kind: 'shield', text: '통행료 면제권을 얻었습니다. 다음 통행료 1회가 면제됩니다.' },
  { id: 'bonus', kind: 'halfFund', text: '시민 공원 기금의 절반을 받습니다.' },
];
const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// ── 주사위 (테스트용 조작 가능) ──
const rigged = [];
/** 테스트 전용: 다음 주사위 눈을 순서대로 지정 */
export function _rigDice(...vals) {
  rigged.push(...vals);
}
export function _clearDice() {
  rigged.length = 0;
}
const die = () => (rigged.length ? rigged.shift() : crypto.randomInt(1, 7));

// ── 계산 helper ──
const r5 = (x) => Math.round(x / 5) * 5;
export const buildCost = (idx, level) => r5(CELLS[idx].price * BUILD_MULT[level]);
export function cityValue(idx, level) {
  let v = CELLS[idx].price;
  for (let l = 1; l <= level; l++) v += buildCost(idx, l);
  return v;
}
export const sellValue = (idx, level) => Math.floor(cityValue(idx, level) / 10) * 5;
export const baseToll = (idx, level) => r5(CELLS[idx].price * TOLL_MULT[level]);
export const takeoverPrice = (idx, level) => r5(cityValue(idx, level) * TAKEOVER_MULT);
const groupCells = (g) => CELLS.map((c, i) => (c.type === 'city' && c.group === g ? i : -1)).filter((i) => i >= 0);

export function hasFullSet(s, idx) {
  const owner = s.cities[idx]?.owner;
  if (!owner) return false;
  return groupCells(CELLS[idx].group).every((i) => s.cities[i].owner === owner);
}
export function tollOf(s, idx) {
  const c = s.cities[idx];
  let t = baseToll(idx, c.level);
  if (hasFullSet(s, idx)) t *= 2;
  if (s.festival === idx) t *= 2;
  return t;
}
const ownedBy = (s, pid) => s.cities.map((c, i) => (c && c.owner === pid ? i : -1)).filter((i) => i >= 0);
export function assetsOf(s, p) {
  return p.cash + ownedBy(s, p.id).reduce((a, i) => a + cityValue(i, s.cities[i].level), 0);
}
const liquidOf = (s, pid) => ownedBy(s, pid).reduce((a, i) => a + sellValue(i, s.cities[i].level), 0);
const cur = (s) => s.players[s.turn];
const byId = (s, id) => s.players.find((p) => p.id === id);
const alive = (s) => s.players.filter((p) => !p.bankrupt);
const isAway = (s, id) => s.away.includes(id);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const freshCtx = (doubles = 0) => ({ doubles, again: false, landed: null, startLevel: 0, tollPaid: false, festival: false, auto: false });

function results(s) {
  const live = alive(s)
    .map((p) => ({ id: p.id, name: p.name, a: assetsOf(s, p) }))
    .sort((x, y) => y.a - x.a)
    .map((r) => ({ id: r.id, name: r.name, points: `총자산 ${r.a}만` }));
  const dead = s.players
    .filter((p) => p.bankrupt)
    .sort((x, y) => y.bankruptOrder - x.bankruptOrder)
    .map((p) => ({ id: p.id, name: p.name, points: '파산' }));
  return [...live, ...dead];
}

function finishByAssets(s) {
  const live = alive(s);
  const best = Math.max(...live.map((p) => assetsOf(s, p)));
  const winners = live.filter((p) => assetsOf(s, p) === best);
  s.phase = 'over';
  s.over = {
    winners: winners.map((p) => p.id),
    message: `${s.roundLimit}라운드 종료! ${winners.map((p) => p.name).join(', ')}님 승리 (총자산 ${best}만)`,
    results: results(s),
  };
  addLog(s, `🏁 ${s.over.message}`);
}

// ── 돈 처리 ──
function credit(s, to, amount) {
  if (to === 'fund') s.fund += amount;
  else if (to && to !== 'bank') {
    const q = byId(s, to);
    if (q) q.cash += amount;
  }
}

function onPaid(s, reason) {
  if (reason === 'toll') s.ctx.tollPaid = true;
}

/** 지불. 현금이 부족하면 매각 단계(debt)로, 매각해도 모자라면 파산. 성공 시 true */
function charge(s, p, amount, to, reason) {
  if (amount <= 0) return true;
  if (p.cash >= amount) {
    p.cash -= amount;
    credit(s, to, amount);
    onPaid(s, reason);
    return true;
  }
  if (p.cash + liquidOf(s, p.id) >= amount) {
    s.phase = 'debt';
    s.debt = { amount, to, reason };
    addLog(s, `💸 ${p.name}님 현금 부족! ${amount}만을 내려면 도시를 매각해야 합니다.`);
    return false;
  }
  bankrupt(s, p, to);
  return false;
}

function releaseCity(s, idx) {
  s.cities[idx] = { owner: null, level: 0 };
  if (s.festival === idx) s.festival = null;
}

function bankrupt(s, p, to) {
  const give = p.cash + liquidOf(s, p.id);
  if (to && to !== 'fund' && to !== 'bank') credit(s, to, give);
  for (const i of ownedBy(s, p.id)) releaseCity(s, i);
  p.cash = 0;
  p.bankrupt = true;
  p.island = 0;
  p.airport = false;
  p.bankruptOrder = ++s.bankruptCount;
  s.debt = null;
  const toName = to && to !== 'fund' && to !== 'bank' ? byId(s, to)?.name : null;
  addLog(s, `💥 ${p.name}님 파산!${toName ? ` (남은 재산 ${give}만은 ${toName}님에게)` : ''} 도시는 모두 은행으로 돌아갑니다.`);
  const rest = alive(s);
  if (rest.length === 1) {
    s.phase = 'over';
    s.over = { winners: [rest[0].id], message: `${rest[0].name}님 승리! (마지막 생존자)`, results: results(s) };
  }
}

function sellCity(s, p, idx) {
  const v = sellValue(idx, s.cities[idx].level);
  p.cash += v;
  addLog(s, `🏦 ${p.name}님이 ${CELLS[idx].name}(${LEVEL_NAMES[s.cities[idx].level]})을 ${v}만에 매각했습니다.`);
  releaseCity(s, idx);
  if (s.debt && p.cash >= s.debt.amount) {
    const d = s.debt;
    p.cash -= d.amount;
    credit(s, d.to, d.amount);
    s.debt = null;
    s.phase = 'act';
    onPaid(s, d.reason);
    addLog(s, `✅ ${p.name}님이 ${d.amount}만을 갚았습니다.`);
  }
}

// ── 이동 ──
function moveBy(s, p, steps, kind = 'walk') {
  const from = p.pos;
  const to = (((from + steps) % N) + N) % N;
  if (steps > 0 && from + steps >= N) {
    p.cash += SALARY;
    addLog(s, `💵 ${p.name}님이 출발 칸을 지나 월급 ${SALARY}만을 받았습니다.`);
  }
  p.pos = to;
  s.lastMove.segs.push({ from, steps, to, kind });
}

function sendIsland(s, p) {
  const from = p.pos;
  p.pos = ISLAND;
  p.island = ISLAND_TURNS;
  p.airport = false;
  s.ctx.again = false;
  s.ctx.landed = ISLAND;
  s.lastMove.segs.push({ from, steps: 0, to: ISLAND, kind: 'jump' });
  s.phase = 'act';
}

function land(s, p, depth = 0) {
  const idx = p.pos;
  const cell = CELLS[idx];
  s.ctx.landed = idx;
  s.ctx.startLevel = 0;
  s.ctx.tollPaid = false;
  s.ctx.festival = false;
  s.phase = 'act';
  switch (cell.type) {
    case 'city': {
      const c = s.cities[idx];
      s.ctx.startLevel = c.level;
      if (c.owner && c.owner !== p.id) {
        const owner = byId(s, c.owner);
        const amount = tollOf(s, idx);
        if (p.tollShields > 0) {
          p.tollShields--;
          s.ctx.tollPaid = true;
          addLog(s, `🛡️ ${p.name}님이 통행료 면제권으로 ${cell.name} 통행료 ${amount}만을 면제받았습니다.`);
        } else {
          addLog(s, `🚧 ${p.name}님이 ${owner.name}님의 ${cell.name}에 도착 — 통행료 ${amount}만`);
          charge(s, p, amount, owner.id, 'toll');
        }
      }
      break;
    }
    case 'chance':
      if (depth < 2) drawCard(s, p, depth);
      break;
    case 'tax': {
      const amount = cell.tax === 'flat' ? cell.amount : Math.max(cell.min, Math.round((assetsOf(s, p) * cell.rate) / 10) * 10);
      addLog(s, `🧾 ${p.name}님이 ${cell.name} ${amount}만을 냅니다. (시민 공원 기금에 적립)`);
      charge(s, p, amount, 'fund', 'tax');
      break;
    }
    case 'park':
      if (s.fund > 0) {
        addLog(s, `🌳 ${p.name}님이 시민 공원 기금 ${s.fund}만을 받았습니다!`);
        p.cash += s.fund;
        s.fund = 0;
      } else addLog(s, `🌳 ${p.name}님이 시민 공원에서 쉬어 갑니다. (기금 없음)`);
      break;
    case 'island':
      p.island = ISLAND_TURNS;
      s.ctx.again = false;
      addLog(s, `🏝️ ${p.name}님이 휴양섬에 도착해 쉬어 갑니다.`);
      break;
    case 'festival':
      if (ownedBy(s, p.id).length) {
        s.ctx.festival = true;
        addLog(s, `🎉 ${p.name}님이 축제 칸에 도착! 축제를 열 도시를 고를 수 있습니다.`);
      } else addLog(s, `🎉 ${p.name}님이 축제를 구경합니다.`);
      break;
    case 'airport':
      p.airport = true;
      addLog(s, `🛫 ${p.name}님이 공항에 도착! 다음 차례에 원하는 칸으로 날아갈 수 있습니다.`);
      break;
    default:
      break;
  }
}

function drawCard(s, p, depth) {
  if (!s.deck.length) s.deck = shuffle(CARDS.map((c) => c.id));
  const card = CARD_BY_ID[s.deck.pop()];
  s.lastCard = { id: card.id, kind: card.kind, text: card.text, pid: p.id, n: ++s.cardN };
  addLog(s, `🍀 ${p.name}: ${card.text}`);
  switch (card.kind) {
    case 'moveTo':
      moveBy(s, p, (card.to - p.pos + N) % N, 'jump');
      land(s, p, depth + 1);
      break;
    case 'step':
      moveBy(s, p, card.n, 'walk');
      land(s, p, depth + 1);
      break;
    case 'island':
      sendIsland(s, p);
      break;
    case 'gain':
      p.cash += card.amount;
      break;
    case 'collect':
      for (const q of alive(s)) {
        if (q.id === p.id) continue;
        const g = Math.min(q.cash, card.amount);
        q.cash -= g;
        p.cash += g;
      }
      break;
    case 'perCity':
      p.cash += card.amount * ownedBy(s, p.id).length;
      break;
    case 'pay':
      charge(s, p, card.amount, 'fund', 'card');
      break;
    case 'repair': {
      const lv = ownedBy(s, p.id).reduce((a, i) => a + s.cities[i].level, 0);
      if (lv) charge(s, p, lv * card.amount, 'bank', 'card');
      break;
    }
    case 'audit': {
      const amt = Math.floor((p.cash * 0.1) / 5) * 5;
      p.cash -= amt;
      s.fund += amt;
      break;
    }
    case 'escape':
      p.escapeTickets++;
      break;
    case 'shield':
      p.tollShields++;
      break;
    case 'halfFund': {
      const g = Math.floor(s.fund / 2);
      p.cash += g;
      s.fund -= g;
      break;
    }
    default:
      break;
  }
}

function startMove(s, p) {
  s.lastMove = { n: ++s.moveN, pid: p.id, segs: [] };
}

function doRoll(s, p) {
  const d1 = die();
  const d2 = die();
  const dbl = d1 === d2;
  const sum = d1 + d2;
  s.lastRoll = { d1, d2, pid: p.id, n: ++s.rollN };
  startMove(s, p);
  if (p.airport) p.airport = false; // 비행을 포기하고 굴림
  if (p.island > 0) {
    if (dbl) {
      p.island = 0;
      s.ctx.again = false;
      addLog(s, `🎲 ${p.name}: ${d1}+${d2} 더블! 휴양섬을 탈출합니다.`);
      moveBy(s, p, sum);
      land(s, p);
    } else {
      p.island--;
      if (p.island === 0) {
        addLog(s, `🎲 ${p.name}: ${d1}+${d2} — 휴식이 끝나 휴양섬을 떠납니다.`);
        moveBy(s, p, sum);
        land(s, p);
      } else {
        addLog(s, `🎲 ${p.name}: ${d1}+${d2} — 휴양섬 탈출 실패 (남은 ${p.island}턴)`);
        s.ctx.landed = p.pos;
        s.phase = 'act';
      }
    }
    return;
  }
  if (dbl) {
    s.ctx.doubles++;
    if (s.ctx.doubles >= 3) {
      addLog(s, `🎲 ${p.name}: ${d1}+${d2} — 3연속 더블! 과로로 휴양섬에 갑니다.`);
      sendIsland(s, p);
      return;
    }
  }
  s.ctx.again = dbl;
  addLog(s, `🎲 ${p.name}: ${d1}+${d2} = ${sum}${dbl ? ' 더블! (한 번 더)' : ''}`);
  moveBy(s, p, sum);
  land(s, p);
}

function endTurn(s, p) {
  if (s.ctx.again && !p.bankrupt && p.island === 0) {
    s.ctx = freshCtx(s.ctx.doubles);
    s.phase = 'roll';
    return;
  }
  nextTurn(s);
}

function nextTurn(s) {
  const n = s.players.length;
  let j = s.turn;
  let wrapped = false;
  for (let k = 0; k < n; k++) {
    j = (j + 1) % n;
    if (j === 0) wrapped = true;
    if (!s.players[j].bankrupt) break;
  }
  s.debt = null;
  if (wrapped) {
    s.round++;
    if (s.roundLimit && s.round > s.roundLimit) {
      s.round = s.roundLimit;
      finishByAssets(s);
      return;
    }
  }
  s.turn = j;
  s.phase = 'roll';
  s.ctx = freshCtx();
}

/** 이탈자 자동 진행: 한 단계 */
function autoStep(s, p) {
  if (s.phase === 'roll') {
    if (!s.ctx.auto) {
      s.ctx.auto = true;
      addLog(s, `💤 ${p.name}님 자리 비움 — 차례를 자동으로 진행합니다`);
    }
    doRoll(s, p);
  } else if (s.phase === 'act') {
    endTurn(s, p);
  } else if (s.phase === 'debt') {
    const mine = ownedBy(s, p.id).sort((a, b) => sellValue(a, s.cities[a].level) - sellValue(b, s.cities[b].level));
    if (mine.length) sellCity(s, p, mine[0]);
    else bankrupt(s, p, s.debt?.to);
  } else {
    nextTurn(s);
  }
}

/** 파산자 차례 넘기기 + 이탈자 자동 진행 (전원 이탈이면 멈춤) */
function settle(s) {
  for (let g = 0; g < 5000 && !s.over; g++) {
    const p = cur(s);
    if (p.bankrupt) {
      nextTurn(s);
      continue;
    }
    if (!isAway(s, p.id)) break;
    if (alive(s).every((q) => isAway(s, q.id))) break;
    autoStep(s, p);
  }
}

function buildTargets(s, p) {
  if (s.phase !== 'act') return [];
  const idx = s.ctx.landed;
  if (idx === null || p.pos !== idx || CELLS[idx].type !== 'city') return [];
  const c = s.cities[idx];
  if (c.owner !== p.id) return [];
  const max = s.ctx.startLevel >= 3 ? 4 : 3;
  const out = [];
  let cost = 0;
  for (let l = c.level + 1; l <= max; l++) {
    cost += buildCost(idx, l);
    out.push({ level: l, cost });
  }
  return out;
}

function options(s) {
  const p = cur(s);
  const o = { roll: false, bail: false, ticket: false, fly: false, buy: null, build: [], takeover: null, festival: [], end: false, sell: [] };
  if (!p || s.over || p.bankrupt) return o;
  if (s.phase === 'roll') {
    o.roll = true;
    o.bail = p.island > 0 && p.cash >= BAIL;
    o.ticket = p.island > 0 && p.escapeTickets > 0;
    o.fly = p.airport && p.island === 0 && p.cash >= AIRPORT_FEE;
  } else if (s.phase === 'act') {
    o.end = true;
    const idx = s.ctx.landed;
    if (idx !== null && idx === p.pos && CELLS[idx].type === 'city') {
      const c = s.cities[idx];
      if (!c.owner) o.buy = { cell: idx, price: CELLS[idx].price, can: p.cash >= CELLS[idx].price };
      else if (c.owner !== p.id && s.ctx.tollPaid && c.level < 4) {
        const price = takeoverPrice(idx, c.level);
        o.takeover = { cell: idx, price, can: p.cash >= price };
      }
    }
    o.build = buildTargets(s, p).map((b) => ({ ...b, can: p.cash >= b.cost }));
    if (s.ctx.festival) o.festival = ownedBy(s, p.id);
  } else if (s.phase === 'debt') {
    o.sell = ownedBy(s, p.id).map((i) => ({ cell: i, value: sellValue(i, s.cities[i].level) }));
  }
  return o;
}

export default {
  id: 'citytycoon',
  name: '도시 재벌',
  emoji: '🏙️',
  category: 'board',
  awaySupport: true,
  description: '주사위를 굴려 세계 도시를 돌며 땅을 사고 건물을 올려 통행료를 받는 부동산 보드게임',
  rules: [
    '주사위 2개를 굴려 32칸 판을 돕니다. 더블이면 한 번 더, 3연속 더블이면 휴양섬으로 갑니다. 출발 칸을 지나면 월급 200만.',
    '빈 도시에 도착하면 살 수 있고, 내 도시에 도착하면 건물을 올립니다(별장 1 → 별장 2 → 빌딩). 호텔은 빌딩이 있는 도시에 다시 도착했을 때 지을 수 있습니다.',
    '남의 도시에 도착하면 통행료를 냅니다. 같은 지역 도시를 모두 가지면(독점) 통행료 2배, 축제 도시는 또 2배. 통행료를 낸 뒤 원가의 1.5배로 그 도시를 인수할 수 있습니다(호텔은 불가).',
    '휴양섬: 더블이 나오거나 3턴이 지나면 탈출(보석금 100만 또는 무료 탈출권으로 바로 탈출). 축제: 내 도시 하나의 통행료를 2배로. 공항: 다음 차례에 50만을 내고 원하는 칸으로 이동.',
    '세금과 벌금은 시민 공원 기금에 쌓이고, 시민 공원에 도착한 사람이 모두 가져갑니다. 행운 칸에서는 행운 카드를 뽑습니다.',
    '돈이 모자라면 도시를 은행에 반값(건물 포함)에 팔아 갚고, 그래도 모자라면 파산합니다. 마지막 1명이 남거나 라운드 제한에 도달하면 총자산(현금+땅+건물)이 가장 많은 사람이 승리!',
    '자리를 비운 사람의 차례는 자동으로 주사위만 굴리고 통행료·세금 같은 의무만 처리합니다(구매·건설 없음).',
  ],
  minPlayers: 2,
  maxPlayers: 6,
  defaultMaxPlayers: 4,
  options: [
    {
      key: 'money',
      label: '시작 자금',
      choices: [
        { value: 'normal', label: `기본 (${START_MONEY.normal}만)` },
        { value: 'rich', label: `넉넉 (${START_MONEY.rich}만)` },
      ],
      default: 'normal',
    },
    {
      key: 'rounds',
      label: '게임 길이',
      choices: [
        { value: 0, label: '제한 없음' },
        { value: 20, label: '20라운드' },
        { value: 30, label: '30라운드' },
      ],
      default: 20,
    },
  ],

  setup(players, opts = {}) {
    const money = START_MONEY[opts.money] ?? START_MONEY.normal;
    const roundLimit = [0, 20, 30].includes(Number(opts.rounds)) ? Number(opts.rounds) : 20;
    const order = shuffle(players);
    return {
      players: order.map((p, i) => ({
        id: p.id,
        name: p.name,
        color: PLAYER_COLORS[i % PLAYER_COLORS.length],
        cash: money,
        pos: 0,
        island: 0,
        airport: false,
        bankrupt: false,
        bankruptOrder: 0,
        escapeTickets: 0,
        tollShields: 0,
      })),
      cities: CELLS.map((c) => (c.type === 'city' ? { owner: null, level: 0 } : null)),
      turn: 0,
      phase: 'roll',
      ctx: freshCtx(),
      round: 1,
      roundLimit,
      fund: 0,
      festival: null,
      deck: shuffle(CARDS.map((c) => c.id)),
      lastCard: null,
      lastRoll: null,
      lastMove: null,
      rollN: 0,
      moveN: 0,
      cardN: 0,
      debt: null,
      bankruptCount: 0,
      away: [],
      over: null,
      log: [],
    };
  },

  action(s, pid, a) {
    if (pid === null) {
      if (!a || a.type !== 'away') return { error: '알 수 없는 동작입니다' };
      const p = byId(s, a.pid);
      if (!p) return { error: '참가자가 아닙니다' };
      const want = !!a.away;
      if (want === isAway(s, p.id)) return {};
      if (want) {
        s.away.push(p.id);
        if (!s.over && !p.bankrupt) addLog(s, `💤 ${p.name}님 자리 비움 — 차례를 자동으로 진행합니다`);
      } else {
        s.away = s.away.filter((id) => id !== p.id);
        if (!s.over && !p.bankrupt) addLog(s, `👋 ${p.name}님이 돌아왔습니다`);
      }
      if (!s.over) settle(s);
      return {};
    }
    if (s.over) return { error: '게임이 끝났습니다' };
    const me = byId(s, pid);
    if (!me) return { error: '참가자가 아닙니다' };
    if (!a || typeof a.type !== 'string') return { error: '알 수 없는 동작입니다' };
    const p = cur(s);
    if (p.id !== pid) return { error: '당신의 차례가 아닙니다' };

    switch (a.type) {
      case 'roll':
        if (s.phase !== 'roll') return { error: '지금은 주사위를 굴릴 수 없습니다' };
        doRoll(s, p);
        break;
      case 'bail':
        if (s.phase !== 'roll' || p.island <= 0) return { error: '휴양섬에 있지 않습니다' };
        if (p.cash < BAIL) return { error: '보석금이 부족합니다' };
        p.cash -= BAIL;
        p.island = 0;
        addLog(s, `💰 ${p.name}님이 보석금 ${BAIL}만을 내고 휴양섬을 떠납니다.`);
        break;
      case 'ticket':
        if (s.phase !== 'roll' || p.island <= 0) return { error: '휴양섬에 있지 않습니다' };
        if (p.escapeTickets <= 0) return { error: '무료 탈출권이 없습니다' };
        p.escapeTickets--;
        p.island = 0;
        addLog(s, `🗝️ ${p.name}님이 무료 탈출권으로 휴양섬을 떠납니다.`);
        break;
      case 'fly': {
        if (s.phase !== 'roll' || !p.airport || p.island > 0) return { error: '지금은 비행할 수 없습니다' };
        if (!isInt(a.to, 0, N - 1) || a.to === AIRPORT) return { error: '이동할 칸을 고르세요' };
        if (p.cash < AIRPORT_FEE) return { error: '항공료가 부족합니다' };
        p.cash -= AIRPORT_FEE;
        p.airport = false;
        startMove(s, p);
        s.ctx.again = false;
        addLog(s, `✈️ ${p.name}님이 ${AIRPORT_FEE}만을 내고 ${CELLS[a.to].name}(으)로 날아갑니다.`);
        moveBy(s, p, (a.to - p.pos + N) % N, 'jump');
        land(s, p);
        break;
      }
      case 'buy': {
        const o = options(s);
        if (!o.buy) return { error: '살 수 있는 도시가 없습니다' };
        if (!o.buy.can) return { error: '돈이 부족합니다' };
        const idx = o.buy.cell;
        p.cash -= CELLS[idx].price;
        s.cities[idx] = { owner: p.id, level: 0 };
        s.ctx.startLevel = 0;
        addLog(s, `🏷️ ${p.name}님이 ${CELLS[idx].name}을(를) ${CELLS[idx].price}만에 샀습니다.`);
        break;
      }
      case 'build': {
        const t = buildTargets(s, p).find((b) => b.level === a.level);
        if (!t) return { error: '지을 수 없는 건물입니다' };
        if (p.cash < t.cost) return { error: '돈이 부족합니다' };
        const idx = s.ctx.landed;
        p.cash -= t.cost;
        s.cities[idx].level = t.level;
        addLog(s, `🏗️ ${p.name}님이 ${CELLS[idx].name}에 ${LEVEL_NAMES[t.level]}까지 지었습니다. (${t.cost}만)`);
        break;
      }
      case 'takeover': {
        const o = options(s);
        if (!o.takeover) return { error: '인수할 수 없습니다' };
        if (!o.takeover.can) return { error: '돈이 부족합니다' };
        const idx = o.takeover.cell;
        const owner = byId(s, s.cities[idx].owner);
        p.cash -= o.takeover.price;
        owner.cash += o.takeover.price;
        s.cities[idx].owner = p.id;
        addLog(s, `🤝 ${p.name}님이 ${owner.name}님의 ${CELLS[idx].name}을(를) ${o.takeover.price}만에 인수했습니다!`);
        break;
      }
      case 'festival': {
        if (s.phase !== 'act' || !s.ctx.festival) return { error: '축제를 열 수 없습니다' };
        if (!isInt(a.cell, 0, N - 1) || s.cities[a.cell]?.owner !== p.id) return { error: '내 도시를 고르세요' };
        s.festival = a.cell;
        s.ctx.festival = false;
        addLog(s, `🎊 ${p.name}님이 ${CELLS[a.cell].name}에서 축제를 엽니다! 통행료 2배`);
        break;
      }
      case 'endTurn':
        if (s.phase !== 'act') return { error: '아직 턴을 끝낼 수 없습니다' };
        endTurn(s, p);
        break;
      case 'sell':
        if (s.phase !== 'debt') return { error: '지금은 매각할 수 없습니다' };
        if (!isInt(a.cell, 0, N - 1) || s.cities[a.cell]?.owner !== p.id) return { error: '내 도시를 고르세요' };
        sellCity(s, p, a.cell);
        break;
      case 'bankrupt':
        if (s.phase !== 'debt') return { error: '지금은 파산할 수 없습니다' };
        bankrupt(s, p, s.debt.to);
        break;
      default:
        return { error: '알 수 없는 동작입니다' };
    }
    settle(s);
    return {};
  },

  view(s, pid) {
    const p = cur(s);
    return {
      players: s.players.map((q) => ({
        id: q.id,
        name: q.name,
        color: q.color,
        cash: q.cash,
        assets: q.bankrupt ? 0 : assetsOf(s, q),
        pos: q.pos,
        island: q.island,
        airport: q.airport,
        bankrupt: q.bankrupt,
        out: q.bankrupt,
        escapeTickets: q.escapeTickets,
        tollShields: q.tollShields,
        cities: ownedBy(s, q.id).length,
      })),
      cells: CELLS.map((c, i) => {
        if (c.type !== 'city') return { ...c, index: i };
        const st = s.cities[i];
        return {
          ...c,
          index: i,
          owner: st.owner,
          level: st.level,
          toll: st.owner ? tollOf(s, i) : null,
          fullSet: hasFullSet(s, i),
          tolls: TOLL_MULT.map((_, l) => baseToll(i, l)),
          buildCosts: BUILD_MULT.map((_, l) => (l ? buildCost(i, l) : 0)),
          value: cityValue(i, st.level),
          takeover: st.level < 4 ? takeoverPrice(i, st.level) : null,
        };
      }),
      groups: GROUPS,
      levelNames: LEVEL_NAMES,
      turn: s.turn,
      currentPlayerId: s.over ? null : p?.id,
      phase: s.over ? 'over' : s.phase,
      opts: options(s),
      ctx: { landed: s.ctx.landed, again: s.ctx.again, doubles: s.ctx.doubles },
      debt: s.debt,
      round: s.round,
      roundLimit: s.roundLimit,
      fund: s.fund,
      festival: s.festival,
      lastRoll: s.lastRoll,
      lastMove: s.lastMove,
      lastCard: s.lastCard,
      deckCount: s.deck.length,
      consts: { salary: SALARY, bail: BAIL, airportFee: AIRPORT_FEE, takeoverMult: TAKEOVER_MULT },
      away: s.away,
      over: s.over,
      log: s.log,
    };
  },
};
