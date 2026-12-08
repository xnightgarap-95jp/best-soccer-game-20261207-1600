// Harbor Kickoff — boot and frame loop. Wires input, sound, match and
// rendering together; nothing about the match lives here, only the loop.
import { VIEW_H, VIEW_W } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Match } from './match.js';
import { Renderer } from './render.js';
import { applyShot, readShotQuery } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const input = new Input(canvas);
const sounds = new SoundBank();
const match = new Match(sounds);
const renderer = new Renderer(canvas);

const shot = readShotQuery();
let frozen = false;
if (shot) {
  applyShot(match, shot.shot, shot.seed);
  frozen = true;
}

window.addEventListener('pointerdown', () => sounds.unlock(), { once: true });
window.addEventListener('keydown', () => sounds.unlock(), { once: true });

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  if (!frozen) {
    match.update(dt, input);
  }
  renderer.draw(match);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
