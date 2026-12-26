import { mount } from 'svelte';
import { connect } from '../../shared/calcseum.js';
import Hp35 from './Hp35.svelte';

/** The HP-35 from 1972. */
const calculator = mount(Hp35, { target: document.body });

connect(
  { author: 'Dimos Maginas', version: '1.0.0', engineLine: 'Simulator' },
  {
    pressKey: calculator.pressComputerKey,
    releaseKey: calculator.releaseComputerKey,
    releaseAll: calculator.releaseHeldKeys,
  },
);
