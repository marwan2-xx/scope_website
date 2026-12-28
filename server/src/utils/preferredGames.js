function normalizePreferredGames(games) {
  if (!Array.isArray(games) || games.length > 10) return null;
  const titles = games.map((game) => typeof game === 'string' ? game.trim() : '');
  if (titles.some((title) => !title || title.length > 100)) return null;
  if (new Set(titles.map((title) => title.toLowerCase())).size !== titles.length) return null;
  return titles;
}

module.exports = normalizePreferredGames;
