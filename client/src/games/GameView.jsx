import { emitAck } from '../lib/api.js';
import { toast } from '../components/Toast.jsx';
import RummyBoard from './RummyBoard.jsx';
import MemoryBoard from './MemoryBoard.jsx';
import FruitBellBoard from './FruitBellBoard.jsx';
import PokerBoard from './PokerBoard.jsx';
import OneCardBoard from './OneCardBoard.jsx';
import HulaBoard from './HulaBoard.jsx';
import { GameLog } from './common.jsx';

const BOARDS = {
  rummy: RummyBoard,
  memory: MemoryBoard,
  fruitbell: FruitBellBoard,
  poker: PokerBoard,
  onecard: OneCardBoard,
  hula: HulaBoard,
};

export default function GameView({ room, view, meId, act, socket }) {
  const Board = BOARDS[room.gameId];
  const isPlayer = room.players.some((p) => p.id === meId);
  const isHost = room.hostId === meId;

  const call = (ev) => emitAck(socket, ev).catch((e) => toast(e.message, 'error'));

  return (
    <div className="game-view">
      {!isPlayer && <div className="spectator-banner">👀 관전 중입니다. 다음 게임부터 참여할 수 있어요.</div>}
      <Board view={view} meId={isPlayer ? meId : null} act={act} />
      <div className="game-footer">
        <GameLog log={view.log} />
        {isHost && !view.over && (
          <div className="host-bar">
            <button
              className="btn ghost xs"
              onClick={() => confirm('게임을 중단하고 대기실로 돌아갈까요?') && call('room:toLobby')}
            >
              ⏹ 중단
            </button>
          </div>
        )}
      </div>
      {view.over && <GameOver over={view.over} meId={meId} isHost={isHost} call={call} />}
    </div>
  );
}

function GameOver({ over, meId, isHost, call }) {
  const won = over.winners?.includes(meId);
  return (
    <div className="gameover-backdrop">
      <div className="gameover">
        <div className="gameover-emoji">{won ? '🏆' : '🎉'}</div>
        <h2>{won ? '승리했습니다!' : '게임 종료'}</h2>
        <p>{over.message}</p>
        {over.results && (
          <table className="results">
            <tbody>
              {over.results.map((r, i) => (
                <tr key={r.id} className={over.winners?.includes(r.id) ? 'winner' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    {r.name}
                    {r.id === meId && ' (나)'}
                  </td>
                  <td className="num">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {isHost ? (
          <div className="row gap">
            <button className="btn primary" onClick={() => call('room:start')}>
              🔄 다시 하기
            </button>
            <button className="btn ghost" onClick={() => call('room:toLobby')}>
              대기실로
            </button>
          </div>
        ) : (
          <p className="muted small">방장이 다음 게임을 준비하고 있어요…</p>
        )}
      </div>
    </div>
  );
}
