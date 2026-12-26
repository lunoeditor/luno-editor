/**
 * The hero's night sky. Stars drift and join into constellations around the pointer, the
 * editor's own marks float among them, and a press sends out a wave. Plain canvas.
 */

interface Point {
  x: number;
  y: number;
  /** Drift in pixels per second. */
  vx: number;
  vy: number;
  /** Push from the pointer and from waves; it dies away. */
  px: number;
  py: number;
  size: number;
  phase: number;
  mark?: string;
}

const MARKS = ['B', 'I', 'U', '/', '@', '#', '¶', '“ ”', 'H1', '[ ]', '</>', '**', '—', '1.'];
const REACH = 170;

export function startSky(hero: HTMLElement, canvas: HTMLCanvasElement, toggle: HTMLButtonElement, moon: HTMLElement) {
  const context = canvas.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let stars: Point[] = [];
  let marks: Point[] = [];
  const waves: { x: number; y: number; age: number }[] = [];
  let shooting: { x: number; y: number; age: number } | undefined;
  const pointer = { x: 0, y: 0, inside: false };
  let paused = still.matches;
  let visible = true;
  let frame = 0;
  let last = 0;
  let time = 0;

  const between = (low: number, high: number) => low + Math.random() * (high - low);
  const point = (size: number, speed: number, mark?: string): Point => ({
    x: between(0, width),
    y: between(0, height),
    vx: between(-speed, speed),
    vy: between(-speed, speed / 3),
    px: 0,
    py: 0,
    size,
    phase: between(0, Math.PI * 2),
    mark,
  });

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    stars = Array.from({ length: Math.min(230, Math.round((width * height) / 4200)) }, () => point(between(0.5, 1.9), 9));
    const count = Math.min(22, Math.round(width / 60));
    marks = Array.from({ length: count }, (_, i) => {
      const mark = point(between(12, 24), 12, MARKS[i % MARKS.length]);
      // Spread along the sides first, so the headline stays easy to read.
      const side = Math.random() < 0.5 ? between(0.02, 0.22) : between(0.78, 0.98);
      mark.x = width * (width > 700 ? side : Math.random());
      return mark;
    });
    draw();
  }

  function move(p: Point, delta: number) {
    if (pointer.inside) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < REACH) {
        // Held at a ring around the pointer: pushed when closer, drawn in when farther.
        const force = (distance < 70 ? 260 : -40) * (1 - distance / REACH) * delta;
        p.px += (dx / distance) * force * 4;
        p.py += (dy / distance) * force * 4;
      }
    }
    for (const wave of waves) {
      const dx = p.x - wave.x;
      const dy = p.y - wave.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (Math.abs(distance - wave.age * 520) < 40) {
        const force = 1400 * (1 - wave.age) * delta;
        p.px += (dx / distance) * force;
        p.py += (dy / distance) * force;
      }
    }
    const damping = Math.pow(0.08, delta);
    p.px *= damping;
    p.py *= damping;
    p.x = (p.x + (p.vx + p.px) * delta + width) % width;
    p.y = (p.y + (p.vy + p.py) * delta + height) % height;
  }

  function step(delta: number) {
    time += delta;
    for (const p of stars) move(p, delta);
    for (const p of marks) move(p, delta);
    for (let i = waves.length - 1; i >= 0; i--) {
      if ((waves[i]!.age += delta) > 1) waves.splice(i, 1);
    }
    if (shooting) {
      shooting.age += delta;
      if (shooting.age > 1) shooting = undefined;
    } else if (Math.random() < delta / 4) {
      shooting = { x: between(width * 0.1, width * 0.7), y: between(0, height * 0.35), age: 0 };
    }
  }

  function draw() {
    context.clearRect(0, 0, width, height);

    // Two slow clouds of light.
    for (const [hue, speed, offset] of [['125, 90, 246', 0.11, 0], ['56, 160, 220', 0.07, 2.4]] as const) {
      const x = width * (0.5 + 0.36 * Math.sin(time * speed + offset));
      const y = height * (0.85 + 0.12 * Math.cos(time * speed * 1.7 + offset));
      glow(x, y, Math.max(width * 0.34, 260), `rgba(${hue}, 0.34)`);
    }
    if (pointer.inside) glow(pointer.x, pointer.y, REACH * 1.4, 'rgba(125, 211, 252, 0.16)');

    for (const star of stars) {
      context.globalAlpha = 0.45 + 0.45 * Math.sin(time * 1.6 + star.phase);
      context.fillStyle = '#eef0fb';
      context.beginPath();
      context.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      context.fill();
    }

    if (pointer.inside) {
      const near = stars.filter((s) => Math.hypot(s.x - pointer.x, s.y - pointer.y) < REACH);
      context.strokeStyle = '#a5c8ff';
      context.lineWidth = 1;
      for (let i = 0; i < near.length; i++) {
        const a = near[i]!;
        const fade = 1 - Math.hypot(a.x - pointer.x, a.y - pointer.y) / REACH;
        line(a.x, a.y, pointer.x, pointer.y, fade * 0.45);
        for (const b of near.slice(i + 1)) {
          if (Math.hypot(a.x - b.x, a.y - b.y) < 90) line(a.x, a.y, b.x, b.y, fade * 0.7);
        }
      }
    }

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (const mark of marks) {
      const lit = pointer.inside ? Math.max(0, 1 - Math.hypot(mark.x - pointer.x, mark.y - pointer.y) / (REACH * 1.3)) : 0;
      context.globalAlpha = 0.2 + lit * 0.75;
      context.fillStyle = lit > 0.15 ? '#fde68a' : '#b9c2ee';
      context.font = `600 ${mark.size * (1 + lit * 0.35)}px ui-monospace, Consolas, monospace`;
      context.fillText(mark.mark!, mark.x, mark.y + Math.sin(time * 0.8 + mark.phase) * 5);
    }

    context.strokeStyle = '#fde68a';
    for (const wave of waves) {
      context.globalAlpha = (1 - wave.age) * 0.5;
      context.beginPath();
      context.arc(wave.x, wave.y, wave.age * 520, 0, Math.PI * 2);
      context.stroke();
    }
    if (shooting) {
      const x = shooting.x + shooting.age * 360;
      const y = shooting.y + shooting.age * 150;
      context.strokeStyle = '#ffffff';
      line(x, y, x - 90, y - 37, Math.sin(shooting.age * Math.PI) * 0.8);
    }
    context.globalAlpha = 1;
  }

  function glow(x: number, y: number, radius: number, color: string) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.globalAlpha = 1;
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function line(x1: number, y1: number, x2: number, y2: number, alpha: number) {
    context.globalAlpha = alpha;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  function tick(now: number) {
    step(Math.min((now - last) / 1000, 0.05));
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  /** Runs only while wanted and on screen. */
  function run() {
    cancelAnimationFrame(frame);
    if (paused || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function setPaused(value: boolean) {
    paused = value;
    toggle.setAttribute('aria-pressed', String(value));
    toggle.textContent = value ? '▶ Play animation' : '❚❚ Pause animation';
    run();
  }

  function locate(event: PointerEvent) {
    const box = hero.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.inside = true;
    if (!paused) moon.style.translate = `${(width / 2 - pointer.x) / 40}px ${(height / 2 - pointer.y) / 40}px`;
  }

  hero.addEventListener('pointermove', locate);
  hero.addEventListener('pointerdown', (event) => {
    if (paused || (event.target as Element).closest('a, button, pre')) return;
    locate(event);
    waves.push({ x: pointer.x, y: pointer.y, age: 0 });
  });
  for (const type of ['pointerleave', 'pointercancel']) hero.addEventListener(type, () => (pointer.inside = false));
  toggle.addEventListener('click', () => setPaused(!paused));
  still.addEventListener('change', () => setPaused(still.matches));
  new ResizeObserver(() => {
    if (hero.clientWidth !== width || hero.clientHeight !== height) resize();
  }).observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    run();
  }).observe(hero);

  resize();
  setPaused(paused);
}
