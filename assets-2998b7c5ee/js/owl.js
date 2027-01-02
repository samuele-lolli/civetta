// The scene: an owl made of points of light, watching the city in the rain.
// It reacts to what happens: play('jump') makes it move, mood('waiting') changes how it feels.
// Coordinates of the owl are on a 64 x 64 grid, scaled by "unit".
import { reducedMotion } from './dom.js';

const YELLOW = '#ffe600';
const CYAN = '#2de2ff';
const PINK = '#ff3d81';
const INDIGO = '#6673e0';
const EYES = [
  [23, 32],
  [41, 32],
];
const GESTURES = { nod: 900, shake: 850, wink: 750, jump: 950, wake: 1500, search: 1300 };
const SLEEP_AFTER = 50_000;
const FRAME_EVERY = 32;
const MAX_DROPS = 110;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// ---- the shape
const topOf = x => {
  if (x <= 24) return 11 + ((x - 10) * 8) / 14;
  if (x >= 40) return 11 + ((54 - x) * 8) / 14;
  return 19;
};
const isInside = (x, y) => x >= 10 && x <= 54 && y >= topOf(x) && (y <= 34 || (x - 32) ** 2 + (y - 34) ** 2 <= 484);

/** The points of the owl: { x, y, eye, beak, wing, ear, color, light }. "step" is the distance between them. */
const buildPoints = step => {
  const points = [];
  for (let y = 11; y < 56.5; y += step) {
    for (let x = 32 - Math.ceil(22 / step) * step; x <= 54; x += step) {
      if (!isInside(x, y)) continue;
      const edge = Math.max(1.5, step * 1.05);
      const isEdge = !isInside(x - edge, y) || !isInside(x + edge, y) || y - topOf(x) < edge + 0.2;
      const eye = EYES.findIndex(([eyeX, eyeY]) => Math.hypot(x - eyeX, y - eyeY) <= 8.6);
      const beak = y >= 41 && y <= 48 && Math.abs(x - 32) <= (3.7 * (48 - y)) / 7;
      const isWing = eye < 0 && !beak && y > 27 && y < 49;
      points.push({
        x,
        y,
        eye,
        beak,
        wing: isWing ? Math.max(0, (Math.abs(x - 32) - 12.5) / 9.5) * Math.sign(x - 32) : 0,
        ear: x >= 40 ? Math.max(0, (22 - y) / 11) : 0,
        color: isEdge ? (x < 32 ? CYAN : PINK) : INDIGO,
        light: isEdge ? 0.95 : 0.2 + 0.16 * Math.sin(y * 1.25 + Math.abs(x - 32) * 0.8),
      });
    }
  }
  return points;
};

/** Repeatable random numbers, so that the city is always the same. */
export const randomFrom = seed => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** A row of buildings: low under the text, taller around the owl. */
const buildSkyline = (random, height, isFront, { width, centerX, unit }) => {
  const buildings = [];
  for (let x = -10; x < width;) {
    const size = 16 + random() * 34;
    const nearness = Math.max(0, 1 - Math.abs(x + size / 2 - centerX) / (34 * unit));
    buildings.push({
      x,
      width: size + 1,
      height: height * (0.35 + random() * 0.65) * (0.4 + 0.6 * nearness),
      isFront,
      color: random() < 0.5 ? CYAN : PINK,
      seed: Math.floor(random() * 1e6) + 1,
      hasAntenna: random() < 0.22,
    });
    x += size;
  }
  return buildings;
};

// ---- the reader moves, and the owls notice
const owls = new Set();

let lastActivity = performance.now();
let scrollPull = 0;
let lastScroll = 0;
const isIdle = () => performance.now() - lastActivity > SLEEP_AFTER;
const noticeActivity = () => {
  const wasAsleep = isIdle();
  lastActivity = performance.now();
  if (wasAsleep) owls.forEach(owl => owl.canSleep && owl.play('wake'));
};
addEventListener('keydown', noticeActivity, { passive: true });
addEventListener(
  'scroll',
  () => {
    noticeActivity();
    scrollPull = clamp((scrollY - lastScroll) / 24, -1, 1) || scrollPull;
    lastScroll = scrollY;
  },
  { passive: true },
);

/**
 * mode: hero (today's page, behind the date), door (entrance), mini (next to a title) or companion (perched at the bottom).
 * Returns { play(gesture), mood(name) }; moods are normal, happy, waiting, sad.
 */
