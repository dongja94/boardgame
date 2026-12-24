import { useEffect, useRef, useState } from 'react';
import { cx } from './common.jsx';
import './drawrelay.css';

const W = 400;
const H = 300;
const MAX_IMAGE = 200 * 1024;
const COLORS = ['#111111', '#7c7c7c', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#f06292', '#8d6e63'];
const SIZES = [
  { v: 3, label: '가늘게' },
  { v: 7, label: '보통' },
  { v: 16, label: '굵게' },
];

export const PROMPTS = [
  '고양이가 피아노 학원에 지각했다',
  '펭귄이 사막에서 아이스크림을 판다',
  '할머니가 롤러스케이트로 출근한다',
  '공룡이 엘리베이터에 끼었다',
  '오징어가 넥타이를 매고 면접을 본다',
  '달팽이가 고속도로에서 과속 단속에 걸렸다',
  '외계인이 편의점에서 컵라면을 고른다',
  '강아지가 우산을 쓰고 산책을 시킨다',
  '바나나가 헬스장에서 근육 자랑을 한다',
  '눈사람이 찜질방에서 땀을 흘린다',
  '로봇이 김장을 하다가 고장 났다',
  '하마가 발레 공연의 주인공이 되었다',
  '선생님이 칠판 대신 케이크에 글씨를 쓴다',
  '토끼가 거북이에게 달리기를 배운다',
  '문어가 여덟 개의 휴대폰을 동시에 본다',
  '해적이 놀이공원에서 길을 잃었다',
  '우주비행사가 달에서 줄넘기를 한다',
  '닭이 알람 시계를 던져 버렸다',
  '기린이 터널을 지나가려고 고개를 숙였다',
  '아빠가 소파와 한 몸이 되었다',
  '곰이 꿀단지를 들고 은행에 저금하러 간다',
  '물고기가 자전거를 타고 등교한다',
  '마법사가 지팡이 대신 국자를 휘두른다',
  '피자가 하늘을 날아 배달된다',
  '수박이 수영장에서 튜브를 탄다',
  '좀비가 요가 수업에서 스트레칭을 한다',
  '코끼리가 쥐를 보고 의자 위로 올라갔다',
  '왕이 왕관을 잃어버려 냄비를 썼다',
  '양 한 마리가 잠이 안 와서 사람을 센다',
  '택배 상자 안에서 고양이가 나왔다',
  '비둘기가 공원에서 빵을 나눠 준다',
  '아이돌이 시골에서 소를 키운다',
  '라면이 냄비에서 탈출을 시도한다',
  '유령이 무서운 영화를 보고 비명을 지른다',
  '사자가 미용실에서 갈기를 자른다',
  '판다가 대나무로 젓가락을 만든다',
  '운동회에서 교장 선생님이 일등을 했다',
  '거미가 뜨개질로 목도리를 만든다',
  '자동차가 세차장에서 간지럼을 탄다',
  '용이 생일 케이크 촛불을 한 번에 껐다',
  '닌자가 도서관에서 몰래 책을 읽는다',
  '개구리가 노래방에서 고음을 지른다',
  '감자가 소파에 누워 텔레비전을 본다',
  '해바라기가 선글라스를 끼고 일광욕을 한다',
  '돼지가 저금통을 보고 깜짝 놀랐다',
  '산타가 여름휴가로 바다에 갔다',
  '고래가 분수처럼 물을 뿜어 무지개를 만든다',
  '햄스터가 쳇바퀴로 전기를 만든다',
  '눈이 내리는 날 펭귄이 썰매를 끈다',
  '삼촌이 낚시하다가 장화를 낚았다',
  '시계가 늦잠을 자서 모두가 지각했다',
  '공주가 드래곤과 팔씨름을 한다',
  '원숭이가 셀카봉으로 사진을 찍는다',
  '치킨 한 마리가 스스로 배달을 간다',
  '버스가 정류장을 지나쳐 달려간다',
  '소방관이 고양이를 구하러 나무에 올랐다',
  '책이 스스로 페이지를 넘기며 웃는다',
  '구름 위에서 양들이 축구를 한다',
  '할아버지가 드론으로 신문을 받는다',
  '악어가 치과에서 입을 크게 벌린다',
  '도넛이 훌라후프를 돌린다',
  '부엉이가 밤새 시험 공부를 한다',
  '눈사람이 녹지 않으려고 선풍기를 튼다',
  '경찰이 달팽이를 쫓아가는 중이다',
  '캥거루가 주머니에서 지갑을 꺼낸다',
  '김밥이 돗자리 위에서 소풍을 즐긴다',
];

function useNow(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function exportCanvas(canvas) {
  let url = canvas.toDataURL('image/webp', 0.6);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.6);
  if (url.length > MAX_IMAGE) url = canvas.toDataURL('image/jpeg', 0.35);
  return url;
}

function DrawCanvas({ apiRef, disabled }) {
  const ref = useRef(null);
  const strokes = useRef([]);
  const drawing = useRef(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(SIZES[1].v);
  const [eraser, setEraser] = useState(false);
  const [count, setCount] = useState(0);

  const ctx = () => ref.current.getContext('2d');

  function paintStroke(c, st) {
    c.strokeStyle = st.color;
    c.fillStyle = st.color;
    c.lineWidth = st.size;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const p = st.points;
    if (p.length === 1) {
      c.beginPath();
      c.arc(p[0][0], p[0][1], st.size / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]);
    c.stroke();
  }

  function redraw() {
    const c = ctx();
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, W, H);
    for (const st of strokes.current) paintStroke(c, st);
  }

  useEffect(() => {
    redraw();
    apiRef.current = {
      toDataURL: () => exportCanvas(ref.current),
      isEmpty: () => strokes.current.length === 0,
    };
    return () => {
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pos = (e) => {
    const r = ref.current.getBoundingClientRect();
    return [
      Math.max(0, Math.min(W, ((e.clientX - r.left) * W) / r.width)),
      Math.max(0, Math.min(H, ((e.clientY - r.top) * H) / r.height)),
    ];
  };

  function down(e) {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    ref.current.setPointerCapture?.(e.pointerId);
    const st = { color: eraser ? '#ffffff' : color, size: eraser ? Math.max(size, 14) : size, points: [pos(e)] };
    drawing.current = st;
    strokes.current.push(st);
    paintStroke(ctx(), st);
  }
  function move(e) {
    const st = drawing.current;
    if (!st) return;
    e.preventDefault();
    const p = pos(e);
    const last = st.points[st.points.length - 1];
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 1) return;
    st.points.push(p);
    const c = ctx();
    c.strokeStyle = st.color;
    c.lineWidth = st.size;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(last[0], last[1]);
    c.lineTo(p[0], p[1]);
    c.stroke();
  }
  function up() {
    if (drawing.current) {
      drawing.current = null;
      setCount(strokes.current.length);
    }
  }
  function undo() {
    strokes.current.pop();
    setCount(strokes.current.length);
    redraw();
  }
  function clearAll() {
    strokes.current = [];
    setCount(0);
    redraw();
  }

  return (
    <div className="drawrelay-draw">
      <canvas
        ref={ref}
        width={W}
        height={H}
        className={cx('drawrelay-canvas', disabled && 'disabled')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      />
      <div className="drawrelay-tools">
        <div className="drawrelay-colors">
          {COLORS.map((c) => (
            <button
              key={c}
              className={cx('drawrelay-color', !eraser && color === c && 'active')}
              style={{ background: c }}
              aria-label={`색 ${c}`}
              onClick={() => {
                setColor(c);
                setEraser(false);
              }}
            />
          ))}
        </div>
        <div className="drawrelay-tool-row">
          {SIZES.map((s) => (
            <button key={s.v} className={cx('drawrelay-size', size === s.v && 'active')} onClick={() => setSize(s.v)} title={s.label}>
              <span style={{ width: s.v + 2, height: s.v + 2 }} />
            </button>
          ))}
          <button className={cx('btn xs', eraser ? 'primary' : 'ghost')} onClick={() => setEraser(!eraser)}>
            🧽 지우개
          </button>
          <button className="btn xs ghost" onClick={undo} disabled={!count}>
            ↩ 되돌리기
          </button>
          <button className="btn xs ghost" onClick={clearAll} disabled={!count}>
            🗑 전체 지우기
          </button>
        </div>
      </div>
    </div>
  );
}

function Countdown({ deadline }) {
  const now = useNow(!!deadline);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <span className={cx('drawrelay-timer', left <= 10 && 'urgent')}>⏱ {left}초</span>;
}

function Entry({ e }) {
  if (e.kind === 'draw') {
    return e.content ? <img className="drawrelay-img" src={e.content} alt="그림" /> : <div className="drawrelay-img empty">(빈 그림)</div>;
  }
  return <div className={cx('drawrelay-text', e.timeout && 'muted')}>“{e.content}”</div>;
}

function PlayPhase({ view, meId, act }) {
  const { task, kind, step, deadline } = view;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const canvasApi = useRef(null);
  const autoSent = useRef(-1);
  const now = useNow(!!deadline);

  useEffect(() => {
    setText('');
  }, [step]);

  async function submit(auto = false) {
    if (busy || !task || task.submitted) return;
    let a;
    if (kind === 'draw') {
      const image = canvasApi.current?.toDataURL();
      if (!image) return;
      a = { type: 'submit', step, image };
    } else {
      const t = text.trim();
      if (!t) return; // 빈 문장은 마감 시 서버가 시간 초과로 처리
      a = { type: 'submit', step, text: t };
    }
    setBusy(true);
    await act(a);
    setBusy(false);
  }

  // 마감 직전 자동 제출
  useEffect(() => {
    if (!task || task.submitted || !deadline) return;
    if (deadline - now < 1200 && autoSent.current !== step) {
      autoSent.current = step;
      submit(true);
    }
  });

  if (!task) return <div className="drawrelay-wait">👀 관전 중 — {step + 1}단계 진행 중</div>;

  const others = view.players.filter((p) => !p.submitted).length;
  if (task.submitted) {
    return (
      <div className="drawrelay-wait">
        ✅ 제출 완료! <span className="muted">다른 사람을 기다리는 중… ({others}명 남음)</span>
      </div>
    );
  }

  return (
    <div className="drawrelay-task">
      {step === 0 ? (
        <div className="drawrelay-prompt-label">✏️ 친구들이 그릴 재미있는 문장을 써 주세요</div>
      ) : kind === 'draw' ? (
        <>
          <div className="drawrelay-prompt-label">🖌 이 문장을 그림으로 그려 주세요 (글자는 쓰지 마세요!)</div>
          <Entry e={task.prev} />
        </>
      ) : (
        <>
          <div className="drawrelay-prompt-label">🤔 이 그림은 어떤 문장일까요?</div>
          <Entry e={task.prev} />
        </>
      )}

      {kind === 'draw' ? (
        <>
          <DrawCanvas key={step} apiRef={canvasApi} disabled={busy} />
          <button className="btn primary lg" onClick={() => submit()} disabled={busy}>
            그림 제출
          </button>
        </>
      ) : (
        <form
          className="drawrelay-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            value={text}
            maxLength={80}
            placeholder={step === 0 ? '예: 고양이가 피아노 학원에 지각했다' : '그림을 보고 문장으로 맞혀 보세요'}
            onChange={(e) => setText(e.target.value)}
            autoFocus
          />
          <div className="row gap-sm drawrelay-form-btns">
            {step === 0 && (
              <button type="button" className="btn ghost" onClick={() => setText(PROMPTS[Math.floor(Math.random() * PROMPTS.length)])}>
                🎲 추천 제시어
              </button>
            )}
            <button type="submit" className="btn primary" disabled={busy || !text.trim()}>
              제출
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function RevealPhase({ view, act }) {
  const { reveal, sheets } = view;
  const [viewing, setViewing] = useState(null);
  const bottom = useRef(null);
  const curIdx = view.over ? sheets.length - 1 : reveal.sheet;
  const shown = viewing ?? curIdx;
  const sheet = sheets[Math.min(shown, sheets.length - 1)];
  const cur = sheets[curIdx];
  const sheetDone = cur.entries.length >= cur.total;
  const last = reveal.sheet >= reveal.totalSheets - 1;

  useEffect(() => {
    setViewing(null);
  }, [reveal.sheet]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [reveal.count, reveal.sheet]);

  const next = (whole) => act({ type: 'next', sheet: reveal.sheet, count: reveal.count, whole: !!whole });

  return (
    <div className="drawrelay-reveal">
      <div className="drawrelay-tabs">
        {sheets.map((s, i) => (
          <button key={s.owner} className={cx('btn xs', i === shown ? 'primary' : 'ghost')} onClick={() => setViewing(i)}>
            {s.ownerName}의 시트
          </button>
        ))}
        <span className="muted small">
          {curIdx + 1} / {reveal.totalSheets}
        </span>
      </div>
      <div className="drawrelay-sheet">
        {sheet.entries.map((e, i) => (
          <div key={i} className="drawrelay-sheet-item">
            <div className="drawrelay-by">
              {i === 0 ? '📝' : e.kind === 'draw' ? '🖌' : '🤔'} {e.name}
            </div>
            <Entry e={e} />
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {!view.over && (
        <div className="row gap-sm drawrelay-reveal-btns">
          {!sheetDone ? (
            <>
              <button className="btn primary lg" onClick={() => next(false)}>
                ▶ 다음 장면
              </button>
              <button className="btn ghost" onClick={() => next(true)}>
                ⏩ 시트 전체 보기
              </button>
            </>
          ) : (
            <button className="btn primary lg" onClick={() => next(false)}>
              {last ? '🏁 마치기' : '📄 다음 시트'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function DrawRelayBoard({ view, meId, act }) {
  const armed = useRef(false);
  useEffect(() => {
    if (!armed.current && meId && view.phase === 'play' && view.step === 0) {
      armed.current = true;
      act({ type: 'arm' });
    }
  }, [meId, view.phase, view.step, act]);

  const play = view.phase === 'play';
  return (
    <div className="board drawrelay-board">
      <div className="drawrelay-head">
        <span className="drawrelay-step">
          {play
            ? `${view.step + 1} / ${view.totalSteps}단계 · ${view.step === 0 ? '문장 쓰기' : view.kind === 'draw' ? '그림 그리기' : '문장 맞히기'}`
            : '🎉 공개 시간'}
        </span>
        {play && <Countdown deadline={view.deadline} />}
      </div>
      <div className="drawrelay-players">
        {view.players.map((p) => (
          <span key={p.id} className={cx('drawrelay-chip', p.submitted && 'done', p.id === meId && 'me')}>
            {play && (p.submitted ? '✅ ' : '⌛ ')}
            {p.name}
            {p.id === meId && ' (나)'}
          </span>
        ))}
      </div>
      {play ? <PlayPhase view={view} meId={meId} act={act} /> : <RevealPhase view={view} act={act} />}
    </div>
  );
}
