import { mount } from 'svelte';
import { connect } from '../../../shared/calcseum.js';
import Display from './Display.svelte';

const display = mount(Display, { target: document.body });

connect({ author: 'Dimos Maginas', version: '1.0.0' }, { pressKey: display.show, releaseKey() {}, releaseAll() {} });
