export type Result = { won: boolean; cubesDelta: number; isBot: boolean; quarantined?: boolean };
export type Aggregate = { games: number; wins: number; cubesSum: number };
export function wilson(wins: number, games: number, z = 1.96) {
  if (
    !Number.isSafeInteger(games) ||
    !Number.isSafeInteger(wins) ||
    games < 0 ||
    wins < 0 ||
    wins > games ||
    !Number.isFinite(z) ||
    z <= 0
  )
    throw new RangeError("Invalid sample");
  if (!games) return null;
  const p = wins / games,
    d = 1 + (z * z) / games,
    center = (p + (z * z) / (2 * games)) / d;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * games)) / games)) / d;
  return { center, margin, low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}
export function summarize({ games, wins, cubesSum }: Aggregate, minimum = 50) {
  if (
    !Number.isSafeInteger(cubesSum) ||
    Math.abs(cubesSum) > 8 * games ||
    !Number.isSafeInteger(minimum) ||
    minimum < 1
  )
    throw new RangeError("Invalid totals");
  return {
    games,
    wins,
    cubesSum,
    winRate: games ? wins / games : null,
    cubeRate: games ? cubesSum / games : null,
    ci95: wilson(wins, games),
    shrunkCubeRate: cubesSum / (games + 400),
    shrunkWinRate: (wins + 200) / (games + 400),
    isProvisional: games < minimum,
  };
}
export function aggregate(
  matches: Iterable<Result>,
  options: { includeBots?: boolean; minimum?: number } = {},
) {
  let games = 0,
    wins = 0,
    cubesSum = 0;
  for (const m of matches) {
    if (m.quarantined || (!options.includeBots && m.isBot)) continue;
    if (!Number.isInteger(m.cubesDelta) || Math.abs(m.cubesDelta) > 8)
      throw new RangeError("Invalid cube delta");
    games++;
    wins += Number(m.won);
    cubesSum += m.cubesDelta;
  }
  return summarize({ games, wins, cubesSum }, options.minimum);
}
export function rank<T extends ReturnType<typeof summarize>>(entries: T[], showProvisional = false) {
  return entries
    .filter((e) => showProvisional || !e.isProvisional)
    .sort((a, b) => b.shrunkCubeRate - a.shrunkCubeRate || b.shrunkWinRate - a.shrunkWinRate);
}
