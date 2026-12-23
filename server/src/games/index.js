import rummy from './rummy.js';
import memory from './memory.js';
import fruitbell from './fruitbell.js';
import onecard from './onecard.js';
import poker from './poker.js';
import hula from './hula.js';

/**
 * 게임 모듈 규약
 *  - setup(players, options) → state
 *  - action(state, playerId|null, action) → { error } | { after?: { ms, action } }  (state 를 직접 수정. null 은 서버 예약 동작)
 *  - view(state, playerId) → 해당 플레이어에게 보여줄 정보 (남의 패는 숨김)
 *  - state.over = { winners: [id], message, results?: [{id,name,points}] } 이면 게임 종료
 */
const games = [rummy, memory, fruitbell, onecard, poker, hula];
const byId = new Map(games.map((g) => [g.id, g]));

export const getGame = (id) => byId.get(id);

export function gameList() {
  return games.map(({ id, name, emoji, description, rules, minPlayers, maxPlayers, defaultMaxPlayers, options }) => ({
    id, name, emoji, description, rules, minPlayers, maxPlayers, defaultMaxPlayers, options,
  }));
}

export function normalizeOptions(game, options = {}) {
  const out = {};
  for (const o of game.options || []) {
    const v = options?.[o.key];
    const match = o.choices.find((c) => String(c.value) === String(v));
    out[o.key] = match ? match.value : o.default;
  }
  return out;
}
