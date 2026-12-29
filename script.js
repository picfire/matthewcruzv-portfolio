const channels = [...document.querySelectorAll('.channel')];
const sections = channels.map(channel => document.getElementById(channel.dataset.target));
const names = channels.map(channel => channel.textContent.trim());
const orbit = document.querySelector('.orbit');
const dialLabel = document.querySelector('.dial-label');
const statusText = document.getElementById('status-text');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const speed = 11; // Higher settles sooner.
let current = 0;
let target = 0; // Where the ring is heading, in steps. It keeps counting past a full turn.
let position = 0; // Where the ring is now.
let velocity = 0;
let lastFrame = 0;
let animating = false;

/** Wraps a distance so it takes the shorter way round the ring. */
function wrap(steps) {
  const count = channels.length;
  return steps - count * Math.round(steps / count);
}

function draw() {
  let nearest = 0;
  let best = 0;
  channels.forEach((channel, i) => {
    const offset = wrap(i - position);
    const near = Math.max(0, 1 - Math.abs(offset));
    channel.style.setProperty('--offset', offset.toFixed(4));
    channel.style.setProperty('--near', near.toFixed(4));
    // Fades out where the ring wraps from one end to the other.
    channel.style.opacity = Math.max(0, Math.min(1, (channels.length / 2 - Math.abs(offset) - 0.1) * 2.5)).toFixed(3);
    if (near > best) [best, nearest] = [near, i];
  });
  orbit.style.setProperty('--turn', position.toFixed(4));
  // The name shows only once its icon has arrived, so they never cross.
  dialLabel.textContent = names[nearest];
  dialLabel.style.opacity = Math.max(0, best * 10 - 9).toFixed(3);
}

/** Moves like a spring that never overshoots, so changing direction midway stays smooth. */
function step(now) {
  const seconds = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const distance = position - target;
  const push = (velocity + speed * distance) * seconds;
  const decay = Math.exp(-speed * seconds);
  velocity = (velocity - speed * push) * decay;
  position = target + (distance + push) * decay;
  animating = Math.abs(position - target) > 0.0005 || Math.abs(velocity) > 0.005;
  if (!animating) {
    position = target;
    velocity = 0;
  }
  draw();
  if (animating) requestAnimationFrame(step);
}

function select(index) {
  if (index === current) return;
  target += wrap(index - current);
  current = index;
  markCurrent();
  if (reducedMotion.matches) {
    position = target;
    draw();
  } else if (!animating) {
    animating = true;
    lastFrame = performance.now();
    requestAnimationFrame(step);
  }
}

function markCurrent() {
  channels.forEach((channel, i) => {
    channel.classList.toggle('active', i === current);
    if (i === current) channel.setAttribute('aria-current', 'true');
    else channel.removeAttribute('aria-current');
  });
  statusText.textContent = names[current];
}

function selectFromScroll() {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  const passed = sections.filter(section => section.getBoundingClientRect().top <= window.innerHeight * 0.4).length - 1;
  select(atBottom ? sections.length - 1 : Math.max(0, passed));
}

// After a click, the ring goes straight to that channel instead of stopping at each section on the way.
let jumping = 0;
function jumpUntilScrollStops() {
  clearTimeout(jumping);
  jumping = setTimeout(() => {
    jumping = 0;
    selectFromScroll();
  }, 200);
}

channels.forEach((channel, index) => {
  channel.addEventListener('click', () => {
    select(index);
    jumpUntilScrollStops();
    sections[index].scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });
  for (const type of ['mouseenter', 'focus']) {
    channel.addEventListener(type, () => { statusText.textContent = `Open "${names[index]}."`; });
  }
  for (const type of ['mouseleave', 'blur']) {
    channel.addEventListener(type, () => { statusText.textContent = names[current]; });
  }
});

let waiting = false;
function onScroll() {
  if (jumping) return jumpUntilScrollStops();
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    if (!jumping) selectFromScroll();
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
markCurrent();
draw();
selectFromScroll();

// The background shifts slightly with the mouse, to give it depth.
const scene = document.querySelector('.scene');
const canParallax = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const mouse = { x: 0, y: 0, toX: 0, toY: 0, last: 0, moving: false };

function followMouse(now) {
  const ease = 1 - Math.exp(-3.5 * Math.min(0.05, (now - mouse.last) / 1000));
  mouse.last = now;
  mouse.x += (mouse.toX - mouse.x) * ease;
  mouse.y += (mouse.toY - mouse.y) * ease;
  scene.style.setProperty('--mouse-x', mouse.x.toFixed(4));
  scene.style.setProperty('--mouse-y', mouse.y.toFixed(4));
  mouse.moving = Math.abs(mouse.toX - mouse.x) + Math.abs(mouse.toY - mouse.y) > 0.002;
  if (mouse.moving) requestAnimationFrame(followMouse);
}

function lookTowards(x, y) {
  if (!canParallax.matches) [x, y] = [0, 0];
  [mouse.toX, mouse.toY] = [x, y];
  if (mouse.moving) return;
  mouse.moving = true;
  mouse.last = performance.now();
  requestAnimationFrame(followMouse);
}

window.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse') lookTowards(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1);
}, { passive: true });
document.documentElement.addEventListener('mouseleave', () => lookTowards(0, 0));
canParallax.addEventListener('change', () => lookTowards(0, 0));

const revealObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) entry.target.classList.add('in');
  }
}, { threshold: 0.05 });
document.querySelectorAll('.reveal').forEach(section => revealObserver.observe(section));

const contactForm = document.getElementById('contact-form');
if (contactForm) {
  contactForm.addEventListener('submit', e => {
    e.preventDefault();
    const name    = document.getElementById('contact-name').value.trim();
    const email   = document.getElementById('contact-email').value.trim();
    const message = document.getElementById('contact-message').value.trim();
    const subject = encodeURIComponent(`Portfolio message from ${name}`);
    const body    = encodeURIComponent(`From: ${name} <${email}>\n\n${message}`);
    window.location.href = `mailto:mcruz85@asu.edu?subject=${subject}&body=${body}`;
  });
}
