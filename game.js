'use strict';

const byId = (id) => document.getElementById(id);
const lake = byId('lake');
const canvas = byId('water');
const ctx = canvas.getContext('2d');
const otter = byId('hero');
const width = 390;
const duration = 30;
const moonStars = document.querySelectorAll('#moon .starIcon');
const phases = [
  { start: 0, interval: 0.94, travel: 2.05, clouds: [5, 9], blue: [3] },
  { start: 10, interval: 0.67, travel: 1.65, clouds: [2, 7, 12], pairs: [0, 5, 10, 14] },
  { start: 20, interval: 0.42, travel: 1.32, clouds: [2, 7, 13, 17], pairs: [4, 10, 15, 19] },
];
const records = ['otter.lake.best', 'otter.lake.rebound.best', 'otter.lake.rapids.best'];
const goals = [500, 450, 360];
const stageNames = ['第一關', '第二關', '第三關'];
const entrances = ['home', 'intro', 'rapids'];
// Legacy clears at 260 do not prove a 450-point round with three rebounds.
const secondClearKey = 'otter.lake.rebound.cleared.' + goals[1];
let clearedLake = false;
const best = [0, 0, 0];
const friend = byId('friend');
const relayPoints = 30;
// A bounce needs a clear landing window before the next catch.
const lakeWaves = [
  [2.05, 'ring'],
  [3.95, 'blue'],
  [4.8, 'gold'],
  [5.65, 'ring'],
  [7.5, 'blue'],
  [8.25, 'cloud'],
  [9, 'gold'],
  [9.8, 'blue'],
  [10.65, 'ring'],
  [12.45, 'gold'],
  [13.15, 'ring'],
  [14.95, 'blue'],
  [15.6, 'cloud'],
  [16.3, 'ring'],
  [18.1, 'blue'],
  [18.85, 'gold'],
  [19.6, 'ring'],
  [21.4, 'blue'],
  [22.05, 'ring'],
  [23.85, 'gold'],
  [24.5, 'ring'],
  [26.25, 'cloud'],
  [26.9, 'gold'],
  [27.6, 'ring'],
  [29.55, 'gold'],
];
let level = 1;
let demo;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
let height, playerSize, catchLine;
let screen = 'home';

let sound = true;
let musicOn = true;
const soundtrack = new Audio();
soundtrack.preload = 'auto';
let audio;
let game;
let pointer = null;
let swipeY = 0;
const airTime = 0.66;
const jumpInterval = 0.9;
const logLimit = 5;
function leap() {
  if (screen !== 'playing' || level !== 3 || game.elapsed - game.jumpAt < jumpInterval) return;
  game.jumpAt = game.elapsed;
  notes([494, 740, 988], 0.13);
}
function lift() {
  const t = (game.elapsed - game.jumpAt) / airTime;
  return t >= 0 && t < 1 ? 4 * t * (1 - t) * Math.min(115, height * 0.155) : 0;
}
const keys = new Set();

try {
  records.forEach((key, i) => (best[i] = Math.max(0, Number(localStorage.getItem(key)) || 0)));
  clearedLake = localStorage.getItem(secondClearKey) === 'yes';
  sound = localStorage.getItem('otter.lake.sound') !== 'off';
  const savedMusic = localStorage.getItem('otter.lake.music');
  musicOn = savedMusic === null ? sound : savedMusic === 'on';
} catch {
  /* Private browsers may block storage. */
}
byId('best').textContent = best[0];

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

// Each arrangement lasts one round. Only start playback from a user gesture.
function musicLabel() {
  byId('music').setAttribute('aria-pressed', String(musicOn));
  byId('music').setAttribute('aria-label', musicOn ? '關閉背景音樂' : '開啟背景音樂');
}
function syncMusic() {
  if (screen !== 'playing' || !musicOn) {
    soundtrack.pause();
    return;
  }
  if (soundtrack.readyState && Math.abs(soundtrack.currentTime - game.elapsed) > 0.15)
    soundtrack.currentTime = game.elapsed;
  soundtrack.play().catch((error) => {
    if (error.name === 'AbortError' || screen !== 'playing' || !musicOn) return;
    musicOn = false;
    musicLabel();
  });
}
musicLabel();
byId('music').onclick = () => {
  musicOn = !musicOn;
  musicLabel();
  try {
    localStorage.setItem('otter.lake.music', musicOn ? 'on' : 'off');
  } catch {}
  syncMusic();
};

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

function unlockedLevel() {
  if (best[0] < goals[0]) return 1;
  // Older scores did not record whether three lanterns were lit in that round.
  return clearedLake ? 3 : 2;
}

