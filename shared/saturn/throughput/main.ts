import { measure } from '../throughput.ts';

// The measurement page: one second of the loop after a warm-up, and the result in millions of GX units per second.

const result = document.querySelector('#result') as HTMLOutputElement;
const results = document.querySelector('#results') as HTMLParagraphElement;
const again = document.querySelector('#again') as HTMLButtonElement;
const all: string[] = [];

function start(): void {
  again.disabled = true;
  result.textContent = 'Measuring…';

  // Gives the browser time to show the text before the loop blocks it.
  setTimeout(() => {
    const millions = (measure(1000, () => performance.now()) / 1_000_000).toFixed(1);
    all.push(millions);
    result.textContent = `${millions} million GX units per second`;
    result.dataset.unitsPerSecond = millions;
    results.textContent = `All measurements: ${all.join(', ')}`;
    again.disabled = false;
  }, 100);
}

again.addEventListener('click', start);
start();
