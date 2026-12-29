import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import { readSoundChoice, storeSoundChoice } from '../../shared/sound/sound-choice';
import Cfx400 from './Cfx400.svelte';

let isSoundOn = readSoundChoice();

/** The Casio CFX-400 from 1985. */
const watch = mount(Cfx400, { target: document.body, props: { startsWithSound: isSoundOn } });

const getContent = () => ({
  author: 'Dimos Maginas',
  version: '1.1.0',
  engineLine: 'Simulator',
  menu: [{ id: 'sound', text: 'Sound', checked: isSoundOn }],
});

const update = connect(getContent(), {
  pressKey: watch.pressComputerKey,
  releaseKey: watch.releaseComputerKey,
  releaseAll: watch.releaseHeldKeys,
  choose(id) {
    if (id === 'sound') {
      isSoundOn = !isSoundOn;
      storeSoundChoice(isSoundOn);
      watch.turnSound(isSoundOn);
      update(getContent());
    }
  },
});
