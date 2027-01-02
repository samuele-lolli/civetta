// Little living scenes made of points of light, like the owl: one for each topic, next to the stories it covers.
// Every scene draws on a board of lamps. The same story always gets the same scene.
import { el, reducedMotion } from './dom.js';
import { randomFrom } from './owl.js';

const FRAME_EVERY = 50;
/** Pixels between two lamps. The same numbers are in stories.css, for the lamps that are off. */
const LAMP = { band: 6, small: 4 };
/** From the left ear of the owl to the right one. */
const LEFT = [45, 226, 255];
const MIDDLE = [122, 109, 255];
const RIGHT = [255, 61, 129];
const ACCENT = '#ffe600';
const TAU = Math.PI * 2;

const mix = (from, to, part) => from.map((value, index) => Math.round(value + (to[index] - value) * part));
const colorAt = part => `rgb(${part < 0.5 ? mix(LEFT, MIDDLE, part * 2) : mix(MIDDLE, RIGHT, part * 2 - 1)})`;
const ease = part => part * part * (3 - 2 * part);

/** The lamps, and the few shapes the scenes are made of. When two shapes overlap the brighter one is seen. */
const createBoard = (columns, rows) => {
  const light = new Float32Array(columns * rows);
  const accent = new Uint8Array(columns * rows);
  const dot = (x, y, value = 1, isAccent = false) => {
    const column = Math.round(x);
    const row = Math.round(y);
    if (column < 0 || row < 0 || column >= columns || row >= rows) return;
    const index = row * columns + column;
    if (value <= light[index]) return;
    light[index] = value;
    accent[index] = isAccent ? 1 : 0;
  };
  const line = (fromX, fromY, toX, toY, value, isAccent) => {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))));
    for (let step = 0; step <= steps; step++)
      dot(fromX + ((toX - fromX) * step) / steps, fromY + ((toY - fromY) * step) / steps, value, isAccent);
  };
  const fill = (x, y, width, height, value, isAccent) => {
    for (let row = 0; row < height; row++)
      for (let column = 0; column < width; column++) dot(x + column, y + row, value, isAccent);
  };
  const frame = (x, y, width, height, value) => {
    line(x, y, x + width - 1, y, value);
    line(x, y + height - 1, x + width - 1, y + height - 1, value);
    line(x, y, x, y + height - 1, value);
    line(x + width - 1, y, x + width - 1, y + height - 1, value);
  };
  /** An ellipse, possibly tilted, or a part of it. */
  const arc = (x, y, radiusX, radiusY, value, { tilt = 0, from = 0, to = TAU } = {}) => {
    const steps = Math.ceil(Math.max(radiusX, radiusY) * (to - from) * 1.3);
    for (let step = 0; step <= steps; step++) {
      const [pointX, pointY] = onEllipse(x, y, radiusX, radiusY, tilt, from + ((to - from) * step) / steps);
      dot(pointX, pointY, value);
    }
  };
  const clear = () => light.fill(0);
  return { columns, rows, light, accent, dot, line, fill, frame, arc, clear };
};
const onEllipse = (x, y, radiusX, radiusY, tilt, angle) => {
  const alongX = Math.cos(angle) * radiusX;
  const alongY = Math.sin(angle) * radiusY;
  return [x + alongX * Math.cos(tilt) - alongY * Math.sin(tilt), y + alongX * Math.sin(tilt) + alongY * Math.cos(tilt)];
};

/** Where the subject stands: to the right, because the number of the story is on the left, but never in the same place. */
const subjectOf = ({ columns }, random) => Math.round(columns * (columns > 40 ? 0.52 + random() * 0.24 : 0.55));

