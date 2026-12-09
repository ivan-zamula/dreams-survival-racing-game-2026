import assert from 'node:assert/strict';
import test from 'node:test';
import { buyUpgrade, canBuyUpgrade, createGame, startRun, step } from '../game.mjs';

function drive(game, metres) {
  for (let i = 0; i < metres; i++) game = step(game, true);
  return game;
}

test('ожидание, старт, пауза и повторный старт во время заезда', () => {
  const ready = createGame();
  assert.equal(ready.phase, 'ready');
  assert.equal(step(ready, true), ready);
  const started = startRun(ready);
  assert.equal(started.phase, 'running');
  assert.deepEqual([started.distance, started.fuel, started.capacity, started.credits], [0, 110, 110, 0]);
  const moving = drive(started, 3);
  assert.deepEqual([moving.distance, moving.fuel], [3, 107]);
  assert.equal(step(moving, false), moving);
  assert.equal(startRun(moving), moving);
  assert.equal(step(moving, true).distance, 4);
});

test('каждый завал снимает 10 топлива один раз', () => {
  const firstHit = drive(startRun(createGame()), 25);
  assert.deepEqual([firstHit.distance, firstHit.fuel, firstHit.cleared], [25, 75, [25]]);
  assert.equal(step(firstHit, false), firstHit);
  assert.equal(step(firstHit, true).fuel, 74);
  const secondHit = drive(firstHit, 25);
  assert.deepEqual([secondHit.distance, secondHit.fuel, secondHit.cleared], [50, 40, [25, 50]]);
  const thirdHit = drive(secondHit, 25);
  assert.deepEqual([thirdHit.distance, thirdHit.fuel, thirdHit.cleared], [75, 5, [25, 50, 75]]);
});

test('поражение в 80 м, награда начисляется один раз', () => {
  const game = drive(startRun(createGame()), 80);
  assert.deepEqual([game.phase, game.outcome, game.distance, game.fuel, game.reward, game.credits],
    ['result', 'loss', 80, 0, 80, 80]);
  assert.equal(drive(game, 100), game);
});

test('покупка требует результата, денег и отсутствия улучшения', () => {
  const richReady = { ...createGame(), credits: 75 };
  const richRunning = startRun(richReady);
  const poorResult = { ...richRunning, phase: 'result', credits: 74 };
  for (const game of [richReady, richRunning, poorResult]) {
    assert.equal(canBuyUpgrade(game), false);
    assert.equal(buyUpgrade(game), game);
  }
  const exactResult = { ...poorResult, credits: 75 };
  assert.equal(canBuyUpgrade(exactResult), true);
  assert.equal(buyUpgrade(exactResult).credits, 0);
});

test('покупка списывает кредиты один раз, бак и завалы обновляются на старте', () => {
  const loss = drive(startRun(createGame()), 80);
  const purchased = buyUpgrade(loss);
  assert.deepEqual([purchased.credits, purchased.capacity, purchased.fuel, purchased.upgraded], [5, 110, 0, true]);
  assert.equal(buyUpgrade(purchased), purchased);
  const restarted = startRun(purchased);
  assert.deepEqual([restarted.distance, restarted.fuel, restarted.capacity, restarted.credits,
    restarted.cleared, restarted.reward, restarted.outcome], [0, 140, 140, 5, [], 0, null]);
  assert.equal(drive(restarted, 25).fuel, 105);
});

test('с увеличенным баком можно выиграть и начать следующий заезд', () => {
  const loss = drive(startRun(createGame()), 80);
  const win = drive(startRun(buyUpgrade(loss)), 100);
  assert.deepEqual([win.phase, win.outcome, win.distance, win.fuel, win.reward, win.credits],
    ['result', 'win', 100, 10, 100, 105]);
  assert.equal(step(win, true), win);
  assert.equal(buyUpgrade(win), win);
  assert.equal(startRun(win).fuel, 140);
});

test('на финише победа имеет приоритет при нуле топлива', () => {
  const edge = { ...startRun(createGame()), distance: 99, fuel: 1, cleared: [25, 50, 75] };
  const win = step(edge, true);
  assert.deepEqual([win.outcome, win.distance, win.fuel, win.credits], ['win', 100, 0, 100]);
});

test('если завал исчерпал остаток топлива, оно не становится отрицательным', () => {
  const edge = { ...startRun(createGame()), distance: 24, fuel: 3 };
  const loss = step(edge, true);
  assert.deepEqual([loss.outcome, loss.distance, loss.fuel, loss.cleared], ['loss', 25, 0, [25]]);
});