function show(next) {
  const requested = entrances.indexOf(next) + 1;
  if (requested) {
    level = Math.min(requested, unlockedLevel());
    next = entrances[level - 1];
    lake.dataset.level = String(level);
    const track = 'assets/otter-' + level + '.mp3';
    if (soundtrack.getAttribute('src') !== track) soundtrack.src = track;
    byId('recordTitle').textContent = stageNames[level - 1] + '最高分';
    byId('best').textContent = best[level - 1];
    byId('second').disabled = unlockedLevel() < 2;
    byId('third').disabled = unlockedLevel() < 3;
  }
  screen = lake.dataset.screen = next;
  syncMusic();
  if (next === 'intro') resetDemo();
  byId('rapids').hidden = next !== 'rapids';
  byId('intro').hidden = next !== 'intro';
  if (next !== 'playing') lake.classList.remove('boost');
  byId('home').hidden = next !== 'home';
  byId('hud').hidden = next !== 'playing';
  byId('rest').hidden = next !== 'paused';
  byId('end').hidden = next !== 'end';
  pointer = null;
  keys.clear();
}
function start() {
  if (soundtrack.readyState) soundtrack.currentTime = 0;
  unlock();
  notes([523, 659, 784]);
  game = {
    elapsed: 0,
    last: performance.now(),
    next: 0,
    rebounds: 0,
    relays: 0,
    collisions: 0,
    logHits: 0,
    jumpAt: -Infinity,
    hazards: [],
    revealAt: null,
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
    phase: 0,
    charge: 0,
    doubleUntil: 0,
    extra: 0,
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
  const index = level - 1;
  const shortfall = Math.max(0, goals[index] - game.score);
  const missing = level === 2 ? Math.max(0, 3 - game.rebounds) : 0;
  const crashed = game.logHits >= logLimit;
  const won = !shortfall && !missing && !crashed;
  const advance = won && level < 3;
  best[index] = Math.max(best[index], game.score);
  if (won && level === 2) clearedLake = true;
  try {
    localStorage.setItem(records[index], String(best[index]));
    if (clearedLake) localStorage.setItem(secondClearKey, 'yes');
  } catch {}
  byId('best').textContent = byId('high').textContent = best[index];
  byId('verdict').textContent = won
    ? level === 3
      ? '三關全破！'
      : stageNames[index] + '過關！'
    : stageNames[index] + '未過關';
  const gaps = [];
  if (shortfall) gaps.push('差 ' + shortfall + ' 分');
  if (missing) gaps.push('少 ' + missing + ' 顆彈跳星');
  const messages = [
    '月光跳跳湖已解鎖',
    '三盞燈亮了，前往激流大峽谷！',
    '兩隻小水獺一起穿過了峽谷！',
  ];
  byId('story').textContent = crashed
    ? '撞到 5 次漂流木，試試上滑跳過！'
    : won
      ? messages[index]
      : gaps.join('，');
  byId('story').classList.toggle('shortfall', !won);
  byId('finalScore').textContent = game.score;
  byId('caught').textContent = game.caught;
  byId('chain').textContent = game.longest;
  byId('extra').textContent = ['+' + game.extra, game.rebounds + ' 顆', game.logHits + ' 次'][
    index
  ];
  byId('relayResult').hidden = game.relays === 0;
  byId('relayResult').textContent =
    '愛心接力 ' + game.relays + ' 次　+' + game.relays * relayPoints + ' 分';
  friend.hidden = !won || level === 1;
  byId('portrait').hidden = won && level === 2;
  byId('end').classList.toggle('canAdvance', advance);
  byId('end').classList.toggle('champion', won && level === 3);
  byId('nextLevel').hidden = !advance;
  byId('nextLevel').textContent = level === 1 ? '前往第二關' : '前往第三關';
  show('end');
  notes(won ? [523, 659, 784, 1047, 1319] : [784, 659, 523], 0.28);
}
byId('start').onclick =
  byId('again').onclick =
  byId('beginLake').onclick =
  byId('beginRiver').onclick =
    start;
byId('second').onclick = () => show('intro');
byId('third').onclick = () => show('rapids');
byId('nextLevel').onclick = () => {
  if (screen === 'end' && !byId('nextLevel').hidden) show(entrances[level]);
};
const requestedLevel = Number(new URLSearchParams(location.search).get('level'));
show(entrances[requestedLevel - 1] || 'home');
byId('pause').onclick = pause;
byId('resume').onclick = resume;
document.querySelectorAll('.back').forEach((button) => (button.onclick = () => show('home')));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('pagehide', pause);

function steer(event) {
  const box = lake.getBoundingClientRect();
  const x = clamp(((event.clientX - box.left) * width) / box.width, 47, width - 47);
  if (screen === 'intro') {
    if (!demo.manual || (event.type === 'pointerdown' && !['fall', 'arc'].includes(demo.phase)))
      resetDemo(true);
    demo.target = clamp(x, 70, 320);
    return;
  }
  game.target = x;
  game.moved = true;
}
lake.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.target.closest('button')) return;
  if (screen === 'intro' && event.target.closest('#practice')) unlock();
  else if (screen !== 'playing') return;
  pointer = event.pointerId;
  swipeY = event.clientY;
  lake.setPointerCapture(pointer);
  steer(event);
});
lake.addEventListener('pointermove', (event) => {
  if (event.pointerId !== pointer) return;
  if (level === 3 && screen === 'playing') {
    swipeY = Math.max(swipeY, event.clientY);
    if (swipeY - event.clientY >= 28) {
      leap();
      swipeY = event.clientY;
    }
  }
  steer(event);
});
lake.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId === pointer) pointer = null;
});
byId('jump').onclick = leap;
window.addEventListener('keydown', (event) => {
  if (screen === 'playing' && level === 3 && ['ArrowUp', ' '].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) leap();
    return;
  }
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
  const goal = goals[level - 1];
  const goalLabel = '/ ' + goal;
  if (byId('goal').textContent !== goalLabel) byId('goal').textContent = goalLabel;
  byId('goal').classList.toggle('met', game.score >= goal);
  const seconds = Math.ceil(remaining);
  if (byId('seconds').textContent !== String(seconds)) byId('seconds').textContent = seconds;
  byId('timeBar').style.transform = 'scaleX(' + remaining / duration + ')';
  byId('timeBar').style.background = remaining <= 5 ? '#ff9672' : '';
  const streak = game.combo >= 2 ? game.combo + ' 連擊' : '';
  if (byId('streak').textContent !== streak) byId('streak').textContent = streak;
  const boost = Math.max(0, game.doubleUntil - game.elapsed);
  lake.classList.toggle('boost', boost > 0);
  const bonus = boost ? '雙倍 ×2　' + Math.ceil(boost) + ' 秒' : '';
  if (byId('bonus').textContent !== bonus) byId('bonus').textContent = bonus;
  moonStars.forEach((star, index) => star.classList.toggle('lit', index < game.charge));
  const tip = byId('swipe');
  let hint = '';
  const relay = game.drops.find((drop) => drop.heart && !drop.resolved);
  tip.classList.toggle('relay', Boolean(relay));
  if (level === 2) {
    if (relay?.heart.taken) hint = '接住彈跳星，再加 30 分！';
    else if (relay && !(relay.arc > 0.66)) hint = '先接粉紅愛心，再滑向藍圈';
    else if (game.elapsed < 3.5) hint = '等它落水，滑到藍圈接！';
    else if (game.revealAt !== null && game.elapsed - game.revealAt < 2.5)
      hint = '三盞燈亮了！愛心接力開始';
    else if (boost) hint = '月光下接彈跳星，得 4 倍分';
    else if (game.rebounds < 3) hint = '彈跳星　' + game.rebounds + ' / 3';
    else hint = '愛心接力　' + game.relays + ' 次';
  } else if (level === 3) {
    const tally = game.logHits + ' / ' + logLimit;
    if (byId('logHits').textContent !== tally) byId('logHits').textContent = tally;
    byId('wood').classList.toggle('danger', game.logHits >= logLimit - 1);
    const recovering = game.elapsed - game.jumpAt < jumpInterval;
    if (byId('jump').disabled !== recovering) byId('jump').disabled = recovering;
    if (game.logHits >= logLimit - 1) hint = '再撞一次就失敗！';
    else if (game.elapsed < 4) hint = '上滑跳過漂流木';
    else if (game.elapsed < 8) hint = '左右滑開漩渦';
    else if (game.elapsed >= 20) hint = '急流加速！';
    else hint = '撞木頭 5 次失敗';
  } else if (!game.moved && game.elapsed < 3) hint = '‹　左右滑動　›';
  else if (game.elapsed >= 3 && game.elapsed < 7) hint = '集滿 3 顆藍星，雙倍得分 5 秒';
  else if (game.elapsed >= 10 && game.elapsed < 14) hint = '二選一：金星衝分，藍星集月光';
  else if (game.elapsed >= 20 && game.elapsed < 23) hint = '流星雨！小心飄動的雨雲';
  if (tip.textContent !== hint) tip.textContent = hint;
  tip.hidden = !hint;
}