// ---- the scenes: each prepares what never changes and returns what to draw at a given second
/** A neural network, with signals running from a layer to the next. */
const network = (board, random) => {
  const { columns, rows } = board;
  const gaps = Math.max(2, Math.round(columns / 17));
  const layers = Array.from({ length: gaps + 1 }, (_, index) => {
    const count = Math.max(2, Math.min(Math.floor(rows / 4), 2 + Math.floor(random() * 4)));
    const x = 2 + (index * (columns - 5)) / gaps;
    return Array.from({ length: count }, (_, place) => [x, ((place + 0.5) * rows) / count]);
  });
  const links = layers
    .slice(1)
    .flatMap((layer, index) => layers[index].flatMap(from => layer.map(to => ({ from, to }))))
    .filter(() => random() < 0.62);
  const signals = links
    .filter(() => random() < 0.34)
    .map(link => ({ ...link, delay: random() * 4, speed: 0.55 + random() * 0.5 }));
  return time => {
    for (const { from, to } of links) board.line(...from, ...to, 0.13);
    for (const layer of layers) for (const [x, y] of layer) board.fill(x - 0.5, y - 0.5, 2, 2, 0.75);
    for (const { from, to, delay, speed } of signals) {
      const part = ((time * speed + delay) % 2.2) - 0.05;
      for (let tail = 0; tail < 5; tail++) {
        const at = part - tail * 0.05;
        if (at < 0 || at > 1) continue;
        board.dot(from[0] + (to[0] - from[0]) * at, from[1] + (to[1] - from[1]) * at, 1 - tail * 0.2, tail < 2);
      }
    }
  };
};

const POINTER = ['#....', '##...', '###..', '####.', '#####', '##.#.', '#..#.'];
/** A pointer that goes from window to window and presses by itself. */
const pointer = (board, random) => {
  const { columns, rows } = board;
  const count = Math.max(2, Math.round(columns / 26));
  const windows = Array.from({ length: count }, (_, index) => {
    const space = columns / count;
    const width = Math.round(space * (0.55 + random() * 0.22));
    const height = Math.round(rows * (0.55 + random() * 0.25));
    const x = Math.round(index * space + random() * (space - width));
    const y = 1 + Math.round(random() * (rows - height - 2));
    return { x, y, width, height, lines: [0.7, 0.45, 0.6, 0.35].map(share => share + random() * 0.2) };
  });
  const LEG = 2.1;
  const middle = ({ x, y, width, height }) => [x + width * 0.55, y + height * 0.55];
  return time => {
    const leg = Math.floor(time / LEG);
    const part = (time / LEG) % 1;
    const current = (leg + 1) % count;
    const [fromX, fromY] = middle(windows[leg % count]);
    const [toX, toY] = middle(windows[current]);
    const hasArrived = part > 0.62;
    windows.forEach(({ x, y, width, height, lines }, index) => {
      const isOn = hasArrived ? index === current : index === leg % count && part < 0.3;
      board.frame(x, y, width, height, isOn ? 0.95 : 0.46);
      board.line(x, y + 2, x + width - 1, y + 2, isOn ? 0.6 : 0.2);
      lines.slice(0, Math.floor((height - 4) / 2)).forEach((share, row) => {
        board.line(
          x + 2,
          y + 4 + row * 2,
          x + 2 + (width - 5) * Math.min(1, share),
          y + 4 + row * 2,
          isOn ? 0.5 : 0.24,
        );
      });
    });
    const at = ease(Math.min(1, part / 0.62));
    const x = fromX + (toX - fromX) * at;
    const y = fromY + (toY - fromY) * at - Math.sin(at * Math.PI) * 2;
    if (hasArrived) {
      const wave = (part - 0.62) / 0.38;
      board.arc(toX, toY, wave * 9, wave * 6, (1 - wave) * 0.9);
    }
    POINTER.forEach((row, line) => {
      [...row].forEach((lamp, column) => lamp === '#' && board.dot(x + column, y + line, 1, true));
    });
  };
};

