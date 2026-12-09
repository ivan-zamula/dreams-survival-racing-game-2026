import { OBSTACLES, TRACK_LENGTH } from './game.mjs';

const METRE = 19;
const TAU = Math.PI * 2;

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function box(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function ellipse(ctx, color, x, y, rx, ry) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function scatter(index) {
  const value = Math.sin(index * 127.1 + 31.7) * 43758.5453;
  return value - Math.floor(value);
}

function ridge(ctx, width, height, shift, base, size, seed, color) {
  const interval = size * .72;
  const first = Math.floor(shift / interval);
  const points = [[-interval, height]];
  for (let i = first; i * interval - shift < width + interval; i++) {
    points.push([i * interval - shift, base - size * scatter(i + seed)]);
  }
  points.push([width + interval, height]);
  polygon(ctx, color, points);
}

function forest(ctx, width, shift, baseline, spacing, size, seed, color) {
  const first = Math.floor(shift / spacing) - 2;
  for (let i = first; i * spacing - shift < width + spacing; i++) {
    const x = (i + scatter(i + seed) * .8) * spacing - shift;
    const h = size * (.48 + scatter(i - seed) * .52);
    const y = baseline + scatter(i + 8) * 12;
    polygon(ctx, color, [
      [x, y - h], [x + h * .14, y - h * .57],
      [x + h * .08, y - h * .58], [x + h * .22, y - h * .21],
      [x + h * .07, y - h * .23], [x + h * .028, y],
      [x - h * .028, y], [x - h * .028, y - h * .23],
      [x - h * .22, y - h * .18], [x - h * .085, y - h * .58],
      [x - h * .14, y - h * .55],
    ]);
  }
}

function landscape(ctx, width, height, road, camera) {
  const sky = ctx.createLinearGradient(0, 0, 0, road);
  sky.addColorStop(0, '#172e3b');
  sky.addColorStop(.52, '#4d6970');
  sky.addColorStop(1, '#e5a678');
  box(ctx, sky, 0, 0, width, height);

  const sunX = width * .73 - camera * .031;
  const sunY = height * .32;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, height * .43);
  glow.addColorStop(0, '#ffca8d99');
  glow.addColorStop(1, '#ffc58c00');
  box(ctx, glow, 0, 0, width, road);
  ellipse(ctx, '#ffd49d', sunX, sunY, height * .085, height * .085);

  for (let i = 0; i < 12; i++) {
    const x = scatter(i + 30) * (width + 300) - camera * .055 - 60;
    const y = (.1 + scatter(i + 45) * .39) * height;
    const length = 30 + scatter(i) * 200;
    polygon(ctx, '#f2bca229', [[x, y], [x + length * .56, y - 4], [x + length, y], [x + 29, y + 4]]);
  }

  ridge(ctx, width, height, camera * .14, road - height * .21, height * .35, 38, '#53656d');
  ridge(ctx, width, height, camera * .23, road - height * .09, height * .31, 72, '#3f565e');
  ridge(ctx, width, height, camera * .36, road - height * .04, height * .23, 10, '#334c50');
  forest(ctx, width, camera * .46, road - 23, 12, height * .17, 81, '#2b4446');
  forest(ctx, width, camera * .62, road - 6, 22, height * .23, 6, '#203839');
  ridge(ctx, width, height, camera * .8, road + 2, 19, 40, '#1d3030');
}

function asphalt(ctx, width, height, road, camera) {
  const surface = ctx.createLinearGradient(0, road - 8, 0, height);
  surface.addColorStop(0, '#3e4744');
  surface.addColorStop(.25, '#2a3434');
  surface.addColorStop(1, '#182123');
  box(ctx, '#63716a', 0, road - 8, width, 3);
  box(ctx, surface, 0, road - 5, width, height - road + 5);
  for (let i = Math.floor(camera / 88) - 1; i * 88 - camera < width; i++) {
    const x = i * 88 - camera;
    polygon(ctx, '#968566', [[x, road + 17], [x + 43, road + 17], [x + 46, road + 20], [x, road + 20]]);
    polygon(ctx, '#192629', [[x + 30, road + 26], [x + 42, road + 33], [x + 39, road + 37], [x + 52, road + 45], [x + 37, road + 39], [x + 40, road + 33]]);
  }
  box(ctx, '#697065', 0, road + 37, width, 2);
}

function marker(ctx, x, y, caption) {
  box(ctx, '#354744', x - 2, y - 65, 4, 66);
  box(ctx, '#c6a575', x - 26, y - 70, 52, 23);
  box(ctx, '#293a38', x - 24, y - 68, 48, 19);
  ctx.fillStyle = '#f3d9a8';
  ctx.font = '700 11px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(caption, x, y - 54);
}

function rubble(ctx, x, y, cleared, seed) {
  for (let i = 0; i < 8; i++) {
    const dx = (i - 3.5) * 9;
    const h = (cleared ? 8 : 32) * (.36 + scatter(i + seed) * .64);
    const color = i % 2 ? '#65706a' : '#8b8b79';
    polygon(ctx, color, [
      [x + dx - 10, y], [x + dx - 6, y - h * .65], [x + dx, y - h],
      [x + dx + 8, y - h * .62], [x + dx + 12, y],
    ]);
  }
  if (cleared) return;
  box(ctx, '#413b34', x - 19, y - 28, 4, 27);
  box(ctx, '#413b34', x + 17, y - 28, 4, 27);
  box(ctx, '#e0aa63', x - 25, y - 32, 52, 10);
  for (let i = -20; i < 20; i += 13) {
    polygon(ctx, '#544133', [[x + i, y - 32], [x + i + 5, y - 32], [x + i + 1, y - 22], [x + i - 4, y - 22]]);
  }
}

