// The side of the model in the exchange of messages with Calcseum. You may copy this file for a model of your own.

const version = 1;

/**
 * A key of the computer keyboard, with the meaning that these names have in a KeyboardEvent.
 * @typedef {{ key: string, code: string, repeat: boolean,
 *   shiftKey: boolean, ctrlKey: boolean, altKey: boolean, metaKey: boolean }} Key
 */

/**
 * What the model says about itself: its author and its version for the label, the grey line in the menu, and its own
 * entries. Without an author or a version, Calcseum does not show the model. An entry with `file: true` opens the file
 * selection, and Calcseum keeps the file. With `file: 'once'`, the file comes one time, and Calcseum does not keep it.
 * @typedef {{ id: string, text: string, checked?: boolean, file?: boolean | 'once' }} MenuEntry
 * @typedef {{ author: string, version: string, engineLine?: string, menu?: MenuEntry[] }} Content
 */

/**
 * What the model does when it hears from Calcseum. `receiveFile` gets the id of the entry and the file that the user
 * selected. The same file comes again when the user returns to the model, unless it was one for once.
 * @typedef {{ pressKey: (key: Key) => void, releaseKey: (key: Key) => void,
 *   releaseAll: () => void, choose?: (id: string) => void, receiveFile?: (id: string, file: File) => void }} Actions
 */

/**
 * Connects the model with Calcseum. Call it when the model can be used, at the latest a few seconds after the start.
 * @param {Content} content
 * @param {Actions} actions
 * @returns {((content: Content) => void) & { forgetFile: () => void, saveFile: (file: File) => void }} Call it with the
 *   whole content when the line or the entries have changed. Call its `forgetFile` when the model no longer needs the kept
 *   file, so that it does not come again. Call its `saveFile` in answer to `choose`, at most 5 seconds after it, so that
 *   the browser saves the file as a download.
 */
export function connect(content, actions) {
  /** @type {string | undefined} The origin of Calcseum. Known since the message "start". */
  let app;

  /**
   * @param {'ready' | 'update' | 'forget' | 'save'} type
   * @param {Content | { file: File }} [more]
   */
  function send(type, more) {
    if (app) {
      window.parent.postMessage({ calcseum: version, type, ...more }, app);
    }
  }

  window.addEventListener('message', ({ source, origin, data }) => {
    const isFromApp = source === window.parent && origin !== 'null' && (!app || origin === app);
    if (!isFromApp || data?.calcseum !== version) {
      return;
    }

    if (data.type === 'start') {
      app = origin;
      send('ready', content);
    } else if (app) {
      receive(data);
    }
  });

  /** @param {{ type: string, id: string, file: File } & Key} message */
  function receive(message) {
    switch (message.type) {
      case 'keydown':
        actions.pressKey(message);
        break;
      case 'keyup':
        actions.releaseKey(message);
        break;
      case 'release':
        actions.releaseAll();
        break;
      case 'choose':
        actions.choose?.(message.id);
        break;
      case 'file':
        actions.receiveFile?.(message.id, message.file);
        break;
      // Later versions of Calcseum can send further types.
    }
  }

  // After a click into the frame, the browser gives the keys directly to the model, and not to Calcseum.
  window.addEventListener('keydown', (event) => {
    if (isCalculatorKey(event)) {
      event.preventDefault();
    }

    actions.pressKey(event);
  });
  window.addEventListener('keyup', (event) => actions.releaseKey(event));
  window.addEventListener('blur', () => actions.releaseAll());

  /** @param {Content} changed */
  function update(changed) {
    content = changed;
    send('update', content);
  }

  return Object.assign(update, {
    forgetFile: () => send('forget'),
    /** @param {File} file */
    saveFile: (file) => send('save', { file }),
  });
}

/**
 * The browser shall not react to these keys: "/" would open the search of Firefox. Calcseum does the same.
 * @param {Key} key
 */
function isCalculatorKey({ key, ctrlKey, altKey, metaKey }) {
  const isOne = [...key].length === 1 || ['Enter', 'Backspace', 'Delete'].includes(key);
  return isOne && !ctrlKey && !altKey && !metaKey;
}
