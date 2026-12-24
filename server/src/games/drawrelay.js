import { addLog, optionChoices } from './util.js';

const TEXT_MS = 40_000;
const DRAW_OPTIONS = [60, 90, 120];
/** 클라이언트가 마감 직전에 자동 제출할 수 있도록 서버 마감은 조금 늦게 처리한다 */
export const GRACE_MS = 2500;
export const MAX_TEXT = 80;
export const MAX_IMAGE = 200 * 1024;
export const TIMEOUT_TEXT = '(시간 초과)';
export const AWAY_TEXT = '(자리 비움)';
const IMAGE_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;

export function validImage(v) {
  return typeof v === 'string' && v.length <= MAX_IMAGE && IMAGE_RE.test(v);
}

/** 단계 k 에서 플레이어 i 가 맡는 시트 번호 */
export const sheetFor = (n, i, k) => (((i - k) % n) + n) % n;
/** 단계 k 의 종류: 짝수 = 글, 홀수 = 그림 */
export const kindOf = (k) => (k % 2 === 0 ? 'text' : 'draw');

function stepMs(s) {
  return kindOf(s.step) === 'draw' ? s.drawSec * 1000 : TEXT_MS;
}

function startStep(s) {
  const ms = stepMs(s);
  s.deadline = Date.now() + ms;
  submitAway(s);
  return { after: { ms: ms + GRACE_MS, action: { type: 'timeout', step: s.step } } };
}

const isAway = (s, id) => (s.away || []).includes(id);

/** 이탈 중인 사람의 이번 단계 몫을 '(자리 비움)' 문장 / 빈 그림으로 제출 처리 */
function submitAway(s) {
  const n = s.players.length;
  const names = [];
  s.players.forEach((p, i) => {
    if (!isAway(s, p.id)) return;
    const sheet = s.sheets[sheetFor(n, i, s.step)];
    if (sheet.entries[s.step]) return;
    const kind = kindOf(s.step);
    sheet.entries[s.step] = { by: p.id, kind, content: kind === 'draw' ? null : AWAY_TEXT, timeout: true, away: true };
    names.push(p.name);
  });
  if (names.length) addLog(s, `💤 ${names.join(', ')}님 자리 비움 — 자동 제출`);
}

/** 이탈하지 않은 사람이 1명 이상이고 모두 제출했으면 true (모두 이탈했으면 타이머를 기다린다) */
function stepComplete(s) {
  return s.players.some((p) => !isAway(s, p.id)) && s.players.every((_, i) => submitted(s, i));
}

/** 서버 동작: 잠시 이탈 / 복귀 */
function setAway(s, a) {
  s.away = s.away || [];
  const p = s.players.find((x) => x.id === a.pid);
  if (!p) return { error: '참가자가 아닙니다' };
  const away = a.away !== false;
  if (away === isAway(s, p.id)) return {};
  if (!away) {
    s.away = s.away.filter((id) => id !== p.id);
    if (!s.over) addLog(s, `🙋 ${p.name}님이 복귀했습니다`);
    return {};
  }
  s.away.push(p.id);
  if (s.over || s.phase !== 'play') {
    if (!s.over) addLog(s, `💤 ${p.name}님이 잠시 자리를 비웠습니다`);
    return {};
  }
  submitAway(s);
  if (stepComplete(s)) {
    s.started = true;
    return finishStep(s);
  }
  return {};
}

function finishStep(s) {
  const n = s.players.length;
  // 미제출자 처리
  s.players.forEach((p, i) => {
    const sheet = s.sheets[sheetFor(n, i, s.step)];
    if (!sheet.entries[s.step]) {
      sheet.entries[s.step] = { by: p.id, kind: kindOf(s.step), content: kindOf(s.step) === 'draw' ? null : TIMEOUT_TEXT, timeout: true };
    }
  });
  s.step++;
  if (s.step >= s.totalSteps) {
    s.phase = 'reveal';
    s.deadline = null;
    s.reveal = { sheet: 0, count: 1 };
    addLog(s, '모든 단계가 끝났습니다! 시트를 하나씩 공개합니다.');
    return {};
  }
  addLog(s, `${s.step + 1}단계: ${kindOf(s.step) === 'draw' ? '받은 문장을 그림으로 그리세요' : '받은 그림을 보고 문장으로 맞혀 보세요'}`);
  return startStep(s);
}

/** 첫 단계 타이머를 아직 걸지 않았으면 남은 시간만큼 건다 */
function armFirst(s) {
  if (s.started || s.phase !== 'play' || s.step !== 0) return {};
  s.started = true;
  const left = Math.max(1000, s.deadline - Date.now());
  return { after: { ms: left + GRACE_MS, action: { type: 'timeout', step: s.step } } };
}

function submitted(s, i) {
  return !!s.sheets[sheetFor(s.players.length, i, s.step)].entries[s.step];
}

