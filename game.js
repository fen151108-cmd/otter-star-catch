'use strict';

const byId = (id) => document.getElementById(id);
const lake = byId('lake');
const canvas = byId('water');
const ctx = canvas.getContext('2d');
const otter = byId('hero');
const width = 390;
const duration = 30;
const recordKey = 'otter.lake.best';
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
let height, playerSize, catchLine;
let screen = 'home';
let best = 0;
let sound = true;
let audio;
let game;
let pointer = null;
const keys = new Set();

try {
  best = Math.max(0, Number(localStorage.getItem(recordKey)) || 0);
  sound = localStorage.getItem('otter.lake.sound') !== 'off';
} catch {
  /* Private browsers may block storage. */
}
byId('best').textContent = best;

function resize() {
  const scale = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(lake.clientWidth * scale);
  canvas.height = Math.round(lake.clientHeight * scale);
  height = (width * canvas.height) / canvas.width;
  playerSize = Math.min(112, height * 0.184);
  catchLine = height * 0.91 - playerSize * 0.79;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.width / width, 0, 0);
}
new ResizeObserver(resize).observe(lake);
resize();

function soundLabel() {
  byId('audio').setAttribute('aria-pressed', String(sound));
  byId('audio').setAttribute('aria-label', sound ? '關閉音效' : '開啟音效');
}
soundLabel();

function unlock() {
  if (!sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audio ??= new Audio();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function notes(frequencies, length = 0.12) {
  if (!sound || !audio) return;
  frequencies.forEach((frequency, index) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + index * 0.085;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.085, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + length);
  });
}
byId('audio').onclick = () => {
  sound = !sound;
  soundLabel();
  try {
    localStorage.setItem('otter.lake.sound', sound ? 'on' : 'off');
  } catch {}
  unlock();
  notes([659, 880]);
};

function show(next) {
  screen = lake.dataset.screen = next;
  byId('home').hidden = next !== 'home';
  byId('hud').hidden = next !== 'playing';
  byId('rest').hidden = next !== 'paused';
  byId('end').hidden = next !== 'end';
  pointer = null;
  keys.clear();
}
function start() {
  unlock();
  notes([523, 659, 784]);
  game = {
    elapsed: 0,
    last: performance.now(),
    next: 0,
    x: width / 2,
    target: width / 2,
    score: 0,
    caught: 0,
    combo: 0,
    longest: 0,
    drops: [],
    effects: [],
    lastLane: 2,
    count: 0,
    cloudAt: 4,
    bounce: 0,
    shake: 0,
    moved: false,
  };
  show('playing');
  updateHud();
}
function pause() {
  if (screen !== 'playing') return;
  advance(performance.now());
  if (screen === 'playing') show('paused');
}
function resume() {
  unlock();
  game.last = performance.now();
  show('playing');
}
function finish() {
  const record = game.score > best;
  best = Math.max(best, game.score);
  try {
    localStorage.setItem(recordKey, String(best));
  } catch {}
  byId('best').textContent = byId('high').textContent = best;
  byId('verdict').textContent = record ? '新紀錄！' : '本局得分';
  byId('finalScore').textContent = game.score;
  byId('caught').textContent = game.caught;
  byId('chain').textContent = game.longest;
  show('end');
  notes(record ? [523, 659, 784, 1047, 1319] : [784, 659, 523], 0.28);
}
byId('start').onclick = byId('again').onclick = start;
byId('pause').onclick = pause;
byId('resume').onclick = resume;
document.querySelectorAll('.back').forEach((button) => (button.onclick = () => show('home')));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('pagehide', pause);

function steer(event) {
  const box = lake.getBoundingClientRect();
  game.target = clamp(((event.clientX - box.left) * width) / box.width, 47, width - 47);
  game.moved = true;
}
lake.addEventListener('pointerdown', (event) => {
  if (screen !== 'playing' || !event.isPrimary || event.target.closest('button')) return;
  pointer = event.pointerId;
  lake.setPointerCapture(pointer);
  steer(event);
});
lake.addEventListener('pointermove', (event) => {
  if (screen === 'playing' && event.pointerId === pointer) steer(event);
});
lake.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId === pointer) pointer = null;
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.repeat) {
    if (screen === 'playing') pause();
    else if (screen === 'paused') resume();
  }
  if (screen !== 'playing' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  keys.add(event.key);
  game.moved = true;
});
window.addEventListener('keyup', (event) => keys.delete(event.key));
window.addEventListener('blur', () => keys.clear());

