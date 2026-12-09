import { buyUpgrade, canBuyUpgrade, createGame, startRun, step, STEP_MS, TRACK_LENGTH } from './game.mjs';
import { paintScene } from './scene.mjs';

const select = id => document.getElementById(id);
const canvas = select('road');
const ctx = canvas.getContext('2d');
const start = select('start');
const throttle = select('throttle');
const retry = select('retry');
const buy = select('buy');
const result = select('result');
const outcome = select('outcome');
const impact = select('impact');
const keys = new Set();

let game = createGame();
let pointerId = null;
let stepTime = null;
let hitAt = -Infinity;
let displayedDistance = 0;
let width = 0;
let height = 0;
let pixelRatio = 1;

function updateHud() {
  const { fuel, capacity, distance, credits } = game;
  select('fuel').textContent = `${fuel} / ${capacity}`;
  select('distance').textContent = `${distance} / ${TRACK_LENGTH}`;
  select('credits').textContent = credits;
  const fuelMeter = select('fuel-meter');
  fuelMeter.max = capacity;
  fuelMeter.value = fuel;
  fuelMeter.classList.toggle('low', fuel <= 25);
  select('distance-meter').value = distance;
}

function updatePanels() {
  start.hidden = game.phase !== 'ready';
  throttle.hidden = game.phase !== 'running';
  throttle.disabled = throttle.hidden;
  result.hidden = game.phase !== 'result';
  if (result.hidden) return;
  outcome.textContent = game.outcome === 'win' ? 'Пост достигнут' : 'Топливо закончилось';
  select('run-details').textContent = `${game.distance} / ${TRACK_LENGTH} м · Награда +${game.reward} кредитов`;
  const available = canBuyUpgrade(game);
  buy.disabled = !available;
  select('purchase-status').textContent = game.upgraded
    ? 'Бак куплен. В следующем заезде будет 140 топлива.'
    : available ? 'Можно купить' : 'Недостаточно кредитов';
}

function syncThrottle() {
  const active = game.phase === 'running' && (keys.size > 0 || pointerId !== null);
  throttle.classList.toggle('engaged', active);
  if (!active) {
    stepTime = null;
    displayedDistance = game.distance;
  } else if (stepTime === null) {
    stepTime = performance.now();
  }
}

function resetInput() {
  keys.clear();
  const captured = pointerId;
  pointerId = null;
  if (captured !== null && throttle.hasPointerCapture(captured)) {
    throttle.releasePointerCapture(captured);
  }
  syncThrottle();
}

function beginRun() {
  game = startRun(game);
  resetInput();
  hitAt = -Infinity;
  updateHud();
  updatePanels();
  throttle.focus({ preventScroll: true });
}

start.addEventListener('click', beginRun);
retry.addEventListener('click', beginRun);
buy.addEventListener('click', () => {
  game = buyUpgrade(game);
  updateHud();
  updatePanels();
  if (game.upgraded) retry.focus({ preventScroll: true });
});

function isThrottleKey(event) {
  return event.code === 'Space' || event.code === 'ArrowUp';
}

window.addEventListener('keydown', event => {
  if (!isThrottleKey(event) || game.phase !== 'running') return;
  event.preventDefault();
  if (event.repeat) return;
  keys.add(event.code);
  syncThrottle();
});

window.addEventListener('keyup', event => {
  if (!keys.delete(event.code)) return;
  event.preventDefault();
  syncThrottle();
});

throttle.addEventListener('pointerdown', event => {
  if (game.phase !== 'running' || pointerId !== null || event.button !== 0) return;
  event.preventDefault();
  throttle.setPointerCapture(event.pointerId);
  pointerId = event.pointerId;
  syncThrottle();
});

function releasePointer(event) {
  if (event.pointerId !== pointerId) return;
  pointerId = null;
  syncThrottle();
}

// A touch that began on Gas can end over a result button after the layout changes.
throttle.addEventListener('touchend', event => event.preventDefault(), { passive: false });
throttle.addEventListener('pointerup', releasePointer);
throttle.addEventListener('pointercancel', releasePointer);
throttle.addEventListener('lostpointercapture', releasePointer);
window.addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetInput();
});

function resizeCanvas() {
  ({ width, height } = canvas.getBoundingClientRect());
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
}

new ResizeObserver(resizeCanvas).observe(canvas);
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
updateHud();
updatePanels();

function frame(now) {
  if (stepTime !== null) {
    // Limit catch-up after a stalled browser frame.
    stepTime = Math.max(stepTime, now - 5 * STEP_MS);
    while (stepTime !== null && now - stepTime >= STEP_MS) {
      stepTime += STEP_MS;
      const previous = game;
      game = step(game, true);
      if (game.cleared.length > previous.cleared.length) hitAt = now;
      updateHud();
      if (game.phase === 'result') {
        resetInput();
        updatePanels();
        outcome.focus({ preventScroll: true });
        result.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  if (stepTime !== null) {
    const fraction = Math.max(0, Math.min(1, (now - stepTime) / STEP_MS));
    displayedDistance = game.distance > 0 ? game.distance - 1 + fraction : 0;
  }
  const impactStrength = Math.max(0, 1 - (now - hitAt) / 450);
  impact.classList.toggle('show', impactStrength > 0);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  paintScene(ctx, width, height, displayedDistance, game.cleared, impactStrength);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
