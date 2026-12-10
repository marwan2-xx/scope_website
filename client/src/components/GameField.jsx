import { useState } from 'react';

const CUSTOM_GAME = '__custom_game__';

// Esports Charts 2026 peak-viewership ranking, checked December 10, 2026.
const ESPORTS_GAMES = [
  'Mobile Legends: Bang Bang',
  'League of Legends',
  'Counter-Strike',
  'Dota 2',
  'PUBG Mobile',
  'Valorant',
  'Free Fire',
  'Fortnite',
  'PUBG: Battlegrounds',
  'Honor of Kings',
  'Arena of Valor',
  'Battlegrounds Mobile India',
  'Rocket League',
  'Apex Legends',
  'EA Sports FC Online',
  'Overwatch',
  'Call of Duty',
  'Magic Chess: Go Go',
  'GeoGuessr',
  'Call of Duty: Warzone',
];

export default function GameField({ value, onChange, disabled }) {
  const [manual, setManual] = useState(() => Boolean(value) && !ESPORTS_GAMES.includes(value));
  const [customGame, setCustomGame] = useState(manual ? value : '');

  const selectGame = (event) => {
    const selection = event.target.value;
    const isCustom = selection === CUSTOM_GAME;
    setManual(isCustom);
    onChange(isCustom ? customGame : selection);
  };

  return (
    <>
      <label>Game
        <select value={manual ? CUSTOM_GAME : value} onChange={selectGame} disabled={disabled}>
          <option value={CUSTOM_GAME}>Add a game manually</option>
          {ESPORTS_GAMES.map((game) => <option key={game} value={game}>{game}</option>)}
          <option value="">No game selected</option>
        </select>
      </label>
      {manual && (
        <label>Game name
          <input value={value} required pattern={'.*\\S.*'} disabled={disabled} onChange={(event) => {
            setCustomGame(event.target.value);
            onChange(event.target.value);
          }} />
        </label>
      )}
    </>
  );
}
