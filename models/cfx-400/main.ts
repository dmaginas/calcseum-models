import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import Cfx400 from './Cfx400.svelte';

/** The Casio CFX-400 from 1985. It has no sound yet. */
const watch = mount(Cfx400, { target: document.body });

connect({ author: 'Dimos Maginas', version: '1.0.0', engineLine: 'Simulator' }, {
  pressKey: watch.pressComputerKey,
  releaseKey: watch.releaseComputerKey,
  releaseAll: watch.releaseHeldKeys,
});
