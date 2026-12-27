import { mount } from 'svelte';
import { connect, type MenuEntry } from '../../shared/calcseum.js';
import { parseRomFile, type RomFileResult } from './emulator';
import Hp48gx from './Hp48gx.svelte';

/** The HP 48GX from 1993. It runs only the original program, from a ROM file that the user chooses. */
const calculator = mount(Hp48gx, { target: document.body });

const chooseEntry = { id: 'choose-rom', text: 'Choose ROM file…', file: true };
const removeEntry = { id: 'remove-rom', text: 'Remove ROM file' };

const noFile = 'No program: no ROM file chosen';

const getContent = (engineLine: string, menu: MenuEntry[] = [chooseEntry]) =>
  ({ author: 'Dimos Maginas', version: '1.0.0', engineLine, menu });

/** Counts what the user chose, so that a file that is read slowly does not replace a later choice. */
let choices = 0;

const update = connect(getContent(noFile), {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
  async receiveFile(_, file) {
    const choice = ++choices;
    const { rom, problem } = await readRomFile(file);
    if (choice !== choices) {
      return;
    }

    // Calcseum keeps a file that is not valid too, so the reason is there again after a change of the model.
    calculator.start(rom);
    update(
      rom
        ? getContent(`Emulator: ${file.name}, revision ${rom.revision}`, [chooseEntry, removeEntry])
        : getContent(`No program: ${problem}`),
    );
  },
  choose(id) {
    if (id === removeEntry.id) {
      choices++;
      calculator.start();
      update.forgetFile();
      update(getContent(noFile));
    }
  },
});

/** The file stays in the browser: nothing sends or stores it. */
async function readRomFile(file: File): Promise<RomFileResult> {
  const bytes = await file.arrayBuffer().catch(() => undefined);
  return bytes === undefined ? { problem: `${file.name} cannot be read` } : parseRomFile(new Uint8Array(bytes), file.name);
}