function updateHud() {
  const remaining = Math.max(0, duration - game.elapsed);
  if (byId('score').textContent !== String(game.score)) byId('score').textContent = game.score;
  const seconds = Math.ceil(remaining);
  if (byId('seconds').textContent !== String(seconds)) byId('seconds').textContent = seconds;
  byId('timeBar').style.transform = 'scaleX(' + remaining / duration + ')';
  byId('timeBar').style.background = remaining <= 5 ? '#ff9672' : '';
  const streak = game.combo >= 2 ? game.combo + ' 連擊' : '';
  if (byId('streak').textContent !== streak) byId('streak').textContent = streak;
  byId('swipe').hidden = game.moved || game.elapsed > 3;
}

function spawn() {
  const progress = game.elapsed / duration;
  const travel = 2.05 - 0.92 * progress;
  if (game.elapsed + travel > duration) {
    game.next = Infinity;
    return;
  }
  // The first star lands in the middle. Later drops always change lanes.
  let lane = 2;
  if (game.count) {
    const choices = [0, 1, 2, 3, 4].filter(
      (n) => n !== game.lastLane && Math.abs(n - game.lastLane) <= 3,
    );
    lane = choices[Math.floor(Math.random() * choices.length)];
  }
  const cloud = game.count === game.cloudAt;
  if (cloud) game.cloudAt += 3 + Math.floor(Math.random() * 4);
  game.drops.push({ x: 43 + lane * 76, progress: 0, travel, cloud, resolved: false });
  game.count++;
  game.lastLane = lane;
  game.next += 0.91 - 0.45 * progress;
}

function resolve(item, hit) {
  item.resolved = true;
  if (!hit && item.cloud) return;
  const previous = game.combo;
  let label = '';
  if (!hit || item.cloud) {
    game.combo = 0;
    if (hit) {
      game.shake = 0.32;
      notes([247, 165], 0.2);
    }
    if (previous >= 2) label = '連擊中斷';
  } else {
    game.combo++;
    game.longest = Math.max(game.longest, game.combo);
    game.caught++;
    const points = 10 + Math.min(game.combo - 1, 5) * 2;
    game.score += points;
    label = '+' + points;
    game.bounce = 0.26;
    notes([[523, 587, 659, 784, 880, 1047][Math.min(game.combo - 1, 5)], 1319], 0.18);
  }
  if (label || hit) game.effects.push({ x: item.x, good: hit && !item.cloud, age: 0, label });
  item.remove = hit;
}

// Integrate in small steps so a slow frame cannot skip the catch zone.
function step(dt) {
  game.elapsed += dt;
  const direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
  if (direction) game.target = clamp(game.target + direction * dt * 480, 47, width - 47);
  game.x += clamp(game.target - game.x, -dt * 1080, dt * 1080);
  game.bounce = Math.max(0, game.bounce - dt);
  game.shake = Math.max(0, game.shake - dt);
  if (game.elapsed >= game.next) spawn();
  for (const item of game.drops) {
    item.progress += dt / item.travel;
    const distance = (item.progress - 1) * (catchLine - height * 0.15);
    const near = Math.abs(game.x - item.x) < playerSize * (item.cloud ? 0.37 : 0.49);
    if (!item.resolved && distance >= -10 && distance <= playerSize * 0.44 && near)
      resolve(item, true);
    if (!item.resolved && distance > playerSize * 0.44) resolve(item, false);
  }
  game.drops = game.drops.filter((item) => !item.remove && item.progress < 1.65);
  for (const effect of game.effects) effect.age += dt;
  game.effects = game.effects.filter((effect) => effect.age < 0.65);
}
function advance(now) {
  let delta = Math.min(Math.max(0, now - game.last) / 1000, duration - game.elapsed);
  game.last = Math.max(game.last, now);
  while (delta > 0) {
    const slice = Math.min(delta, 1 / 90);
    step(slice);
    delta -= slice;
  }
  updateHud();
  if (game.elapsed >= duration - 0.000001) finish();
}

