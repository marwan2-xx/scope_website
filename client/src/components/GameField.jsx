import { useState } from 'react';

const CUSTOM_GAME = '__custom_game__';

// Esports Charts 2026 peak-viewership ranking, checked December 10, 2026.
export const ESPORTS_GAMES = [
  'League of Legends',
  'Counter-Strike',
  'Call of Duty',
  'Dota 2',
  'Valorant',
  'Fortnite',
  'PUBG: Battlegrounds',
  'Arc Raiders',
  'Rocket League',
  'Apex Legends',
  'EA Sports FC Online',
  'Overwatch',
  'Free Fire',
  'PUBG Mobile',
  'GeoGuessr',
  'Chess.com',
  'Hearthstone',
  'StarCraft II',
  'World of Warcraft',
  'Teamfight Tactics',
  'Minecraft',
  'Forza Horizon',
  'TrackMania',
  'iRacing',
  'Assetto Corsa',
  'Clash Royale',
  'Brawl Stars'
];

export function gameTagLink(game) {
  const tag = game.trim();
  const listedGame = ESPORTS_GAMES.find((title) => title.toLowerCase() === tag.toLowerCase());
  const query = new URLSearchParams(listedGame ? { game: listedGame } : { q: tag });
  return `/?${query}`;
}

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