export function drawOwl(canvas, mode = 'hero') {
  const context = canvas.getContext('2d');
  if (!context) return { play() {}, mood() {} };
  const isSmall = mode === 'mini' || mode === 'companion';
  const canSleep = mode !== 'mini';

  let width = 0;
  let height = 0;
  let unit = 1;
  let originX = 0;
  let originY = 0;
  let step = 1;
  let points = [];
  let skyline = [];
  let rain = [];
  let ripples = [];
  let isVisible = true;
  let lastFrame = 0;
  let lastPointer = 0;
  let mood = 'normal';
  let gesture = '';
  let gestureStart = 0;
  const target = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };

  // ---- size
  const measure = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const density = Math.min(devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);

    const isWide = width >= 960;
    const content = Math.min(1200, width - 40);
    let centerX = width / 2;
    if (isSmall) unit = Math.min(width / 54, height / 54);
    else if (mode === 'door') unit = Math.min(width / 62, (height - 16) / 50);
    else if (isWide) {
      unit = Math.min((content * 0.37) / 46, (height - 90) / 50);
      centerX = width / 2 + content * 0.315;
    } else unit = Math.min((width * 0.66) / 46, (height - (height > 200 ? 62 : 14)) / 44);
    originX = centerX - 32 * unit;
    originY = height - (isSmall ? 58.5 : 55) * unit;
    step = Math.max(0.66, (isSmall ? 2.6 : 3.4) / unit);
    points = buildPoints(step);
    if (isSmall) return;

    const place = { width, centerX, unit };
    const random = randomFrom(77);
    skyline = [...buildSkyline(random, 19 * unit, false, place), ...buildSkyline(random, 10 * unit, true, place)];
    // on a wide screen it does not rain on the text
    const rainFrom = mode === 'door' || !isWide ? 0 : centerX - 31 * unit;
    const drops = reducedMotion.matches ? 0 : Math.round(((width - rainFrom) * height) / 5200);
    const scatter = randomFrom(5);
    rain = Array.from({ length: Math.min(drops, MAX_DROPS) }, () => ({
      x: rainFrom + scatter() * (width - rainFrom),
      y: scatter() * height,
      speed: 0.32 + scatter() * 0.4,
      length: 8 + scatter() * 16,
    }));
  };

  // ---- pose: where head, eyelids and wings are right now
  const pose = time => {
    const still = reducedMotion.matches;
    const now = {
      x: 0,
      y: still ? 0 : Math.sin(time / 1100) * 0.35,
      leftLid: 0,
      rightLid: 0,
      pupil: 3.5,
      wings: 0,
      ear: 0,
      happy: mood === 'happy',
      color: mood === 'sad' ? PINK : YELLOW,
    };
    const asleep = canSleep && mood === 'normal' && !still && isIdle();
    let lids = asleep ? 1 : mood === 'waiting' ? 0.5 : 0;
    const blink = time % 5200;
    if (!asleep && !now.happy && blink < 170 && !still) lids = Math.max(lids, 1 - Math.abs(blink - 85) / 85);

    const progress = gesture ? (time - gestureStart) / GESTURES[gesture] : 1;
    if (progress >= 1) gesture = '';
    const arc = Math.sin(Math.PI * clamp(progress, 0, 1));
    const wave = turns => Math.sin(progress * Math.PI * turns);
    switch (gesture) {
      case 'nod':
        now.y += Math.abs(wave(2)) * 2;
        now.happy = true;
        break;
      case 'shake':
        now.x = wave(6) * 3 * (1 - progress);
        now.color = PINK;
        break;
      case 'wink':
        now.rightLid = Math.min(1, arc * 1.8);
        now.ear = arc;
        break;
      case 'jump':
        now.y -= Math.abs(wave(2)) * 6 * (1 - progress * 0.55);
        now.wings = Math.abs(wave(5)) * (1 - progress * 0.4);
        now.happy = true;
        break;
      case 'wake':
        // opens the eyes in two attempts, then stretches the wings
        if (progress < 0.3) lids = 1;
        else if (progress < 0.45) lids = 0.45;
        else if (progress < 0.55) lids = 1;
        else lids = progress < 0.85 ? ((0.85 - progress) / 0.3) * 0.7 : 0;
        now.wings = progress > 0.6 ? Math.abs(Math.sin((progress - 0.6) * Math.PI * 7.5)) * 0.6 : 0;
        break;
      case 'search':
        target.x = wave(4);
        break;
    }
    now.leftLid = Math.max(lids, now.leftLid);
    now.rightLid = Math.max(lids, now.rightLid);
    now.asleep = asleep && !gesture;
    return now;
  };

  // ---- the city
  const drawBuilding = (building, time) => {
    const top = height - building.height;
    context.globalAlpha = 1;
    context.fillStyle = building.isFront ? '#0b0d19' : '#10142c';
    context.fillRect(building.x, top, building.width, building.height);
    context.globalAlpha = building.isFront ? 0.75 : 0.28;
    context.fillStyle = building.color;
    context.fillRect(building.x, top, building.width - 1, 1);
    if (building.hasAntenna) context.fillRect(building.x + building.width / 2, top - 9, 1, 9);
    if (!building.isFront) return;
    const random = randomFrom(building.seed);
    for (let y = top + 7; y < height - 3; y += 7) {
      for (let x = building.x + 5; x < building.x + building.width - 5; x += 6) {
        const value = random();
        if (value > 0.34) continue;
        const flickers = value < 0.02 && Math.sin(time / 90) > 0;
        context.globalAlpha = flickers ? 0.1 : 0.25 + value * 1.5;
        context.fillStyle = value < 0.2 ? YELLOW : value < 0.28 ? CYAN : PINK;
        context.fillRect(x, y, 2.4, 3);
      }
    }
  };
  const drawSky = (centerX, centerY, time) => {
    const glow = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, 36 * unit);
    glow.addColorStop(0, 'rgba(96,74,255,.34)');
    glow.addColorStop(0.55, 'rgba(255,61,129,.12)');
    glow.addColorStop(1, 'rgba(10,12,23,0)');
    context.globalAlpha = 1;
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#8fdcff';
    context.lineWidth = 1;
    for (const drop of rain) {
      const y = ((drop.y + time * drop.speed) % (height + 30)) - 15;
      context.globalAlpha = 0.1 + drop.speed * 0.28;
      context.beginPath();
      context.moveTo(drop.x, y);
      context.lineTo(drop.x - drop.length * 0.16, y + drop.length);
      context.stroke();
    }
    skyline.filter(building => !building.isFront).forEach(building => drawBuilding(building, time));
  };
  const drawRipples = (centerX, time) => {
    ripples = ripples.filter(start => time - start < 1100);
    for (const start of ripples) {
      const progress = clamp((time - start) / 1100, 0, 1);
      context.globalAlpha = (1 - progress) * 0.8;
      context.strokeStyle = CYAN;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(centerX, originY + 40 * unit, (14 + progress * 30) * unit, 0, 7);
      context.stroke();
    }
  };

  // ---- the owl
  const drawPoint = (x, y, color, light) => {
    const size = step * unit * (0.42 + 0.42 * Math.min(1, light));
    context.globalAlpha = Math.min(1, 0.25 + light);
    context.fillStyle = color;
    context.fillRect(originX + x * unit - size / 2, originY + y * unit - size / 2, size, size);
  };
  const drawEyeGlow = (x, y, color, lid) => {
    const glow = context.createRadialGradient(x, y, 0, x, y, 17 * unit);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(10,12,23,0)');
    context.globalAlpha = 0.3 * (1 - lid);
    context.fillStyle = glow;
    context.fillRect(x - 17 * unit, y - 17 * unit, 34 * unit, 34 * unit);
  };
  const drawBody = (now, time) => {
    const still = reducedMotion.matches;
    const glitch = time % 7100;
    const isGlitching = !isSmall && !still && glitch < 150;
    const glitchBand = 14 + ((Math.floor(time / 7100) * 13) % 34);
    const scanLine = 8 + ((time / 42) % 70);
    for (const point of points) {
      if (point.eye >= 0 || point.beak) continue;
      const scan = still ? 0 : Math.max(0, 0.4 - Math.abs(point.y - scanLine) * 0.14);
      const slip = isGlitching && point.y > glitchBand && point.y < glitchBand + 7 ? 4 : 0;
      const x = point.x + now.x + point.wing * now.wings * 5 + slip + point.ear * now.ear * 1.5;
      const y = point.y + now.y - Math.abs(point.wing) * now.wings * 5 - point.ear * now.ear * 1.8;
      drawPoint(x, y, point.color, point.light + scan);
    }
  };
  /** One point of an eye: [color, light], or null for the pupil. */
  const eyePoint = (point, now) => {
    const [eyeX, eyeY] = EYES[point.eye];
    const x = point.x - eyeX;
    const y = point.y - eyeY;
    const lid = point.eye ? now.rightLid : now.leftLid;
    const isOpen = [now.color, Math.hypot(x, y) > 7.4 ? 0.55 : 1];
    if (now.happy && !lid) {
      // smiling eyes: only an arc stays lit
      const distance = Math.hypot(x, y - 2.5);
      return distance < 4.4 || distance > 7.9 || y > 2.5 ? [INDIGO, 0.22] : isOpen;
    }
    if (Math.abs(y) > 8.8 * (1 - lid)) return ['#8f98ff', Math.abs(y - 2) < Math.max(1, step * 0.7) ? 0.95 : 0.35];
    return Math.hypot(x - gaze.x * 3.6, y - gaze.y * 3.6) < now.pupil ? null : isOpen;
  };
  const drawFace = now => {
    // the face shifts a little towards what it looks at: the head seems to turn
    const shiftX = now.x + gaze.x * 1.1;
    const shiftY = now.y + gaze.y * 0.8;
    context.fillStyle = '#0b0c1a';
    context.globalAlpha = 1;
    for (const [x, y] of EYES) {
      context.beginPath();
      context.arc(originX + (x + shiftX) * unit, originY + (y + shiftY) * unit, 8.9 * unit, 0, 7);
      context.fill();
    }
    for (const point of points) {
      const look = point.beak ? [now.color, 0.9] : point.eye >= 0 && eyePoint(point, now);
      if (look) drawPoint(point.x + shiftX, point.y + shiftY, ...look);
    }
  };
  const drawEyeGlows = now =>
    EYES.forEach(([x, y], index) =>
      drawEyeGlow(
        originX + (x + now.x + gaze.x * 1.1) * unit,
        originY + (y + now.y + gaze.y * 0.8) * unit,
        now.color,
        index ? now.rightLid : now.leftLid,
      ),
    );
  const drawSnore = time => {
    context.fillStyle = CYAN;
    for (let index = 0; index < 3; index++) {
      const progress = (time / 3600 + index / 3) % 1;
      context.globalAlpha = Math.sin(progress * Math.PI) * 0.9;
      context.font = `700 ${(4 + progress * 5) * unit}px Tektur,sans-serif`;
      const x = 49 + progress * 7 + Math.sin(progress * 7) * 1.3;
      context.fillText('z', originX + x * unit, originY + (21 - progress * 15) * unit);
    }
  };

  const draw = time => {
    context.clearRect(0, 0, width, height);
    const now = pose(time);
    const centerX = originX + (32 + now.x) * unit;
    if (!isSmall) drawSky(centerX, originY + 32 * unit, time);
    drawRipples(centerX, time);
    gaze.x += (target.x - gaze.x) * 0.16;
    gaze.y += (target.y - gaze.y) * 0.16;
    drawEyeGlows(now);
    drawBody(now, time);
    drawFace(now);
    if (now.asleep) drawSnore(time);
    if (!isSmall) skyline.filter(building => building.isFront).forEach(building => drawBuilding(building, time));
    context.globalAlpha = 1;
  };
  /** With reduced motion a single picture is enough. */
  const drawStill = () => {
    if (!width) return;
    Object.assign(gaze, target);
    draw(1000);
  };

  // ---- the owl looks at the pointer, and jumps when touched
  const followPointer = event => {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left - originX - 32 * unit;
    const y = event.clientY - box.top - originY - 32 * unit;
    const distance = Math.hypot(x, y) || 1;
    const pull = Math.min(1, distance / (26 * unit));
    target.x = (x / distance) * pull;
    target.y = (y / distance) * pull;
    lastPointer = performance.now();
    noticeActivity();
    const isTouched = event.type === 'pointerdown' && distance < 25 * unit;
    if (isTouched && !event.target.closest?.('a,button,input,summary')) {
      owl.play('jump');
      ripples.push(performance.now(), performance.now() + 160);
    }
  };

  const owl = {
    canSleep,
    play(name) {
      if (!GESTURES[name] || reducedMotion.matches) return;
      gesture = name;
      gestureStart = performance.now();
    },
    mood(name) {
      mood = name;
      if (reducedMotion.matches) drawStill();
    },
  };
  owls.add(owl);
  addEventListener('pointermove', followPointer, { passive: true });
  addEventListener('pointerdown', followPointer, { passive: true });
  const resizing = new ResizeObserver(() => {
    measure();
    drawStill();
  });
  const visibility = new IntersectionObserver(entries => (isVisible = entries.at(-1).isIntersecting));
  resizing.observe(canvas);
  visibility.observe(canvas);
  const dispose = () => {
    owls.delete(owl);
    resizing.disconnect();
    visibility.disconnect();
    removeEventListener('pointermove', followPointer);
    removeEventListener('pointerdown', followPointer);
  };

  const frame = time => {
    if (!canvas.isConnected) return dispose();
    requestAnimationFrame(frame);
    if (!isVisible || reducedMotion.matches || !width || time - lastFrame < FRAME_EVERY) return;
    lastFrame = time;
    if (performance.now() - lastPointer > 2500 && gesture !== 'search') {
      // nobody moves the pointer: it looks around, or follows the scrolling
      target.x = Math.sin(time / 2300) * 0.8;
      target.y = Math.abs(scrollPull) > 0.05 ? scrollPull : Math.cos(time / 3100) * 0.35;
      scrollPull *= 0.96;
    }
    draw(time);
  };
  requestAnimationFrame(frame);
  return owl;
}
