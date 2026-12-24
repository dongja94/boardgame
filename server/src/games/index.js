import rummy from './rummy.js';
import memory from './memory.js';
import fruitbell from './fruitbell.js';
import onecard from './onecard.js';
import poker from './poker.js';
import hula from './hula.js';
import gomoku from './gomoku.js';
import connect4 from './connect4.js';
import reversi from './reversi.js';
import checkers from './checkers.js';
import ultimatettt from './ultimatettt.js';
import stacktoe from './stacktoe.js';
import wallmaze from './wallmaze.js';
import wordspy from './wordspy.js';
import liar from './liar.js';
import telepathy from './telepathy.js';
import drawrelay from './drawrelay.js';
import bluffbloom from './bluffbloom.js';
import gems from './gems.js';
import codebreak from './codebreak.js';
import royalletter from './royalletter.js';
import citytycoon from './citytycoon.js';

/**
 * 게임 모듈 규약
 *  - setup(players, options) → state
 *  - action(state, playerId|null, action) → { error } | { after?: { ms, action } }  (state 를 직접 수정. null 은 서버 예약 동작)
 *  - view(state, playerId) → 해당 플레이어에게 보여줄 정보 (남의 패는 숨김)
 *  - awaySupport (선택): true 면 잠시 이탈 시 action(state, null, {type:'away', pid, away}) 를 받아 그 사람 차례를 건너뛴다
 *  - startAction (선택): 게임 시작 직후 서버가 action(state, null, startAction) 을 한 번 호출 (첫 타이머 등)
 *  - state.over = { winners: [id], message, results?: [{id,name,points}] } 이면 게임 종료
 */
const games = [
  rummy, memory, fruitbell, onecard, poker, hula, gems, codebreak, royalletter,
  citytycoon, gomoku, connect4, reversi, checkers, ultimatettt, stacktoe, wallmaze,
  wordspy, liar, telepathy, drawrelay, bluffbloom,
];
const byId = new Map(games.map((g) => [g.id, g]));

export const getGame = (id) => byId.get(id);

export function gameList() {
  return games.map(({ id, name, emoji, description, category = 'card', rules, minPlayers, maxPlayers, defaultMaxPlayers, options, awaySupport = false }) => ({
    id, name, emoji, description, category, rules, minPlayers, maxPlayers, defaultMaxPlayers, options, awaySupport,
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