/** A pole that learns to stand on a cart, in front of its learning curve. */
const balance = (board, random) => {
  const { columns, rows } = board;
  const ground = rows - 2;
  const middle = subjectOf(board, random);
  const noise = Array.from({ length: columns }, () => random() * 2.4);
  const length = rows * 0.62;
  return time => {
    for (let x = 0; x < columns; x++) {
      const learnt = 1 - Math.exp((-3.2 * x) / columns);
      const shown = (time * 16) % (columns * 1.6);
      if (x < shown) board.dot(x, rows - 3 - learnt * (rows - 6) + noise[x], 0.5);
    }
    board.line(0, ground + 1, columns, ground + 1, 0.4);
    // at first it swings a lot, then it gets better, and then it starts again
    const skill = Math.exp(-((time % 11) / 4));
    const cart = middle + Math.sin(time * 1.5) * columns * 0.11 * (0.35 + skill);
    const angle = Math.sin(time * 2.4) * 0.85 * skill + Math.sin(time * 5) * 0.04;
    board.fill(cart - 4, ground - 2, 9, 3, 0.9);
    const topX = cart + Math.sin(angle) * length;
    const topY = ground - 3 - Math.cos(angle) * length;
    board.line(cart, ground - 3, topX, topY, 1, true);
    board.fill(topX - 1, topY - 1, 3, 2, 1, true);
  };
};

/** An atom among waves. */
const atom = (board, random) => {
  const { columns, rows } = board;
  const x = subjectOf(board, random);
  const y = (rows - 1) / 2;
  const radius = rows * 0.52;
  const orbits = [0, Math.PI / 3, -Math.PI / 3].map(tilt => ({ tilt, start: random() * TAU }));
  const waves = [0.16 + random() * 0.08, 0.1 + random() * 0.06];
  return time => {
    for (let column = 0; column < columns; column++) {
      const distance = Math.max(0, Math.min(1, (Math.abs(column - x) - radius) / (radius * 1.5)));
      waves.forEach((pace, index) => {
        const height = rows * 0.32 * distance;
        board.dot(column, y + Math.sin(column * pace + time * (1.1 - index * 1.7)) * height, 0.5 * distance);
      });
    }
    for (const { tilt, start } of orbits) {
      board.arc(x, y, radius, radius * 0.26, 0.6, { tilt });
      for (let tail = 0; tail < 6; tail++)
        board.dot(
          ...onEllipse(x, y, radius, radius * 0.26, tilt, start + time * 2.1 - tail * 0.09),
          1 - tail * 0.13,
          tail < 3,
        );
    }
    const pulse = 1.5 + Math.sin(time * 2.4) * 0.35;
    for (let ring = pulse; ring > 0; ring -= 0.5) board.arc(x, y, ring, ring, 1);
  };
};

/** Code that writes itself. */
const terminal = (board, random) => {
  const { columns, rows } = board;
  const count = Math.max(3, Math.floor((rows - 1) / 3));
  let indent = 0;
  const lines = Array.from({ length: count }, (_, row) => {
    indent = row ? Math.max(0, Math.min(3, indent + Math.round(random() * 2 - 0.8))) : 0;
    const words = [];
    const end = columns * (0.45 + random() * 0.45);
    for (let x = 5 + indent * 4; x < end;) {
      const width = 2 + Math.floor(random() * 9);
      words.push({ x, width, light: random() < 0.25 ? 0.95 : 0.3 + random() * 0.3, isAccent: random() < 0.1 });
      x += width + 2;
    }
    return { y: 1 + row * 3, words };
  });
  const total = lines.length * columns;
  return time => {
    const written = (time * 46) % (total * 1.5);
    lines.forEach(({ y, words }, row) => {
      const edge = written - row * columns;
      if (edge < 0) return;
      board.line(1, y, 2, y, 0.9);
      for (const { x, width, light, isAccent } of words)
        for (let lamp = 0; lamp < width && x + lamp < edge; lamp++) board.dot(x + lamp, y, light, isAccent);
      const last = words.at(-1);
      const isWriting = edge < columns || row === lines.length - 1;
      if (isWriting && time % 0.9 < 0.55) board.fill(Math.min(edge, last.x + last.width + 1), y - 1, 2, 2, 1, true);
    });
  };
};

