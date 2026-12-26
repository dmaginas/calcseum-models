import { readdirSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Stops the build if a ROM file is in the folder of the models. No ROM may get into this repository or into the site;
 * the user supplies it.
 * @param models The folder `models`.
 */
export function noRoms(models: string): Plugin {
  return {
    name: 'calcseum-models-no-roms',
    apply: 'build',
    buildStart() {
      const roms = readdirSync(models, { recursive: true, encoding: 'utf8' }).filter((name) => /\.rom$/i.test(name));
      if (roms.length > 0) {
        throw new Error(`A ROM must not be in the folder of the models. Move it to another place: ${roms.join(', ')}`);
      }
    },
  };
}