function chooseLane(allowed) {
  const lanes = [0, 1, 2, 3, 4].filter(allowed);
  return lanes[Math.floor(Math.random() * lanes.length)];
}

function spawnLakeWave() {
  const [arrival, kind] = lakeWaves[game.count];
  const lane = game.count === 0 ? 1 : chooseLane((n) => n !== game.lastLane);
  const end = 43 + lane * 76;
  const variant = { kind, end, x: end, drift: 0 };
  const drop = { variants: [variant], progress: 0, travel: arrival - game.next, resolved: false };
  if (kind === 'ring') {
    const target = game.count === 0 ? 3 : chooseLane((n) => Math.abs(lane - n) >= 2);
    drop.destination = 43 + target * 76;
    game.lastLane = target;
  } else game.lastLane = lane;
  game.drops.push(drop);
  game.count++;
  const upcoming = lakeWaves[game.count];
  game.next = upcoming ? upcoming[0] - (upcoming[0] < 15 ? 1.85 : 1.6) : Infinity;
}

// One drop is one scoring decision, even when two stars share it.
function spawn() {
  if (level === 2) return spawnLakeWave();
  if (level === 3) return spawnRapids();
  const phase = phases[game.phase];
  const index = game.count;
  if (game.next + phase.travel > duration) {
    game.next = Infinity;
    return;
  }
  const storm = game.phase === 2;
  const pair = phase.pairs?.includes(index);
  const guarded = storm && index === 4;
  const lane =
    game.next === 0
      ? 2
      : chooseLane(
          (n) => n !== game.lastLane && (!guarded || n !== 2) && Math.abs(n - game.lastLane) <= 3,
        );
  const cloud = phase.clouds.includes(index);
  const variants = [];
  function add(kind, lane, drift) {
    const end = 43 + lane * 76;
    variants.push({ kind, end, drift, x: end - drift });
  }
  const drift = storm ? (lane < 2 ? -1 : 1) * (pair ? 40 : 82) : 0;
  add(cloud ? 'cloud' : phase.blue?.includes(index) ? 'blue' : 'gold', lane, drift);
  if (pair) {
    const blueLane = chooseLane((n) => Math.abs(n - lane) >= (guarded ? 3 : 2));
    const blueDrift = storm ? (blueLane < 2 ? -40 : 40) : 0;
    add('blue', blueLane, blueDrift);
    // A moving rain cloud guards the blue star at seven seconds remaining.
    if (guarded) {
      const side = Math.sign(lane - blueLane);
      add('cloud', blueLane + side, blueDrift);
    }
  }
  game.drops.push({ variants, progress: 0, travel: phase.travel, resolved: false });
  game.lastLane = lane;
  game.count++;
  game.next = phase.start + phase.interval * game.count;
  const nextPhase = phases[game.phase + 1];
  if (nextPhase && game.next >= nextPhase.start) {
    game.next = nextPhase.start;
    game.phase++;
    game.count = 0;
  }
}

