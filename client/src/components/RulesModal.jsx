import Modal from './Modal.jsx';

export default function RulesModal({ game, onClose }) {
  if (!game) return null;
  return (
    <Modal title={`${game.emoji} ${game.name} 규칙`} onClose={onClose}>
      <p className="muted">{game.description}</p>
      <ol className="rules">
        {game.rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ol>
      <p className="muted small">
        인원: {game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers}~${game.maxPlayers}`}명
      </p>
    </Modal>
  );
}
