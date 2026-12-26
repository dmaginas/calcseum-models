/** The choice counts for all models of this repository, so this name does not begin with a folder (docs/guide.md, Sound). */
export const soundChoiceName = 'calcseum-models.sound';

type ChoiceStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * True unless the user turned the sound off.
 * @param getStorage The browser can refuse the storage itself, so this can throw too.
 */
export function readSoundChoice(getStorage: () => ChoiceStorage = () => localStorage): boolean {
  try {
    return getStorage().getItem(soundChoiceName) !== 'off';
  } catch {
    return true;
  }
}

export function storeSoundChoice(isSoundOn: boolean, getStorage: () => ChoiceStorage = () => localStorage): void {
  try {
    getStorage().setItem(soundChoiceName, isSoundOn ? 'on' : 'off');
  } catch {
    // The choice stays until the page is closed.
  }
}