function resolve(drop, item) {
  drop.resolved = true;
  drop.remove = Boolean(item);
  const hitCloud = item?.kind === 'cloud';
  if (!item && drop.variants[0].kind === 'cloud') return;
  let label = '';
  if (!item || hitCloud) {
    if (game.combo >= 2) label = '連擊中斷';
    game.combo = 0;
    if (hitCloud) {
      game.shake = 0.32;
      notes([247, 165], 0.2);
    }
  } else {
    const blue = item.kind === 'blue';
    game.combo++;
    game.longest = Math.max(game.longest, game.combo);
    game.caught++;
    const base = blue ? 5 : 10 + Math.min(game.combo - 1, 5) * 2;
    const rebounded = drop.arc !== undefined;
    const multiplier = (game.elapsed < game.doubleUntil ? 2 : 1) * (rebounded ? 2 : 1);
    const relay = rebounded && drop.heart?.taken;
    const extra = base * (multiplier - 1) + (relay ? relayPoints : 0);
    game.score += base + extra;
    game.extra += extra;
    label = '+' + (base + extra);
    game.bounce = 0.26;
    if (rebounded) {
      game.rebounds++;
      label = '×' + multiplier + '  +' + base * multiplier;
      if (relay) game.relays++;
      if (game.rebounds === 3) game.revealAt = game.elapsed;
    }
    if (blue) game.charge++;
    if (game.charge === 3) {
      game.charge = 0;
      game.doubleUntil = game.elapsed + 5;
      label = '月光 ×2';
      notes([659, 880, 1047, 1319, 1568], 0.32);
    } else if (relay) {
      notes([880, 1109, 1319, 1760], 0.22);
    } else if (rebounded) {
      notes(game.rebounds === 3 ? [523, 659, 784, 1047, 1319, 1568] : [784, 1047, 1568], 0.25);
    } else if (blue) {
      notes([880, 1175, 1568], 0.23);
    } else {
      notes([[523, 587, 659, 784, 880, 1047][Math.min(game.combo - 1, 5)], 1319], 0.18);
    }
  }
  if (label || item)
    game.effects.push({
      x: item?.x ?? game.x,
      rise: lift(),
      good: item && !hitCloud,
      blue: item?.kind === 'blue',
      relay: Boolean(drop.heart?.taken && item),
      age: 0,
      label,
    });
}

function arcHeight() {
  return Math.min(height * 0.18, 135);
}

function arcY(t, surface) {
  return surface - 4 * arcHeight() * t * (1 - t);
}

function advanceArc(drop, dt) {
  drop.arc = Math.min(1, drop.arc + dt / (drop.heart ? 1.25 : 1.05));
  const item = drop.variants[0];
  item.x = item.end + (drop.destination - item.end) * drop.arc;
  const heart = drop.heart;
  if (
    heart &&
    !heart.taken &&
    drop.arc >= 0.32 &&
    drop.arc <= 0.66 &&
    Math.abs(game.x - heart.x) < playerSize * 0.45
  ) {
    heart.taken = true;
    heart.caughtAt = game.elapsed;
    notes([988, 1319], 0.15);
  }
  const y = arcY(drop.arc, catchLine + playerSize * 0.44);
  if (
    drop.arc > 0.5 &&
    y >= catchLine - 10 &&
    Math.abs(game.x - drop.destination) < playerSize * 0.49
  ) {
    resolve(drop, item);
  } else if (drop.arc >= 1) {
    resolve(drop, null);
    drop.remove = true;
  }
}