/** A padlock that holds while data rains on it. */
const padlock = (board, random) => {
  const { columns, rows } = board;
  const x = subjectOf(board, random);
  const size = Math.max(3, Math.round(rows * 0.26));
  const top = Math.round(rows * 0.46);
  const shield = rows * 0.62;
  const drops = Array.from({ length: Math.round(columns * 0.55) }, () => ({
    x: Math.floor(random() * columns),
    start: random() * 40,
    speed: 7 + random() * 12,
    length: 2 + random() * 4,
  }));
  return time => {
    for (const { x: column, start, speed, length } of drops) {
      const head = (start + time * speed) % (rows + 14);
      const side = Math.abs(column - x) / (shield * 1.25);
      const edge = side < 1 ? rows / 2 - Math.sqrt(1 - side * side) * shield : Infinity;
      for (let tail = 0; tail < length; tail++)
        if (head - tail < edge) board.dot(column, head - tail, 0.62 - tail * 0.12);
      // where it hits the shield there is a spark
      if (head > edge && head < edge + 4)
        board.arc(x, rows / 2, shield * 1.25, shield, 0.8, sparkAt(column, x, shield));
    }
    board.arc(x, top, size * 0.62, size * 0.95, 0.95, { from: Math.PI, to: TAU });
    board.fill(x - size, top, size * 2 + 1, Math.round(rows * 0.36), 0.62 + Math.sin(time * 2) * 0.1);
    board.fill(x - 1, top + Math.round(rows * 0.1), 2, Math.max(2, Math.round(rows * 0.16)), 1, true);
  };
};
const sparkAt = (column, x, shield) => {
  const angle = Math.PI + Math.acos(Math.max(-1, Math.min(1, (x - column) / (shield * 1.25))));
  return { from: angle - 0.09, to: angle + 0.09 };
};

/** A market that moves, and the line that follows it. */
const market = (board, random) => {
  const { columns, rows } = board;
  const STEP = 4;
  let level = 0.3;
  const bars = Array.from({ length: Math.ceil(columns / STEP) }, (_, index) => {
    level = Math.max(0.14, Math.min(0.9, level + (random() - 0.44) * 0.3));
    return { x: index * STEP + 1, level, phase: random() * TAU };
  });
  return time => {
    const tops = bars.map(({ x, level: height, phase }) => {
      const top = rows - 1 - (height + Math.sin(time * 1.3 + phase) * 0.06) * (rows - 4);
      for (let y = Math.round(top); y < rows; y++) board.fill(x, y, 2, 1, 0.5 - ((y - top) / rows) * 0.34);
      return [x + 0.5, top - 2];
    });
    const shown = (time * 0.24) % 1.5;
    tops.slice(1).forEach((point, index) => {
      const place = (index + 1) / tops.length;
      if (place < shown) board.line(...tops[index], ...point, Math.max(0.35, 1 - (shown - place) * 1.5), true);
    });
  };
};

/** The scales of justice, in front of a colonnade. */
const scales = (board, random) => {
  const { columns, rows } = board;
  const x = subjectOf(board, random);
  const arm = Math.min(rows * 0.78, columns * 0.2);
  const phase = random() * TAU;
  return time => {
    board.line(0, 1, columns, 1, 0.2);
    board.line(0, rows - 1, columns, rows - 1, 0.34);
    for (let column = 3; column < columns; column += 9) {
      if (Math.abs(column + 1 - x) < arm + 5) continue;
      const light = 0.2 + 0.1 * Math.max(0, Math.sin(time * 0.9 - column * 0.09));
      board.line(column - 1, 2, column + 3, 2, light);
      for (const side of [0, 2]) board.line(column + side, 3, column + side, rows - 2, light);
    }
    const tilt = Math.sin(time * 0.9 + phase) * 0.2;
    const top = Math.round(rows * 0.2);
    board.line(x, top - 1, x, rows - 2, 0.85);
    board.line(x - 4, rows - 2, x + 4, rows - 2, 0.85);
    board.fill(x - 1, top - 2, 3, 2, 1, true);
    for (const side of [-1, 1]) {
      const endX = x + side * arm * Math.cos(tilt);
      const endY = top + side * arm * Math.sin(tilt);
      const pan = endY + rows * 0.42;
      const half = Math.max(3, arm * 0.36);
      board.line(x, top, endX, endY, 1);
      board.line(endX, endY, endX - half, pan, 0.4);
      board.line(endX, endY, endX + half, pan, 0.4);
      board.arc(endX, pan, half, 2, 1, { from: 0, to: Math.PI });
      board.line(endX - half, pan, endX + half, pan, 0.9);
    }
  };
};