function station(ctx, x, y) {
  box(ctx, '#253739', x - 62, y - 87, 130, 87);
  box(ctx, '#a08e70', x - 62, y - 54, 130, 3);
  polygon(ctx, '#19292b', [[x - 76, y - 84], [x - 57, y - 110], [x + 58, y - 110], [x + 80, y - 84]]);
  box(ctx, '#678575', x - 52, y - 79, 111, 21);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#142826';
  ctx.font = '800 11px system-ui';
  ctx.fillText('СПАСАТЕЛЬНЫЙ ПОСТ', x + 3, y - 64, 106);
  box(ctx, '#f1bf79', x - 46, y - 44, 41, 22);
  box(ctx, '#6d563f', x - 28, y - 44, 3, 22);
  box(ctx, '#425c55', x + 24, y - 44, 28, 44);
  box(ctx, '#7be1b9', x + 15, y - 102, 12, 4);
  box(ctx, '#88b2a1', x - 2, y - 46, 4, 51);
}

function car(ctx, x, y, distance, shake) {
  ctx.save();
  ctx.translate(x, y - shake);
  ellipse(ctx, '#111d20a8', 0, 1 + shake, 93, 7);

  const beam = ctx.createLinearGradient(74, 0, 241, 0);
  beam.addColorStop(0, '#ffd58863');
  beam.addColorStop(1, '#ffd58800');
  polygon(ctx, beam, [[74, -33], [244, -57], [244, 4], [74, -23]]);
  polygon(ctx, '#733c2f', [[-87, -12], [-85, -42], [-74, -51], [-57, -56], [-43, -75], [13, -75], [40, -48], [76, -44], [87, -34], [91, -15], [79, -10]]);
  polygon(ctx, '#c6693f', [[-85, -22], [-85, -42], [-57, -49], [-40, -69], [12, -69], [36, -44], [76, -39], [83, -30], [81, -20]]);
  polygon(ctx, '#3e5960', [[-52, -47], [-38, -66], [-15, -66], [-15, -47]]);
  polygon(ctx, '#4f6b6d', [[-10, -66], [10, -66], [30, -47], [-10, -47]]);
  polygon(ctx, '#a2a796', [[-10, -65], [9, -65], [21, -54], [-10, -61]]);
  polygon(ctx, '#e49056', [[-84, -38], [33, -42], [75, -38], [75, -35], [-84, -35]]);
  box(ctx, '#84452d', -13, -43, 2, 23);
  box(ctx, '#533d34', -7, -33, 12, 3);
  box(ctx, '#292f30', -64, -77, 75, 4);
  box(ctx, '#405456', -58, -89, 39, 12);
  box(ctx, '#76887c', -53, -89, 4, 12);
  box(ctx, '#76887c', -28, -89, 4, 12);
  box(ctx, '#2d3e40', -15, -85, 24, 8);
  box(ctx, '#f9d99a', 75, -34, 10, 7);
  box(ctx, '#d86a51', -87, -35, 6, 8);
  box(ctx, '#829083', 79, -21, 14, 6);
  box(ctx, '#829083', -92, -20, 15, 5);
  for (const axle of [-53, 54]) {
    ellipse(ctx, '#352f2d', axle, -17, 21, 21);
    ellipse(ctx, '#141d20', axle, -16, 17, 17);
    ellipse(ctx, '#6f7a72', axle, -16, 9.5, 9.5);
    ctx.save();
    ctx.translate(axle, -16);
    ctx.rotate(distance * METRE / 17);
    box(ctx, '#aeb4a3', -1.5, -8, 3, 16);
    box(ctx, '#aeb4a3', -8, -1.5, 16, 3);
    ellipse(ctx, '#394846', 0, 0, 3, 3);
    ctx.restore();
  }
  ctx.restore();
}

export function paintScene(ctx, width, height, distance, cleared, impact) {
  const scale = Math.min(1.38, Math.max(.69, width / 775));
  const viewWidth = width / scale;
  const viewHeight = height / scale;
  const road = viewHeight * .79;
  const carX = viewWidth * .32;
  const camera = distance * METRE - carX;
  ctx.save();
  ctx.scale(scale, scale);
  landscape(ctx, viewWidth, viewHeight, road, camera);
  asphalt(ctx, viewWidth, viewHeight, road, camera);

  marker(ctx, -113 - camera, road - 9, '0 М');
  for (const obstacle of OBSTACLES) {
    const x = obstacle * METRE - camera;
    if (x < -65 || x > viewWidth + 65) continue;
    marker(ctx, x - 35, road - 11, `${obstacle} М`);
    rubble(ctx, x + 53, road - 4, cleared.includes(obstacle), obstacle);
  }
  station(ctx, TRACK_LENGTH * METRE + 62 - camera, road - 8);
  car(ctx, carX, road + 8, distance, impact * Math.sin(impact * 38) * 4);

  if (impact > 0) {
    for (let i = 0; i < 12; i++) {
      const elapsed = 1 - impact;
      const x = carX + 68 + (scatter(i) - .5) * elapsed * 130;
      const y = road - 20 - scatter(i + 20) * Math.sin(elapsed * Math.PI) * 52;
      ellipse(ctx, `rgba(255,195,114,${impact})`, x, y, 2.5, 1.5);
    }
  }
  ctx.restore();
}