function dropStart() {
  return Math.max(height * 0.22, 117);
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
  if (level === 3) {
    advanceHazards(dt);
    if (game.logHits >= logLimit) return;
  }
  for (const drop of game.drops) {
    // The friend offers one optional detour per ring. A skipped heart never breaks a streak.
    if (drop.destination !== undefined && !drop.heart && game.rebounds >= 3 && !drop.resolved) {
      drop.heart = { x: (drop.variants[0].end + drop.destination) / 2, taken: false };
    }
    if (drop.arc !== undefined) {
      advanceArc(drop, dt);
      continue;
    }
    drop.progress += dt / drop.travel;
    const distance = (drop.progress - 1) * (catchLine - dropStart()) + lift();
    for (const item of drop.variants) {
      item.x = item.end - item.drift * Math.max(0, 1 - drop.progress);
      if (item.kind === 'cloud' && item.drift)
        item.x += 19 * Math.sin(2 * Math.PI * Math.min(1, drop.progress));
    }
    if (drop.resolved || distance < -10) continue;
    if (distance > playerSize * 0.44) {
      if (drop.destination !== undefined) {
        drop.arc = 0;
        notes([440, 880], 0.16);
      } else resolve(drop, null);
      continue;
    }
    // Prefer the nearest object when the edges of two catch zones overlap.
    let nearest = null;
    let closest = Infinity;
    for (const item of drop.variants) {
      const dx = Math.abs(game.x - item.x);
      if (dx < closest && dx < playerSize * (item.kind === 'cloud' ? 0.34 : 0.49)) {
        nearest = item;
        closest = dx;
      }
    }
    if (nearest) resolve(drop, nearest);
  }
  game.drops = game.drops.filter((drop) => !drop.remove && drop.progress < 1.65);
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
    if (game.logHits >= logLimit) break;
  }
  updateHud();
  if (game.logHits >= logLimit || game.elapsed >= duration - 0.000001) finish();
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
function star(x, y, radius, tilt, blue = false) {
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
  ctx.shadowColor = blue ? '#42edff' : '#ffbe2c';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = blue ? '#1b88ef' : '#ffac2e';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = blue ? '#ecffff' : '#fff1a1';
  ctx.lineWidth = 4;
  ctx.stroke();
  const fill = ctx.createLinearGradient(0, -18, 0, 21);
  fill.addColorStop(0, blue ? '#b7ffff' : '#fff697');
  fill.addColorStop(1, blue ? '#36b7ff' : '#ffbe27');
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
    star(297, height * 0.46 - 5 * bob, 20, 0.27, true);
    star(63, height * 0.566 + 4 * bob, 13, -0.2);
    sparkle(102, height * 0.36, 8 + bob * 2, '#fff09b');
    sparkle(164, height * 0.405, 6 - bob, '#fff09b');
    sparkle(320, height * 0.429, 7 + bob, '#fff09b');
    return;
  }
  if (screen === 'intro') {
    drawDemo(time);
    return;
  }
  if (screen === 'rapids') return drawRiverIntro(time);
  if (screen === 'end') return;
  if (level === 2) drawShore(time);
  if (level === 3) drawHazards();
  for (const drop of game.drops) {
    if (drop.destination === undefined || drop.resolved) continue;
    drawTrail(
      drop.variants[0].end,
      drop.destination,
      catchLine + playerSize * 0.44,
      drop.arc ?? 0,
      time,
    );
  }
  const altitude = lift();
  const jump = altitude + 11 * Math.sin((game.bounce / 0.26) * Math.PI);
  if (altitude > 0) {
    const surface = height * 0.91 - playerSize * 0.06;
    const t = (game.elapsed - game.jumpAt) / airTime;
    ctx.save();
    oval(game.x, surface, playerSize * 0.35, 6, '#02213c88');
    ctx.strokeStyle = '#98fffaac';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(game.x, surface, playerSize * (0.29 + t * 0.18), 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const dx = (i % 2 ? 1 : -1) * (13 + t * (26 + i * 4));
      oval(game.x + dx, surface - altitude * (0.18 + (i % 4) * 0.1), 2, 3, '#b1fffa');
    }
    ctx.restore();
  }
  const lean = clamp((game.target - game.x) * 0.003, -0.16, 0.16);
  const y = height * 0.91 - playerSize * 0.5 + Math.sin(time * 3) * 2 - jump;
  ctx.save();
  ctx.translate(game.x + Math.sin(game.shake * 80) * game.shake * 12, y);
  ctx.rotate(lean);
  if (otter.naturalWidth)
    ctx.drawImage(otter, -playerSize / 2, -playerSize / 2, playerSize, playerSize);
  ctx.restore();
  for (const drop of game.drops) {
    const surface = catchLine + playerSize * 0.44;
    const dropY =
      drop.arc === undefined
        ? dropStart() + (catchLine - dropStart()) * drop.progress
        : arcY(drop.arc, surface);
    ctx.globalAlpha = drop.resolved ? 0.3 : Math.min(1, drop.progress * 12);
    for (const item of drop.variants) {
      if (item.kind === 'cloud') {
        cloud(item.x, dropY);
        continue;
      }
      if (item.kind === 'ring') {
        if (drop.heart) drawRelay(drop, surface);
        ringStar(item.x, dropY, time);
        continue;
      }
      const blue = item.kind === 'blue';
      const trail = blue ? '#99f6ff' : '#fff5a0';
      const dx = (item.drift * 80) / (catchLine - dropStart());
      if (item.drift) {
        const gradient = ctx.createLinearGradient(item.x, dropY, item.x - dx, dropY - 80);
        gradient.addColorStop(0, trail);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(item.x - 12, dropY);
        ctx.lineTo(item.x - dx, dropY - 80);
        ctx.lineTo(item.x + 12, dropY);
        ctx.fill();
      }
      sparkle(item.x + 5 - dx * 0.4, dropY - 32, 5, trail);
      sparkle(item.x - 5 - dx * 0.53, dropY - 42, 3, trail);
      star(item.x, dropY, blue ? 23 : 21, Math.sin(time * 3 + item.x) * 0.21, blue);
    }
    ctx.globalAlpha = 1;
  }
  for (const effect of game.effects) {
    const t = effect.age / 0.65;
    ctx.save();
    ctx.translate(0, -(effect.rise || 0));
    ctx.globalAlpha = Math.min(1, 2 - t * 2);
    const color = effect.penalty
      ? '#ff9e84'
      : effect.blue
        ? '#9afaff'
        : effect.good
          ? '#ffeb7c'
          : '#cbeaff';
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
    if (effect.relay) {
      ctx.font = '900 19px Round,sans-serif';
      ctx.fillStyle = '#ffcae4';
      ctx.strokeText('接力 +30', x, catchLine - 61 - 55 * t);
      ctx.fillText('接力 +30', x, catchLine - 61 - 55 * t);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
function frame(now) {
  if (screen === 'playing') advance(now);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function ringStar(x, y, time) {
  ctx.save();
  ctx.strokeStyle = '#baffff';
  ctx.shadowColor = '#38f5ff';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 29 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
  ctx.stroke();
  sparkle(x + 22, y - 20, 8, '#fff');
  sparkle(x - 24, y + 17, 6, '#caffff');
  ctx.restore();
  star(x, y, 21, Math.sin(time * 4) * 0.22);
}

function drawTrail(from, to, surface, t, time) {
  ctx.save();
  const stepCount = Math.ceil(Math.abs(to - from) / 11) + 6;
  const pulse = (time * 1.5) % 1;
  ctx.shadowColor = '#5efbff';
  ctx.shadowBlur = 6;
  for (let i = 1; i < stepCount; i++) {
    const p = i / stepCount;
    if (p < t) continue;
    const radius = 2 + 1.6 * Math.max(0, 1 - Math.abs(p - pulse) * 9);
    oval(from + (to - from) * p, arcY(p, surface), radius, radius, '#d6ffff');
  }
  ctx.lineWidth = 2.5;
  if (t === 0) {
    ctx.shadowColor = '#ffa735';
    ctx.strokeStyle = '#ffdf83';
    ctx.beginPath();
    ctx.ellipse(from, surface, 21, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (const side of [-1, 1]) {
      sparkle(from + side * 18, surface - 7, 4, '#ffed9f');
    }
  }
  ctx.shadowColor = '#48fff2';
  ctx.strokeStyle = '#91fff9';
  oval(to, surface, 33, 10, '#29fff441');
  ctx.beginPath();
  ctx.ellipse(to, surface, 33 + 3 * Math.sin(time * 5), 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  const arrowY = surface - 22 + Math.sin(time * 6) * 3;
  ctx.beginPath();
  ctx.moveTo(to - 7, arrowY - 6);
  ctx.lineTo(to, arrowY);
  ctx.lineTo(to + 7, arrowY - 6);
  ctx.stroke();
  if (t > 0 && t < 0.5) {
    ctx.globalAlpha *= 1 - 2 * t;
    ctx.beginPath();
    ctx.ellipse(from, surface, 19 + 58 * t, 6 + 13 * t, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const spread = side * (6 + i * 7 + t * 44);
        oval(from + spread, surface - (40 - i * 9) * Math.sin(t * 6), 2.4, 5, '#bfffff');
      }
    }
  }
  ctx.restore();
}

function drawHeart(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.shadowColor = '#ff378c';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, 17);
  ctx.bezierCurveTo(-36, -6, -12, -26, 0, -12);
  ctx.bezierCurveTo(12, -26, 36, -6, 0, 17);
  const gradient = ctx.createLinearGradient(0, -14, 0, 16);
  gradient.addColorStop(0, '#ff98c8');
  gradient.addColorStop(1, '#f41e66');
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#fff4f8';
  ctx.stroke();
  oval(-9, -9, 3.5, 2.5, '#fff');
  ctx.restore();
}

function drawRelay(drop, surface) {
  const heart = drop.heart;
  const t = drop.arc ?? 0;
  if (heart.taken) {
    const age = game.elapsed - heart.caughtAt;
    if (age < 0.4) {
      ctx.save();
      ctx.globalAlpha = 1 - age / 0.4;
      drawHeart(heart.x, surface - (56 * age) / 0.4, 1 + age);
      ctx.restore();
    }
    return;
  }
  if (t > 0.66 || drop.progress < 0.55) return;
  const launch = clamp((drop.progress - 0.55) / 0.45, 0, 1);
  const flight = clamp((launch + t / 0.32) / 2, 0, 1);
  const start = height * 0.445 - 30;
  const y = start + (surface - start) * flight - 50 * Math.sin(Math.PI * flight);
  const x = 246 + (heart.x - 246) * flight;
  ctx.save();
  ctx.strokeStyle = '#ffc3e4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(heart.x, surface, 22, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  drawHeart(x, y - 8, 0.78 + flight * 0.27 + 0.09 * Math.sin(game.elapsed * 12));
  ctx.restore();
}

function resetDemo(manual = false) {
  const now = performance.now() / 1000;
  demo = { manual, started: now, last: now, x: 195, target: 195, phase: 'fall' };
  byId('practice').dataset.phase = 'fall';
  byId('demoHint').textContent = manual ? '讓星星落水，滑到右邊藍圈' : '左右滑動，試接彈起的星星';
  byId('catchLabel').textContent = '在這接';
}

function drawDemo(time) {
  const elapsed = Math.max(0, time - demo.started);
  if (elapsed >= 4.15) resetDemo();
  const cycle = Math.max(0, time - demo.started);
  const dt = clamp(time - demo.last, 0, 0.1);
  demo.last = time;
  const surface = height * (height < 610 ? 0.55 : 0.575);
  const arc = clamp((cycle - 1.35) / 1.55, 0, 1);
  const from = 74,
    to = 316;
  const size = Math.min(height * 0.218, 156);
  const x = from + (to - from) * arc;
  const y =
    cycle < 1.35 ? surface - height * 0.225 * (1 - (cycle / 1.35) ** 2) : arcY(arc, surface);
  if (!demo.manual) {
    const slide = clamp((cycle - 1.45) / 1.05, 0, 1);
    demo.target = 195 + (to - 195) * slide * slide * (3 - 2 * slide);
  }
  demo.x += clamp(demo.target - demo.x, -dt * 1050, dt * 1050);
  if (demo.phase === 'fall' && cycle >= 1.22 && Math.abs(demo.x - from) < 55) {
    demo.phase = 'direct';
    byId('demoHint').textContent = '接早了！先讓它落水，再接雙倍';
    notes([523, 659]);
  } else if (arc > 0 && demo.phase === 'fall') {
    demo.phase = 'arc';
    if (demo.manual) notes([440, 880]);
  }
  if (demo.phase === 'arc' && arc >= 0.84) {
    if (Math.abs(demo.x - to) < 56) {
      demo.phase = 'caught';
      if (demo.manual) {
        notes([784, 1047, 1568], 0.2);
        byId('demoHint').textContent = '接到了！正式挑戰也這樣滑';
      }
      byId('catchLabel').textContent = '接住 ×2';
    } else if (arc >= 1) {
      demo.phase = 'miss';
      byId('demoHint').textContent = '差一點！滑到藍圈等它彈過來';
    }
  }
  const practice = byId('practice');
  if (practice.dataset.phase !== demo.phase) practice.dataset.phase = demo.phase;
  const caught = demo.phase === 'caught';
  const flying = demo.phase === 'fall' || demo.phase === 'arc';
  if (flying) drawTrail(from, to, surface, arc, time);
  const bob =
    Math.sin(time * 3) * 3 -
    (caught ? 9 * Math.sin(Math.PI * clamp((cycle - 2.65) / 0.42, 0, 1)) : 0);
  if (otter.naturalWidth) {
    const left = demo.x - size / 2;
    const top = surface - size * 0.72 + bob;
    for (let i = 0; i < 5; i++) {
      const rippleX = demo.x + Math.sin(time * 2.3 + i * 2) * 9;
      oval(rippleX, top + size * 0.94 + i * 5, size * (0.32 - i * 0.045), 1.3, '#8cffff55');
    }
    ctx.drawImage(otter, left, top, size, size);
  }
  if (flying) ringStar(x, y, time);
  if (caught) {
    for (let i = 0; i < 11; i++) {
      const angle = (i * Math.PI * 2) / 11;
      const r = size * 0.49 + 9 * Math.sin(time * 3 + i);
      sparkle(
        demo.x + Math.cos(angle) * r,
        surface - size * 0.29 + Math.sin(angle) * r,
        6,
        '#fff1a4',
      );
    }
  }
}

function drawShore(time) {
  const shore = height * 0.445;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const x = 61 + i * 49;
    const lit = game.rebounds > i;
    const y = shore - 16;
    if (lit) {
      const halo = ctx.createRadialGradient(x, y, 2, x, y, 39);
      halo.addColorStop(0, '#fff4a7');
      halo.addColorStop(0.32, '#ffbc54a6');
      halo.addColorStop(1, '#ff8e2600');
      oval(x, y, 39, 39, halo);
      for (let j = 0; j < 5; j++) {
        oval(x + Math.sin(time * 3 + j) * 3, shore + 5 + j * 5, 10 - j, 1.3, '#ffdf92aa');
      }
    }
    ctx.strokeStyle = lit ? '#ffd879' : '#b6aacc';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y - 10, 5, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = lit ? '#ffab3b' : '#292851';
    ctx.beginPath();
    ctx.roundRect(x - 9, y - 10, 18, 21, 5);
    ctx.fill();
    ctx.stroke();
    oval(x, y, 5, 8, lit ? '#fff8ba' : '#625e84');
    ctx.fillStyle = lit ? '#ab4923' : '#242349';
    ctx.fillRect(x - 10, y + 10, 20, 4);
    ctx.fillRect(x - 9, y - 12, 18, 4);
  }
  if (game.revealAt !== null && friend.naturalWidth) {
    const t = clamp((game.elapsed - game.revealAt) / 0.55, 0, 1);
    ctx.globalAlpha = t;
    const size = Math.min(height * 0.13, 86);
    const y = shore + 9 - size * t + Math.sin(time * 3) * 2;
    ctx.drawImage(friend, 246 - size / 2, y, size, size);
    sparkle(278, y + 8, 6 + 2 * Math.sin(time * 4), '#fff6a1');
  }
  ctx.restore();
}

// Each obstacle reaches the otter beside a star, never in its lane.
function spawnRapids() {
  const pace = game.next / duration;
  const travel = 1.64 - pace * 0.55;
  if (game.next + travel > duration - 0.08) {
    game.next = Infinity;
    return;
  }
  const lane =
    game.count === 0
      ? 2
      : chooseLane((n) => n !== game.lastLane && Math.abs(n - game.lastLane) <= 3);
  const end = 43 + 76 * lane;
  const drift = (lane < 2 ? -1 : 1) * (35 + 55 * pace);
  const kind = game.count % 5 === 2 ? 'blue' : 'gold';
  game.drops.push({
    variants: [{ kind, end, x: end - drift, drift }],
    travel,
    progress: 0,
    resolved: false,
  });
  const available = [0, 1, 2, 3, 4].filter((n) => n !== lane);
  function obstacle(type) {
    const [spot] = available.splice(Math.floor(Math.random() * available.length), 1);
    game.hazards.push({ type, x: 43 + spot * 76, age: -travel, hit: false });
  }
  if (game.count % 3 === 1) obstacle('log');
  if (game.count % 3 === 2 && game.count >= 5) obstacle('vortex');
  if (game.next >= 20 && game.count % 4 === 1) obstacle('log');
  game.lastLane = lane;
  game.count++;
  game.next += 0.76 - 0.32 * pace;
}

function advanceHazards(dt) {
  for (const hazard of game.hazards) {
    hazard.age += dt;
    const log = hazard.type === 'log';
    const active = log ? Math.abs(hazard.age) < 0.12 : hazard.age >= -0.08 && hazard.age < 0.19;
    if (hazard.hit || !active || Math.abs(game.x - hazard.x) > (log ? 55 : 42)) continue;
    if (log && (hazard.cleared || game.elapsed - game.jumpAt < airTime - 0.05)) {
      hazard.cleared = true;
      continue;
    }
    hazard.hit = true;
    const loss = Math.min(game.score, log ? 20 : 30);
    game.score -= loss;
    game.combo = 0;
    game.collisions++;
    if (log) game.logHits++;
    game.shake = 0.34;
    notes(log ? [196, 131] : [294, 196, 110], 0.19);
    game.effects.push({ x: hazard.x, age: 0, penalty: true, label: loss ? '−' + loss : '小心！' });
    if (game.logHits >= logLimit) break;
  }
  game.hazards = game.hazards.filter((h) => h.age < 0.4);
}

function driftwood(x, y, scale, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  oval(0, 9, 44, 9, '#063145a6');
  for (const side of [-1, 1]) {
    oval(36 * side, 9, 11, 3, '#a6f5ff');
    oval(43 * side, 4, 4, 2, '#fff');
  }
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#50271b';
  ctx.beginPath();
  ctx.moveTo(-9, -5);
  ctx.lineTo(-15, -20);
  ctx.stroke();
  ctx.strokeStyle = '#bb713c';
  ctx.lineWidth = 4;
  ctx.stroke();
  const bark = ctx.createLinearGradient(0, -14, 0, 14);
  bark.addColorStop(0, '#ffbd61');
  bark.addColorStop(0.34, '#be632e');
  bark.addColorStop(1, '#65321e');
  ctx.fillStyle = bark;
  ctx.strokeStyle = '#47251e';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-35, -13, 67, 26, 8);
  ctx.fill();
  ctx.stroke();
  for (const [left, top, length] of [
    [-28, -6, 14],
    [-9, -3, 22],
    [-24, 4, 24],
    [7, 7, 9],
  ]) {
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left + length, top - 1);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#74371e';
    ctx.stroke();
  }
  oval(28, 0, 10, 14, '#4a2518');
  oval(28, 0, 8, 12, '#ffd181');
  oval(28, 0, 5, 8, '#a95b2b');
  oval(28, 0, 3, 5, '#f6b264');
  ctx.restore();
}
function whirlpool(x, y, time, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * 0.62);
  oval(0, 0, 40, 40, '#181139');
  ctx.rotate(-time * 5);
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 4; arm++) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = arm % 2 ? '#a588ff' : '#ffe0ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.bezierCurveTo(-25, -45, 26, -26, 7, -3);
    ctx.stroke();
  }
  oval(0, 0, 9, 9, '#110e29');
  ctx.restore();
}
function drawHazards() {
  const surface = catchLine + playerSize * 0.44;
  for (const { type, x, age, hit } of game.hazards) {
    if (hit) continue;
    ctx.save();
    if (type === 'log') {
      const t = 1 + age / 1.1;
      if (t >= 0) {
        ctx.globalAlpha = clamp(t * 6, 0, 1);
        const y = height * 0.47 + (surface - height * 0.47) * t;
        driftwood(
          x + (195 - x) * 0.6 * Math.max(0, 1 - t),
          y,
          0.42 + 0.58 * t,
          0.2 * Math.sin(t * 6 + x),
        );
      }
    } else if (age >= -0.94) {
      if (age < -0.08) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#ffad93';
        ctx.fillStyle = '#bf203a66';
        ctx.beginPath();
        ctx.ellipse(x, surface, 39, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff3c0';
        ctx.textAlign = 'center';
        ctx.font = '900 25px Round,sans-serif';
        ctx.fillText('!', x, surface + 8);
      } else {
        ctx.globalAlpha = clamp((0.4 - age) / 0.21, 0, 1);
        whirlpool(x, surface, game.elapsed, 1);
      }
    }
    ctx.restore();
  }
}
function drawRiverIntro(time) {
  const size = Math.min(height * 0.25, 160);
  const surface = height * 0.594;
  const bob = Math.sin(time * 3);
  const x = 195 + 14 * Math.sin(time * 1.5);
  driftwood(61, surface - 24 + bob * 5, 0.98, 0.24 + 0.1 * bob);
  whirlpool(321, surface + 5, time, 1.07);
  if (otter.naturalWidth)
    ctx.drawImage(otter, x - size / 2, surface - size * 0.81 + bob * 4, size, size);
  star(115, height * 0.365 + 4 * bob, 22, -0.22);
  star(273, height * 0.399 - 5 * bob, 17, 0.2, true);
}
