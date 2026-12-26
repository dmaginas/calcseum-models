import { connect } from '../../shared/calcseum.js';
import { Calculator } from './engine.js';

/** The keys of the computer keyboard whose names differ from the ones of the calculator. */
const names = new Map([[',', '.'], ['Enter', '='], ['Backspace', 'C'], ['Delete', 'C'], ['c', 'C']]);

const calculator = new Calculator();
const output = /** @type {HTMLOutputElement} */ (document.querySelector('output'));
const buttons = [...document.querySelectorAll('button')];
let hasComma = false;

/** What holds which button down: a pointer or a computer key. @type {Map<string, HTMLElement>} */
const held = new Map();

function draw() {
  output.textContent = hasComma ? calculator.display.replace('.', ',') : calculator.display;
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
  calculator.press(button.dataset.key ?? '');
  draw();
}

/** @param {string} source */
function release(source) {
  held.delete(source);
  draw();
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

const getContent = () => ({
  author: 'Dimos Maginas',
  version: '1.0.0',
  engineLine: 'Simulator',
  menu: [{ id: 'comma', text: 'Decimal comma', checked: hasComma }],
});

const update = connect(getContent(), {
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
    draw();
  },
  choose() {
    hasComma = !hasComma;
    draw();
    update(getContent());
  },
});