/** For a topic invented after this script was loaded. */
const waves = board => time => {
  for (let x = 0; x < board.columns; x++)
    for (const pace of [0.9, 1.4, 2])
      board.dot(x, board.rows * (0.5 + 0.34 * Math.sin(x * 0.07 * pace + time * pace)), 0.3 + 0.2 * pace);
};

const SCENES = {
  models: network,
  agents: pointer,
  reinforcement: balance,
  research: atom,
  tools: terminal,
  security: padlock,
  companies: market,
  regulation: scales,
};

/** A number that is always the same for the same text. */
const seedOf = text => [...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 2147483646, 7) + 1;

// ---- one clock for all the scenes, and only those in sight are drawn
const running = new Set();
let isTicking = false;
let lastFrame = 0;
const tick = time => {
  running.forEach(scene => scene.canvas.isConnected || scene.dispose());
  isTicking = running.size > 0;
  if (!isTicking) return;
  requestAnimationFrame(tick);
  if (time - lastFrame < FRAME_EVERY) return;
  lastFrame = time;
  running.forEach(scene => scene.draw(time / 1000));
};
const start = scene => {
  running.add(scene);
  if (isTicking) return;
  isTicking = true;
  requestAnimationFrame(tick);
};
/** A moment when every scene has something to show, for who wants no motion. */
const STILL = 3.4;

/** kind: "band", wide, above a story; "small", next to the name of a topic. */
export const sceneCanvas = (topic, seed, kind = 'band') => {
  const canvas = el('canvas', { class: `scene ${kind}`, 'aria-hidden': 'true' });
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const lamp = LAMP[kind];
  let board;
  let paint;
  let colors = [];

  const measure = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    board = createBoard(Math.ceil(width / lamp), Math.ceil(height / lamp));
    colors = Array.from({ length: board.columns }, (_, column) => colorAt(column / board.columns));
    paint = (SCENES[topic] || waves)(board, randomFrom(seedOf(seed)));
  };
  const draw = time => {
    if (!board) return;
    board.clear();
    paint(time);
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (let column = 0; column < board.columns; column++)
      for (let row = 0; row < board.rows; row++) {
        const index = row * board.columns + column;
        const light = board.light[index];
        if (light < 0.04) continue;
        const size = lamp * (0.4 + 0.44 * light);
        context.globalAlpha = Math.min(1, 0.16 + light * 0.9);
        context.fillStyle = board.accent[index] ? ACCENT : colors[column];
        context.fillRect((column + 0.5) * lamp - size / 2, (row + 0.5) * lamp - size / 2, size, size);
      }
  };

  const resizing = new ResizeObserver(() => {
    measure();
    draw(reducedMotion.matches ? STILL : performance.now() / 1000);
  });
  const visibility = new IntersectionObserver(entries => {
    if (!canvas.isConnected) scene.dispose();
    else if (entries.at(-1).isIntersecting && !reducedMotion.matches) start(scene);
    else running.delete(scene);
  });
  const scene = {
    canvas,
    draw,
    dispose() {
      running.delete(scene);
      resizing.disconnect();
      visibility.disconnect();
    },
  };
  resizing.observe(canvas);
  visibility.observe(canvas);
  return canvas;
};
