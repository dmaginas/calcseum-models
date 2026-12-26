import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import { createDigitSource } from './digits';
import Mg880 from './Mg880.svelte';

/** The Casio MG-880 from 1980. */
const calculator = mount(Mg880, { target: document.body, props: { nextDigit: createDigitSource(location.search) } });

connect({ author: 'Dimos Maginas', version: '1.0.0', engineLine: 'Simulator' }, {
  pressKey: calculator.pressComputerKey,
  releaseKey: calculator.releaseComputerKey,
  releaseAll: calculator.releaseHeldKeys,
});
