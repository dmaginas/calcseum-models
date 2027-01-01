import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import Ti30x from './Ti30x.svelte';

/** The TI-30X Plus MathPrint of 2018. Without a kept state, its random numbers start anew for each calculator. */
const calculator = mount(Ti30x, {
  target: document.body,
  props: { randomStart: Math.floor(Math.random() * 0x7fffffff) },
});

connect({ author: 'Dimos Maginas', version: '1.0.0', engineLine: 'Simulator' }, {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
});
