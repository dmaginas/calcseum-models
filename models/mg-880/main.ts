import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import { readSoundChoice, storeSoundChoice } from '../../shared/sound/sound-choice';
import { createDigitSource } from './digits';
import Mg880 from './Mg880.svelte';

let isSoundOn = readSoundChoice();

/** The Casio MG-880 from 1980. */
const calculator = mount(Mg880, {
  target: document.body,
  props: { nextDigit: createDigitSource(location.search), startsWithSound: isSoundOn },
});

const getContent = () => ({
  author: 'Dimos Maginas',
  version: '1.1.0',
  engineLine: 'Simulator',
  menu: [{ id: 'sound', text: 'Sound', checked: isSoundOn }],
});

const update = connect(getContent(), {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
  choose(id) {
    if (id === 'sound') {
      isSoundOn = !isSoundOn;
      storeSoundChoice(isSoundOn);
      calculator.turnSound(isSoundOn);
      update(getContent());
    }
  },
});
