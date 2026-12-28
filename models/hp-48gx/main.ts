import { mount } from 'svelte';
import { connect, type MenuEntry } from '../../shared/calcseum.js';
import { readSoundChoice, storeSoundChoice } from '../../shared/sound/sound-choice';
import { formatSize } from './card-slots';
import { Hp48gxEmulator, type Hp48gxRom, parseRomFile, type RomFileResult } from './emulator';
import Hp48gx from './Hp48gx.svelte';

let isSoundOn = readSoundChoice();

/** The HP 48GX from 1993. It runs only the original program, from a ROM file that the user chooses. */
const calculator = mount(Hp48gx, { target: document.body, props: { startsWithSound: isSoundOn } });

const chooseEntry: MenuEntry = { id: 'choose-rom', text: 'Choose ROM file…', file: true };
const removeEntry: MenuEntry = { id: 'remove-rom', text: 'Remove ROM file' };
const loadEntry: MenuEntry = { id: 'load-object', text: 'Load object…', file: 'once' };
const saveEntry: MenuEntry = { id: 'save-object', text: 'Save object…' };

/** An entry of a slot. It is in the menu only while a program runs and the slot is as `needsCard` says. */
interface CardEntry {
  slot: number;
  needsCard: boolean;
  entry: MenuEntry;
  choose?: () => void;
  receiveFile?: (file: File) => Promise<void>;
}

const cardEntries = [1, 2].flatMap((slot): CardEntry[] => [
  ...Hp48gxEmulator.cardSizes(slot).map((size) => ({
    slot,
    needsCard: false,
    entry: { id: `new-card-${slot}-${size}`, text: `Slot ${slot}: New RAM card ${formatSize(size)}` },
    choose: () => updateAfter(calculator.insertNewCard(slot, size)),
  })),
  {
    slot,
    needsCard: false,
    entry: { id: `card-file-${slot}`, text: `Slot ${slot}: Card from file…`, file: 'once' },
    receiveFile: async (file) => updateAfter(await calculator.insertCardFile(slot, file)),
  },
  {
    slot,
    needsCard: true,
    entry: { id: `save-card-${slot}`, text: `Slot ${slot}: Save card…` },
    choose: () => calculator.saveCard(slot, update.saveFile),
  },
  {
    slot,
    needsCard: true,
    entry: { id: `remove-card-${slot}`, text: `Slot ${slot}: Remove card` },
    choose: () => updateAfter(calculator.removeCard(slot)),
  },
]);

const findCardEntry = (id: string) => cardEntries.find(({ entry }) => entry.id === id);

const noFile = 'No program: no ROM file chosen';

let engineLine = noFile;

/** The entries for the ROM file and the objects. Those of the slots follow from the program that runs. */
let programEntries = [chooseEntry];

const getContent = () => ({
  author: 'Dimos Maginas',
  version: '1.4.0',
  engineLine,
  menu: [
    ...programEntries,
    ...cardEntries.filter(({ slot, needsCard }) => calculator.hasCard(slot) === needsCard).map(({ entry }) => entry),
    { id: 'sound', text: 'Sound', checked: isSoundOn },
  ],
});

function showProgram(line: string, ...entries: MenuEntry[]): void {
  engineLine = line;
  programEntries = entries;
  update(getContent());
}

/** A slot that has changed has other entries. */
function updateAfter(hasChanged: boolean): void {
  if (hasChanged) {
    update(getContent());
  }
}

/** Counts what the user chose for the ROM, so that a file that is read or opened slowly does not replace a later choice. */
let choices = 0;

/**
 * A choice for the ROM ends a load or a save of an object that still waits, and the insertion of a card whose file is still
 * read, before the file of the ROM is read.
 */
function countChoice(): number {
  calculator.cancelExchange();
  return ++choices;
}

/** Runs this ROM, or none. The result is false if the user chose something else meanwhile. */
async function run(rom: Hp48gxRom | undefined, choice: number): Promise<boolean> {
  const isWanted = () => choice === choices;
  await calculator.start(rom, isWanted);
  return isWanted();
}

const update = connect(getContent(), {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
  async receiveFile(id, file) {
    if (id === loadEntry.id) {
      await calculator.loadObject(file);
      return;
    }

    const card = findCardEntry(id);
    if (card) {
      await card.receiveFile?.(file);
      return;
    }

    const choice = countChoice();
    const { rom, problem } = await readRomFile(file);
    if (choice !== choices || !(await run(rom, choice))) {
      return;
    }

    // Calcseum keeps a file that is not valid too, so the reason is there again at the next visit, until its removal.
    showProgram(
      rom ? `Emulator: ${file.name}, revision ${rom.revision}` : `No program: ${problem}`,
      chooseEntry,
      removeEntry,
      ...(rom ? [loadEntry, saveEntry] : []),
    );
  },
  async choose(id) {
    if (id === removeEntry.id) {
      const choice = countChoice();
      update.forgetFile(); // At once, so that it does not reach a file that the user chooses meanwhile.
      if (await run(undefined, choice)) {
        showProgram(noFile, chooseEntry);
      }
    } else if (id === saveEntry.id) {
      calculator.saveObject(update.saveFile);
    } else if (id === 'sound') {
      isSoundOn = !isSoundOn;
      storeSoundChoice(isSoundOn);
      calculator.turnSound(isSoundOn);
      update(getContent());
    } else {
      findCardEntry(id)?.choose?.();
    }
  },
});

/** The file stays on the device: the model neither sends nor stores it. Calcseum keeps a copy for the next visit. */
async function readRomFile(file: File): Promise<RomFileResult> {
  const bytes = await file.arrayBuffer().catch(() => undefined);
  return bytes === undefined ? { problem: `${file.name} cannot be read` } : parseRomFile(new Uint8Array(bytes), file.name);
}
