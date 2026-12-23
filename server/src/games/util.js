import crypto from 'node:crypto';

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function addLog(s, msg) {
  s.log.push(msg);
  if (s.log.length > 40) s.log.splice(0, s.log.length - 40);
}

export const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const SUIT_NAME = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' };

export function rankLabel(r) {
  return { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r);
}

export function cardLabel(c) {
  if (c.joker) return c.joker === 'color' ? '컬러 조커' : '흑백 조커';
  return SUIT_SYMBOL[c.suit] + rankLabel(c.rank);
}

/** 52장 (+ 조커 2장) 트럼프 덱 */
export function makeDeck({ jokers = false } = {}) {
  const d = [];
  let id = 0;
  for (const suit of ['S', 'H', 'D', 'C']) {
    for (let r = 1; r <= 13; r++) d.push({ id: id++, suit, rank: r });
  }
  if (jokers) {
    d.push({ id: id++, suit: 'JK', rank: 0, joker: 'black' });
    d.push({ id: id++, suit: 'JK', rank: 0, joker: 'color' });
  }
  return d;
}

export function optionChoices(values, fmt = (v) => String(v)) {
  return values.map((v) => ({ value: v, label: fmt(v) }));
}
