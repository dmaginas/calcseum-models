import { connect } from '../../shared/calcseum.js';
import { KeyQueue, RefusedError } from './key-queue.js';

/** The keys of the computer keyboard whose names differ from the ones of the calculator. */
const names = new Map([[',', '.'], ['Enter', '='], ['Backspace', 'C'], ['Delete', 'C'], ['c', 'C']]);

/** After this time, a request counts as lost. */
const longestWait = 10_000;

const output = /** @type {HTMLOutputElement} */ (document.querySelector('output'));
const buttons = [...document.querySelectorAll('button')];

const queue = new KeyQueue(
  async (request) => {
    // Relative to the page, so the engine is beside it on each server.
    const response = await fetch('engine.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(longestWait),
    });
    if (response.status === 400) {
      throw new RefusedError();
    }

    if (!response.ok) {
      throw new Error(`The server answered with status ${response.status}.`);
    }

    return response.json();
  },
  (display, isWaiting) => {
    output.textContent = display ?? output.textContent;
    output.ariaBusy = String(isWaiting);
  },
);

/** What holds which button down: a pointer or a computer key. @type {Map<string, HTMLElement>} */
const held = new Map();

function drawButtons() {
  for (const button of buttons) {
    button.classList.toggle('down', [...held.values()].includes(button));
  }
}

/**
 * @param {string} source
 * @param {HTMLElement} button
 */
function press(source, button) {
  held.set(source, button);
  drawButtons();
  queue.press(button.dataset.key ?? '');
}

/** @param {string} source */
function release(source) {
  held.delete(source);
  drawButtons();
}

for (const button of buttons) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      press(`pointer ${event.pointerId}`, button);
    }
  });
}

window.addEventListener('pointerup', (event) => release(`pointer ${event.pointerId}`));
window.addEventListener('pointercancel', (event) => release(`pointer ${event.pointerId}`));

connect(
  { author: 'Dimos Maginas', version: '1.0.0', engineLine: 'PHP on the server' },
  {
    pressKey({ key, code, repeat, ctrlKey, altKey, metaKey }) {
      const name = names.get(key) ?? key;
      const button = buttons.find((button) => button.dataset.key === name);
      if (button && !repeat && !ctrlKey && !altKey && !metaKey) {
        press(`key ${code}`, button);
      }
    },
    releaseKey({ code }) {
      release(`key ${code}`);
    },
    releaseAll() {
      held.clear();
      drawButtons();
    },
  },
);