function oval(x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
function sparkle(x, y, r, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + 0.1 * r, y - 0.1 * r, x + 0.77 * r, y);
  ctx.quadraticCurveTo(x + 0.1 * r, y + 0.1 * r, x, y + r);
  ctx.quadraticCurveTo(x - 0.1 * r, y + 0.1 * r, x - 0.77 * r, y);
  ctx.quadraticCurveTo(x - 0.1 * r, y - 0.1 * r, x, y - r);
  ctx.fillStyle = color;
  ctx.fill();
}
function star(x, y, radius, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(radius / 24, radius / 24);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? 13 : 22;
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#ffbe2c';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#ffac2e';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff1a1';
  ctx.lineWidth = 4;
  ctx.stroke();
  const fill = ctx.createLinearGradient(0, -18, 0, 21);
  fill.addColorStop(0, '#fff697');
  fill.addColorStop(1, '#ffbe27');
  ctx.fillStyle = fill;
  ctx.fill();
  for (const side of [-1, 1]) {
    oval(side * 6, 0, 1.6, 2.5, '#773f28');
    oval(side * 9, 4, 2.9, 1.5, '#ff9761');
  }
  ctx.strokeStyle = '#773f28';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 2, 3, 0.32, Math.PI - 0.32);
  ctx.stroke();
  ctx.restore();
}
function cloud(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#90eaff';
  for (const dx of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.moveTo(dx, 14);
    ctx.lineTo(dx - 4, 22);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-14, 11);
  ctx.bezierCurveTo(-33, 11, -32, -12, -16, -12);
  ctx.bezierCurveTo(-11, -31, 14, -28, 16, -11);
  ctx.bezierCurveTo(32, -11, 31, 11, 15, 11);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, -22, 0, 11);
  fill.addColorStop(0, '#afa2ea');
  fill.addColorStop(1, '#574394');
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#ece2ff';
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = '#271a55';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10, -6);
    ctx.lineTo(side * 5, -3);
    ctx.stroke();
    oval(side * 7, 0, 1.8, 2.2, '#271a55');
  }
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(0, 6, 3, Math.PI + 0.3, 2 * Math.PI - 0.3);
  ctx.stroke();
  ctx.restore();
}

const fireflies = Array.from({ length: 46 }, () => ({
  x: Math.random() * width,
  y: Math.random(),
  phase: Math.random() * 6.28,
  size: 1 + Math.random() * 3.5,
}));
function draw(time) {
  ctx.clearRect(0, 0, width, height);
  for (const f of fireflies) {
    const pulse = 0.55 + 0.45 * Math.sin(f.phase + time * 1.8);
    ctx.globalAlpha = pulse * 0.86;
    sparkle(
      f.x + 6 * Math.cos(time * 0.5 + f.phase),
      f.y * height + pulse * 3,
      f.size,
      f.y < 0.45 ? '#fffced' : '#ffe684',
    );
  }
  ctx.globalAlpha = 1;
  if (screen === 'home') {
    const bob = Math.sin(time * 2);
    star(138, height * 0.379 + 5 * bob, 28, -0.29 + 0.1 * bob);
    star(297, height * 0.46 - 5 * bob, 17, 0.27);
    star(63, height * 0.566 + 4 * bob, 13, -0.2);
    sparkle(102, height * 0.36, 8 + bob * 2, '#fff09b');
    sparkle(164, height * 0.405, 6 - bob, '#fff09b');
    sparkle(320, height * 0.429, 7 + bob, '#fff09b');
    return;
  }
  if (screen === 'end') return;
  const jump = 11 * Math.sin((game.bounce / 0.26) * Math.PI);
  const lean = clamp((game.target - game.x) * 0.003, -0.16, 0.16);
  const y = height * 0.91 - playerSize * 0.5 + Math.sin(time * 3) * 2 - jump;
  ctx.save();
  ctx.translate(game.x + Math.sin(game.shake * 80) * game.shake * 12, y);
  ctx.rotate(lean);
  if (otter.naturalWidth)
    ctx.drawImage(otter, -playerSize / 2, -playerSize / 2, playerSize, playerSize);
  ctx.restore();
  for (const item of game.drops) {
    const dropY = height * 0.15 + (catchLine - height * 0.15) * item.progress;
    ctx.globalAlpha = item.resolved ? 0.35 : Math.min(1, item.progress * 12);
    if (item.cloud) cloud(item.x, dropY);
    else {
      sparkle(item.x + 5, dropY - 32, 5, '#fff8b1');
      sparkle(item.x - 5, dropY - 42, 3, '#ffdf79');
      star(item.x, dropY, 21, Math.sin(time * 3 + item.x) * 0.21);
    }
    ctx.globalAlpha = 1;
  }
  for (const effect of game.effects) {
    const t = effect.age / 0.65;
    ctx.globalAlpha = Math.min(1, 2 - t * 2);
    const color = effect.good ? '#ffeb7c' : '#cbeaff';
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const r = 15 + 52 * t;
      sparkle(effect.x + Math.cos(angle) * r, catchLine + Math.sin(angle) * r, 7 * (1 - t), color);
    }
    ctx.textAlign = 'center';
    ctx.font = '900 24px Round, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#142043';
    ctx.fillStyle = color;
    const x = clamp(effect.x, 56, width - 56);
    ctx.strokeText(effect.label, x, catchLine - 33 - 55 * t);
    ctx.fillText(effect.label, x, catchLine - 33 - 55 * t);
    ctx.globalAlpha = 1;
  }
}
function frame(now) {
  if (screen === 'playing') advance(now);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
