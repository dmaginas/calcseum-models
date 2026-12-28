import { mount } from 'svelte';
import { connect, type MenuEntry } from '../../shared/calcseum.js';
import Hp35 from './Hp35.svelte';
import { type Hp35RomFile, parseRomFile } from './rom-file';

/** The HP-35 from 1972. */
const calculator = mount(Hp35, { target: document.body });

const chooseEntry = { id: 'choose-rom', text: 'Choose ROM file…', file: true };
const removeEntry = { id: 'remove-rom', text: 'Remove ROM file' };

const getContent = (engineLine: string, menu: MenuEntry[] = [chooseEntry]) =>
  ({ author: 'Dimos Maginas', version: '1.1.0', engineLine, menu });

/** Counts what the user chose, so that a file that is read slowly does not replace a later choice. */
let choices = 0;

const update = connect(getContent('Simulator'), {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
  async receiveFile(_, file) {
    const choice = ++choices;
    const { rom, problem } = await readRomFile(file);
    if (choice !== choices) {
      return;
    }

    // Calcseum keeps a file that is not valid too, so the reason is there again at the next visit, until its removal.
    calculator.start(rom);
    update(getContent(rom ? `Emulator: ${file.name}` : `Simulator: ${problem}`, [chooseEntry, removeEntry]));
  },
  choose(id) {
    if (id === removeEntry.id) {
      choices++;
      calculator.start();
      update.forgetFile();
      update(getContent('Simulator'));
    }
  },
});

/** The file stays on the device: the model neither sends nor stores it. Calcseum keeps a copy for the next visit. */
async function readRomFile(file: File): Promise<Hp35RomFile> {
  const text = await file.text().catch(() => undefined);
  return text === undefined ? { problem: `${file.name} cannot be read` } : parseRomFile(file.name, text);
}