export default {
  id: 'drawrelay',
  startAction: { type: 'arm' },
  awaySupport: true,
  name: '그림 릴레이',
  emoji: '🎨',
  description: '문장 → 그림 → 문장… 시트를 돌려 가며 그리고 맞히는 웃음 폭발 릴레이',
  category: 'party',
  rules: [
    '첫 단계에서 모두 자기 시트에 재미있는 문장(제시어)을 씁니다.',
    '시트가 옆 사람에게 넘어가면 받은 문장을 그림으로 그립니다.',
    '다음 사람은 앞 사람의 그림만 보고 어떤 문장인지 추측해 씁니다. 이렇게 글과 그림을 번갈아 이어 갑니다.',
    '모든 단계는 동시에 진행되며, 모두 제출하거나 시간이 끝나면 다음 단계로 넘어갑니다.',
    '시트가 한 바퀴 돌면 시트를 하나씩 공개하며 문장이 어떻게 변했는지 함께 봅니다.',
    '승패는 없습니다. 가장 엉뚱하게 변한 시트를 골라 보세요!',
  ],
  minPlayers: 3,
  maxPlayers: 10,
  defaultMaxPlayers: 6,
  options: [
    { key: 'drawSec', label: '그림 시간', choices: optionChoices(DRAW_OPTIONS, (v) => `${v}초`), default: 90 },
  ],

  setup(players, options) {
    const drawSec = DRAW_OPTIONS.includes(Number(options?.drawSec)) ? Number(options.drawSec) : 90;
    const s = {
      players: players.map((p) => ({ id: p.id, name: p.name })),
      sheets: players.map((p) => ({ owner: p.id, entries: [] })),
      drawSec,
      step: 0,
      totalSteps: players.length,
      phase: 'play',
      deadline: Date.now() + TEXT_MS,
      reveal: null,
      started: false,
      away: [],
      over: null,
      log: ['1단계: 자기 시트에 재미있는 문장을 써 주세요'],
    };
    return s;
  },

  action(s, pid, a) {
    if (pid === null && a?.type === 'away') return setAway(s, a);
    if (s.over) return { error: '게임이 끝났습니다' };

    if (pid === null) {
      if (a.type === 'timeout') {
        if (s.phase !== 'play' || a.step !== s.step) return { error: '지난 예약' };
        addLog(s, '시간 종료!');
        return finishStep(s);
      }
      return { error: '허용되지 않은 동작' };
    }

    const idx = s.players.findIndex((p) => p.id === pid);
    if (idx < 0) return { error: '참가자가 아닙니다' };

    if (a.type === 'submit') {
      if (s.phase !== 'play') return { error: '지금은 제출할 수 없습니다' };
      if (a.step !== undefined && Number(a.step) !== s.step) return { error: '이미 지난 단계입니다' };
      if (submitted(s, idx)) return { error: '이미 제출했습니다' };
      const kind = kindOf(s.step);
      let content;
      if (kind === 'text') {
        if (typeof a.text !== 'string') return { error: '문장을 입력하세요' };
        content = a.text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
        if (!content) return { error: '문장을 입력하세요' };
      } else {
        if (!validImage(a.image)) return { error: '그림 데이터가 올바르지 않거나 너무 큽니다' };
        content = a.image;
      }
      const sheet = s.sheets[sheetFor(s.players.length, idx, s.step)];
      sheet.entries[s.step] = { by: pid, kind, content };
      if (stepComplete(s)) {
        s.started = true;
        return finishStep(s);
      }
      return armFirst(s);
    }

    if (a.type === 'arm') {
      // 첫 단계 타이머 시작 (setup 에서는 타이머를 걸 수 없어서 클라이언트가 접속 시 보낸다)
      return armFirst(s);
    }

    if (a.type === 'next') {
      if (s.phase !== 'reveal') return { error: '지금은 공개 단계가 아닙니다' };
      const r = s.reveal;
      const total = s.sheets[r.sheet].entries.length;
      if (a.sheet !== undefined && (Number(a.sheet) !== r.sheet || Number(a.count) !== r.count)) {
        return { error: '이미 다음으로 넘어갔습니다' };
      }
      if (r.count < total) {
        r.count = a.whole ? total : r.count + 1;
      } else if (r.sheet < s.sheets.length - 1) {
        r.sheet++;
        r.count = 1;
      } else {
        s.over = {
          winners: s.players.map((p) => p.id),
          message: '모든 시트 공개 완료',
        };
        addLog(s, '모든 시트 공개 완료! 수고하셨습니다.');
      }
      return {};
    }

    return { error: '알 수 없는 동작입니다' };
  },

  view(s, pid) {
    const n = s.players.length;
    const idx = s.players.findIndex((p) => p.id === pid);
    const base = {
      phase: s.phase,
      step: s.step,
      totalSteps: s.totalSteps,
      drawSec: s.drawSec,
      over: s.over,
      log: s.log,
      away: s.away || [],
      currentPlayerId: null,
    };
    if (s.phase === 'play') {
      const kind = kindOf(s.step);
      let task = null;
      if (idx >= 0) {
        const sheet = s.sheets[sheetFor(n, idx, s.step)];
        const prev = s.step > 0 ? sheet.entries[s.step - 1] : null;
        const mine = sheet.entries[s.step];
        task = {
          prev: prev ? { kind: prev.kind, content: prev.content } : null,
          submitted: !!mine,
        };
      }
      return {
        ...base,
        kind,
        deadline: s.deadline,
        players: s.players.map((p, i) => ({ id: p.id, name: p.name, submitted: submitted(s, i) })),
        task,
      };
    }
    // 공개 단계 / 종료: 현재 공개 중인 시트와 그 이전 시트만
    const r = s.reveal;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name || '?';
    const lastSheet = s.over ? s.sheets.length - 1 : r.sheet;
    const sheets = s.sheets.slice(0, lastSheet + 1).map((sh, si) => ({
      owner: sh.owner,
      ownerName: nameOf(sh.owner),
      total: sh.entries.length,
      entries: (si === r.sheet && !s.over ? sh.entries.slice(0, r.count) : sh.entries).map((e) => ({
        by: e.by,
        name: nameOf(e.by),
        kind: e.kind,
        content: e.content,
        timeout: !!e.timeout,
        away: !!e.away,
      })),
    }));
    return {
      ...base,
      players: s.players.map((p) => ({ id: p.id, name: p.name })),
      reveal: { ...r, totalSheets: s.sheets.length },
      sheets,
    };
  },
};
