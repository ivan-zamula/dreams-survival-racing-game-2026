export const TRACK_LENGTH = 100;
export const STEP_MS = 100;
export const OBSTACLES = Object.freeze([25, 50, 75]);
export const OBSTACLE_COST = 10;
export const BASE_CAPACITY = 110;
export const UPGRADED_CAPACITY = 140;
export const UPGRADE_COST = 75;

export function createGame() {
  return {
    phase: 'ready',
    capacity: BASE_CAPACITY,
    distance: 0,
    fuel: BASE_CAPACITY,
    credits: 0,
    upgraded: false,
    cleared: [],
    outcome: null,
    reward: 0,
  };
}

export function startRun(game) {
  if (game.phase === 'running') return game;
  const capacity = game.upgraded ? UPGRADED_CAPACITY : BASE_CAPACITY;
  return {
    ...game,
    phase: 'running',
    capacity,
    distance: 0,
    fuel: capacity,
    cleared: [],
    outcome: null,
    reward: 0,
  };
}

export function step(game, throttle) {
  if (game.phase !== 'running' || !throttle) return game;

  const distance = game.distance + 1;
  const hit = OBSTACLES.includes(distance) && !game.cleared.includes(distance);
  const fuel = Math.max(0, game.fuel - 1 - (hit ? OBSTACLE_COST : 0));
  const cleared = hit ? [...game.cleared, distance] : game.cleared;
  const next = { ...game, distance, fuel, cleared };

  const outcome = distance === TRACK_LENGTH ? 'win' : fuel === 0 ? 'loss' : null;
  if (!outcome) return next;
  return {
    ...next,
    phase: 'result',
    outcome,
    reward: distance,
    credits: game.credits + distance,
  };
}

export function canBuyUpgrade(game) {
  return game.phase === 'result' && !game.upgraded && game.credits >= UPGRADE_COST;
}

export function buyUpgrade(game) {
  if (!canBuyUpgrade(game)) return game;
  return { ...game, upgraded: true, credits: game.credits - UPGRADE_COST };
}
