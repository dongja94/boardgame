import { emitAck } from '../lib/api.js';
import { toast } from '../components/Toast.jsx';
import RummyBoard from './RummyBoard.jsx';
import MemoryBoard from './MemoryBoard.jsx';
import FruitBellBoard from './FruitBellBoard.jsx';
import PokerBoard from './PokerBoard.jsx';
import OneCardBoard from './OneCardBoard.jsx';
import HulaBoard from './HulaBoard.jsx';
import GomokuBoard from './GomokuBoard.jsx';
import Connect4Board from './Connect4Board.jsx';
import ReversiBoard from './ReversiBoard.jsx';
import CheckersBoard from './CheckersBoard.jsx';
import UltimateTTTBoard from './UltimateTTTBoard.jsx';
import StackToeBoard from './StackToeBoard.jsx';
import WallMazeBoard from './WallMazeBoard.jsx';
import WordSpyBoard from './WordSpyBoard.jsx';
import LiarBoard from './LiarBoard.jsx';
import TelepathyBoard from './TelepathyBoard.jsx';
import DrawRelayBoard from './DrawRelayBoard.jsx';
import BluffBloomBoard from './BluffBloomBoard.jsx';
import GemsBoard from './GemsBoard.jsx';
import CodebreakBoard from './CodebreakBoard.jsx';
import RoyalLetterBoard from './RoyalLetterBoard.jsx';
import CityTycoonBoard from './CityTycoonBoard.jsx';
import { useMemo } from 'react';
import { GameLog, AwayContext } from './common.jsx';
import { useGames } from '../lib/context.jsx';

export const BOARDS = {
  rummy: RummyBoard,
  memory: MemoryBoard,
  fruitbell: FruitBellBoard,
  poker: PokerBoard,
  onecard: OneCardBoard,
  hula: HulaBoard,
  gomoku: GomokuBoard,
  connect4: Connect4Board,
  reversi: ReversiBoard,
  checkers: CheckersBoard,
  ultimatettt: UltimateTTTBoard,
  stacktoe: StackToeBoard,
  wallmaze: WallMazeBoard,
  wordspy: WordSpyBoard,
  liar: LiarBoard,
  telepathy: TelepathyBoard,
  drawrelay: DrawRelayBoard,
  bluffbloom: BluffBloomBoard,
  gems: GemsBoard,
  codebreak: CodebreakBoard,
  royalletter: RoyalLetterBoard,
  citytycoon: CityTycoonBoard,
};

export default function GameView({ room, view, meId, act, socket }) {
  const Board = BOARDS[room.gameId];
  const isPlayer = room.players.some((p) => p.id === meId);
  const isHost = room.hostId === meId;

  const call = (ev, payload) => emitAck(socket, ev, payload).catch((e) => toast(e.message, 'error'));
  const { games } = useGames();
  const awaySupport = !!games?.find((g) => g.id === room.gameId)?.awaySupport;
  const awaySet = useMemo(() => new Set(room.players.filter((p) => p.away).map((p) => p.id)), [room.players]);
  const meAway = awaySet.has(meId);

  if (!Board) {
    return (
      <div className="game-view">
        <div className="spectator-banner">이 게임은 지금 버전에서 지원하지 않습니다. 앱을 최신 버전으로 업데이트해 주세요.</div>
      </div>
    );
  }

  return (
    <AwayContext.Provider value={awaySet}>
    <div className="game-view">
      {!isPlayer && <div className="spectator-banner">👀 관전 중입니다. 다음 게임부터 참여할 수 있어요.</div>}
      {isPlayer && meAway && !view.over && (
        <div className="away-banner">
          <span>
            💤 자리 비움 중 — {awaySupport ? '내 차례는 자동으로 건너뜁니다.' : '상대가 돌아올 때까지 기다립니다.'}
          </span>
          <button className="btn primary sm" onClick={() => call('room:away', { away: false })}>
            🙋 복귀
          </button>
        </div>
      )}
      <Board view={view} meId={isPlayer ? meId : null} act={act} />
      <div className="game-footer">
        <GameLog log={view.log} />
        {isPlayer && !meAway && !view.over && (
          <div className="host-bar">
            <button
              className="btn ghost xs"
              title={awaySupport ? '잠시 자리를 비우면 내 차례를 건너뜁니다' : '상대에게 자리 비움으로 표시됩니다'}
              onClick={() => call('room:away', { away: true })}
            >
              💤<span className="btn-label"> 잠시 이탈</span>
            </button>
          </div>
        )}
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
    </AwayContext.Provider>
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
