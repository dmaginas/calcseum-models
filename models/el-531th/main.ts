import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import El531th from './El531th.svelte';

/** The Sharp EL-531TH, a scientific school calculator of the 2010s. */
const calculator = mount(El531th, {
  target: document.body,
  props: { nextRandomNumber: (count: number) => Math.floor(Math.random() * count) },
});

connect({ author: 'Dimos Maginas', version: '1.0.0', engineLine: 'Simulator' }, {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
});
