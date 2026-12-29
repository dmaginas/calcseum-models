# Write a calculator for the web version of Calcseum

This guide leads you from an empty folder to a calculator that stands in the showcase of [Calcseum](https://github.com/dmaginas/Calcseum). Your calculator is a web page of its own. Calcseum shows this page in a frame, passes on the computer keyboard, and shows your entries in its menu. You choose the language and the libraries of the page; Calcseum only exchanges a few messages with it.

The guide contains the whole source of a small calculator with the name "Example". Build it first, then change it into your own.

- [Try the example](#try-the-example)
- [The example](#the-example)
- [The messages](#the-messages)
- [A file of the user](#a-file-of-the-user)
- [A file for the user](#a-file-for-the-user)
- [Sound](#sound)
- [What the page has to do](#what-the-page-has-to-do)
- [What the server has to do](#what-the-server-has-to-do)
- [An engine on the server](#an-engine-on-the-server)
- [How a model gets into Calcseum](#how-a-model-gets-into-calcseum)
- [When the model does not appear](#when-the-model-does-not-appear)

## Try the example

You need [Node.js](https://nodejs.org) 24 or newer, Git, and a current browser.

**1. Your files.** Create an empty folder with these files. Their texts are in the section [The example](#the-example).

```text
my-models
├── models
│   └── example
│       ├── engine.js
│       ├── example.js
│       └── index.html
└── shared
    └── calcseum.js
```

**2. Your server.** Run one of these commands in the folder `my-models`. Any other simple web server works too.

```sh
npx http-server -a localhost -p 8080 -c-1
php -S localhost:8080
```

`http://localhost:8080/models/example/` now shows the calculator alone. It works there with the mouse and the keyboard, but it fills the whole window.

**3. Calcseum.** Get it into another folder:

```sh
git clone https://github.com/dmaginas/Calcseum.git
cd Calcseum/web
npm ci
```

Put your model into the list `Calcseum/web/public/models.json`:

```json
{
  "ownServers": [],
  "models": [
    {
      "name": "Example",
      "year": "2026",
      "author": "Your name",
      "url": "http://localhost:8080/models/example/",
      "width": 300,
      "height": 400,
      "startHeight": 500
    }
  ]
}
```

Then start Calcseum and open the address that the command shows, for example `http://localhost:5173/`:

```sh
npm run dev
```

In `models/example/example.js`, put your own name as `author`. Choose "Example" in the menu. Calcseum asks first, because the model comes from another server. Try `12 + 3 =` with the mouse and with the computer keyboard, and the entry "Decimal comma" in the menu.

Addresses with `http` work only for `localhost` and `127.0.0.1`, and only while Calcseum itself runs there. For all others, `https` is necessary.

## The example

An invented calculator with the four basic operations. It calculates in the order of the keys. The display has at most 10 digits, and a result has at most 8 of them after the decimal sign. A result that is too large and a division by zero show `Error`, and only C clears it.

### The messages with Calcseum

This file is the side of the model for all messages. You can use it unchanged in your own model.

**File `shared/calcseum.js`**

```js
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
```

### The page

**File `models/example/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Example</title>
    <style>
      /* The frame has the proportions of the list, here 300 × 400. All measures depend on its width: 1vw is 3 units. */
      body {
        margin: 0;
      }

      /* Not the body: its background would fill the whole frame, also outside of the round corners. */
      .case {
        box-sizing: border-box;
        display: grid;
        grid-template-rows: 20vw 1fr;
        gap: 6vw;
        height: 100vh;
        padding: 6vw;
        border-radius: 7vw;
        background: #3c5a73;
        font: 7vw sans-serif;
        user-select: none;
        -webkit-user-select: none;
      }

      output {
        overflow: hidden;
        padding: 0 4vw;
        border-radius: 2vw;
        background: #c5d0b8;
        color: #1d2420;
        font: 11vw/20vw monospace;
        text-align: right;
      }

      main {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 3vw;
      }

      button {
        padding: 0;
        border: 0;
        border-radius: 2vw;
        background: #f4f1ea;
        color: #22252a;
        font: inherit;
        touch-action: manipulation; /* Two quick taps do not zoom. */
      }

      [data-key='C'] {
        grid-column: span 4;
        background: #d9694a;
        color: #fff;
      }

      .down {
        filter: brightness(75%);
      }
    </style>
    <script type="module" src="./example.js"></script>
  </head>
  <body>
    <div class="case">
      <output>0</output>
      <main>
        <button data-key="7">7</button>
        <button data-key="8">8</button>
        <button data-key="9">9</button>
        <button data-key="/">÷</button>
        <button data-key="4">4</button>
        <button data-key="5">5</button>
        <button data-key="6">6</button>
        <button data-key="*">×</button>
        <button data-key="1">1</button>
        <button data-key="2">2</button>
        <button data-key="3">3</button>
        <button data-key="-">−</button>
        <button data-key="0">0</button>
        <button data-key=".">.</button>
        <button data-key="=">=</button>
        <button data-key="+">+</button>
        <button data-key="C">C</button>
      </main>
    </div>
  </body>
</html>
```

### The engine

The engine knows nothing of the page, so it can be tested without a browser.

**File `models/example/engine.js`**

```js
const digits = 10;

/** From here on, the rounded number has too many digits. */
const limit = 10 ** digits - 0.5;

/** The engine: an invented calculator that calculates in the order of the keys. It knows nothing of the page. */
export class Calculator {
  /** The number that is being typed. Empty after an operation or a result. */
  #entry = '';

  /** The result so far. */
  #left = 0;

  /** The operation that waits for its second number. */
  #operation = '';

  #hasError = false;

  /** With a point as decimal sign. */
  get display() {
    return this.#hasError ? 'Error' : this.#entry || format(this.#left);
  }

  /** @param {string} key 0 to 9, ".", "+", "-", "*", "/", "=", or "C" */
  press(key) {
    if (key === 'C') {
      this.#entry = '';
      this.#left = 0;
      this.#operation = '';
      this.#hasError = false;
    } else if (this.#hasError) {
      // Only C works.
    } else if (key === '.') {
      this.#entry = this.#entry.includes('.') ? this.#entry : `${this.#entry || '0'}.`;
    } else if (/^\d$/.test(key)) {
      if (this.#entry.replace('.', '').length < digits) {
        this.#entry = this.#entry === '0' ? key : this.#entry + key;
      }
    } else {
      this.#calculate();
      this.#operation = key === '=' ? '' : key;
    }
  }

  #calculate() {
    if (this.#entry) {
      this.#left = calculate(this.#left, this.#operation, Number(this.#entry));
      this.#entry = '';
      this.#hasError = !(Math.abs(this.#left) < limit); // Also after a division by zero.
    }
  }
}

/**
 * @param {number} left
 * @param {string} operation
 * @param {number} right
 */
function calculate(left, operation, right) {
  switch (operation) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/': return left / right;
    default: return right;
  }
}

/**
 * At most 10 digits, and at most 8 of them after the decimal sign.
 * @param {number} value
 */
function format(value) {
  const whole = Math.trunc(Math.abs(value)).toString().length;
  const text = value.toFixed(Math.min(digits - whole, 8));
  const short = text.includes('.') ? text.replace(/\.?0+$/, '') : text;
  return short === '-0' ? '0' : short;
}
```

### The connection between them

**File `models/example/example.js`**

```js
import { connect } from '../../shared/calcseum.js';
import { Calculator } from './engine.js';

/** The keys of the computer keyboard whose names differ from the ones of the calculator. */
const names = new Map([[',', '.'], ['Enter', '='], ['Backspace', 'C'], ['Delete', 'C'], ['c', 'C']]);

const calculator = new Calculator();
const output = /** @type {HTMLOutputElement} */ (document.querySelector('output'));
const buttons = [...document.querySelectorAll('button')];
let hasComma = false;

/** What holds which button down: a pointer or a computer key. @type {Map<string, HTMLElement>} */
const held = new Map();

function draw() {
  output.textContent = hasComma ? calculator.display.replace('.', ',') : calculator.display;
  for (const button of buttons) {
    button.classList.toggle('down', [...held.values()].includes(button));
  }
}

/**
 * @param {string} source
 * @param {HTMLElement} button
 */
function press(source, button) {
  held.set(source, button);
  calculator.press(button.dataset.key ?? '');
  draw();
}

/** @param {string} source */
function release(source) {
  held.delete(source);
  draw();
}

for (const button of buttons) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      press(`pointer ${event.pointerId}`, button);
    }
  });
}

window.addEventListener('pointerup', (event) => release(`pointer ${event.pointerId}`));
window.addEventListener('pointercancel', (event) => release(`pointer ${event.pointerId}`));

const getContent = () => ({
  author: 'Dimos Maginas',
  version: '1.0.0',
  engineLine: 'Simulator',
  menu: [{ id: 'comma', text: 'Decimal comma', checked: hasComma }],
});

const update = connect(getContent(), {
  pressKey({ key, code, repeat, ctrlKey, altKey, metaKey }) {
    const name = names.get(key) ?? key;
    const button = buttons.find((button) => button.dataset.key === name);
    if (button && !repeat && !ctrlKey && !altKey && !metaKey) {
      press(`key ${code}`, button);
    }
  },
  releaseKey({ code }) {
    release(`key ${code}`);
  },
  releaseAll() {
    held.clear();
    draw();
  },
  choose() {
    hasComma = !hasComma;
    draw();
    update(getContent());
  },
});
```

## The messages

You need this section only if you do not use `shared/calcseum.js`. Both sides send messages with `postMessage`. Each message is an object with `calcseum: 1`, the version, and a `type`:

```js
{
  calcseum: 1, type: 'ready', author: 'Your name', version: '1.0.0',
  engineLine: 'Simulator', menu: [{ id: 'comma', text: 'Decimal comma', checked: false }],
}
```

| `type` | Direction | Further content | Meaning |
|---|---|---|---|
| `start` | Calcseum to model | none | The page has loaded. Take the origin of Calcseum from this message, and answer with `ready`. It comes again every half second until you answer, and after your page has loaded again |
| `keydown` | Calcseum to model | `key`, `code`, `repeat`, `shiftKey`, `ctrlKey`, `altKey`, `metaKey` | A key of the computer keyboard goes down, or the system repeats it. The values are those of the `KeyboardEvent` |
| `keyup` | Calcseum to model | the same | A key goes up |
| `release` | Calcseum to model | none | All held keys go up, because Calcseum will not hear of it: the menu opens, or the window loses the focus |
| `choose` | Calcseum to model | `id` | The user chose this entry of your menu. It does not come for an entry with `file: true` or `file: 'once'` |
| `file` | Calcseum to model | `id`, `file` | The user selected a file with this entry of your menu. `file` is a `File` object. The file of an entry with `file: true` comes again after each `ready`, the one of an entry with `file: 'once'` comes one time |
| `ready` | model to Calcseum | `author`, `version`, `engineLine`, `menu` | The answer to `start`. Only now the calculator becomes visible. `author` and `version` are required |
| `update` | model to Calcseum | `engineLine`, `menu` | Line or menu have changed. Send always both; what is missing disappears. `author` and `version` stay as `ready` named them |
| `forget` | model to Calcseum | none | You no longer need the kept file. Calcseum forgets it, so it does not come again |
| `save` | model to Calcseum | `file` | Your answer to `choose`: the browser saves this `File` object as a download. See [A file for the user](#a-file-for-the-user) |

- `author` and `version` are **required** in `ready`, both as text and not empty. The label below the calculator shows them. Without one of them, Calcseum does not show your model, but the message "could not be loaded". `author` is you, and not the manufacturer of the real calculator. Choose the form of `version` yourself, for example `1.0.0`, and raise it with each change of your model.
- The label also shows the address of your page. Calcseum takes it from its list, so you do not send it.
- `engineLine` is the grey line in the menu that says what calculates, for example `Simulator`. You can leave it out.
- `menu` is a list of entries with `id` and `text`, both not empty. An `id` may occur only once. With `checked`, the entry has a check mark while it is `true`. Calcseum does not change it by itself: send `update` after the choice. With `file: true` or `file: 'once'`, the entry opens the file selection, see [A file of the user](#a-file-of-the-user); only exactly these two values count. You can leave out `menu`.
- Calcseum leaves out other faulty parts without a message.
- Ignore each `type` that you do not know. Later versions of Calcseum can send more.
- **Check the sender.** Accept a message only if its `source` is `window.parent`, and after the first `start` only from the same `origin`. Send your answers only to this origin. Calcseum also accepts messages only from your frame and only from the origin in its list. Your page cannot know whether the first `start` really comes from Calcseum, so the server has to say who may show it in a frame, see [What the server has to do](#what-the-server-has-to-do).

## A file of the user

A model can ask for a file, for example with data that you may not supply yourself. Your page cannot open the file selection from the menu, because the browser allows that only after a click into your page. So Calcseum opens it: mark the entry in the menu with `file: true`. With `shared/calcseum.js`, it looks like this. `readNumbers` stands for your own code, which gives `undefined` for a file that is not valid:

```js
const getContent = (engineLine) => ({
  author: 'Your name',
  version: '1.0.0',
  engineLine,
  menu: [{ id: 'open', text: 'Open file …', file: true }, { id: 'remove', text: 'Remove file' }],
});

const update = connect(getContent('No file'), {
  // … the keys, as in the example
  async receiveFile(id, file) {
    const text = await file.text().catch(() => undefined);
    const numbers = text === undefined ? undefined : readNumbers(text);
    update(getContent(numbers ? `File: ${file.name}` : `${file.name} is not valid`));
  },
  choose(id) {
    if (id === 'remove') {
      update.forgetFile();
      update(getContent('No file'));
    }
  },
});
```

- **You get the file, not the choice.** After the selection, the message `file` comes with the `id` of the entry. `choose` does not come for this entry. If the user cancels, you hear nothing.
- **You decide whether the file is valid.** Calcseum does not look into it and does not limit the type or the size. Tell the user in your display or in `engineLine` if you cannot use it. Reading can fail too, for example if the file was deleted, so catch the error.
- **The file comes again after each `ready`.** Your page is loaded anew when the user returns to your model. Calcseum then passes the last file again, with its content at the selection, and without a question. So do not store it yourself.
- **Say when you no longer need it.** `forgetFile()` sends the message `forget`. After that, the file does not come again until the user selects one. The message names no file: it always concerns the last one that the user selected with `file: true`. So call it when the user removes the file, and not because a file is invalid. Else a slow check of one file could drop a newer one that the user selected meanwhile.
- **Calcseum keeps one file for each model,** in the memory until its page is closed or loaded again. For a model of the owner of the site, the browser also keeps a copy on the device, so the file comes again at the next visit, also one that is not valid. So offer an entry that removes the file as soon as the user selected one, valid or not. Calcseum sends the file to no server and gives it to no other model.
- **Tell the user if the file leaves the browser.** Calcseum does not ask before it passes the file to you. If your page sends the file or a part of it to a server, the user has to know it before the selection: say so in the `text` of the entry, for example `Open file (sent to example.org) …`.

### A file for once

Some files are needed only at the moment, for example one whose content goes into the memory of the calculator. Mark such an entry with `file: 'once'`. The file comes to `receiveFile` with the `id` of its entry, like the other one:

```js
menu: [
  { id: 'open', text: 'Open file …', file: true },
  { id: 'load', text: 'Load numbers …', file: 'once' },
]
```

```js
async receiveFile(id, file) {
  if (id === 'load') {
    await loadNumbers(file); // Your own code. Reading can fail here too.
  } else {
    // … the kept file, as above
  }
},
```

- **It comes one time.** Calcseum does not keep it: it comes neither after a further `ready` nor at a later visit.
- **The kept file stays.** A file for once does not replace the one of an entry with `file: true`, and `forgetFile()` deletes only the kept one.
- **An older Calcseum** does not know `'once'`. It treats the entry as one without a file: no file selection opens, and you get `choose` with its `id`. You can then say in `engineLine` that the entry does not work there.

## A file for the user

Your page cannot start a download, because the frame does not allow it. Calcseum does it for you: answer the choice of an entry with `saveFile(file)`, which sends the message `save`. The browser then saves the file with the name and the content that you gave it:

```js
const update = connect(
  { author: 'Your name', version: '1.0.0', menu: [{ id: 'save', text: 'Save numbers …' }] },
  {
    // … the keys, as in the example
    choose(id) {
      if (id === 'save') {
        update.saveFile(new File(['1 2 3'], 'numbers.txt'));
      }
    },
  },
);
```

- **Only after a choice.** Calcseum accepts one file for each choice of an entry without a file selection, at most 5 seconds after it. It ignores each other one, also after the user has left your model. So get the file ready before you offer the entry, or create it quickly.
- **It needs a name.** Calcseum ignores a message without a `File` object or with a blank name. The choice still counts, so a correct file can follow within the 5 seconds.
- **The type does not matter.** The browser saves each file and does not show it, also an HTML file. The browser chooses the folder, and it can change the name, for example if a file with this name exists.
- **You get no answer.** Calcseum does not report whether the file was saved.
- **An older Calcseum** does not know `save` and ignores it, so nothing happens after the choice.

## Sound

Your page plays its sound itself, for example with the [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API). There is no message for it. The Casio MG-880, the HP 48GX, and the Casio CFX-400 show it: [sound-output.ts](../shared/sound/sound-output.ts) plays their tones, and [sound-choice.ts](../shared/sound/sound-choice.ts) reads and stores the choice of the user. Calculate your tones, and do not use a recording of an original.

- **A browser allows sound only after an action of the user.** The frame has `allow="autoplay"`, so in Chrome and Edge a click or a key in the page of Calcseum counts too. Create the `AudioContext` at the first tone, and not when your page loads.
- **A touch counts only when the finger goes up.** If you start a tone when the finger goes down, the context can stay `suspended`, and the browser does not try again by itself. So call `resume()` again at each `pointerup` and at each key while the state is not `running`.
- **If the tone comes later than the key, open the output before it.** The program of the HP 48GX makes its tone some time after the key, often when the finger is up again. Then no action of the user runs, and a phone can refuse the sound. So create the `AudioContext` and call `resume()` when the key goes down, and call `resume()` again when it goes up, although there is no tone yet. Do neither while the user has turned the sound off.
- **If a tone comes without a key, open the output at each action before it.** The alarm of the Casio CFX-400 begins minutes or hours after the last key, see [watch-sound.ts](../models/cfx-400/watch-sound.ts). So call `resume()` at each click, touch, and key on your calculator, also if it starts no tone. The browser can still refuse the sound, for example when nobody has touched the page since it was loaded. Then do not let a long tone wait: its beginning would be heard too late. Take it back, and when the state becomes `running`, play only the rest that is left at that moment.
- **Work without sound.** `AudioContext` can be missing, its constructor can throw, and `resume()` can fail or never answer. Your calculator then goes on silently, without a message.
- **Be silent while the page is hidden.** At `visibilitychange`, end the tone if `document.hidden` is `true`.
- **An iPhone that is set to silent stays silent.** Safari does that by default. Leave it so.
- **Offer the entry `Sound` in your menu,** with a check mark that shows its state:

```js
menu: [{ id: 'sound', text: 'Sound', checked: isSoundOn }]
```

**The choice counts for all models of this repository.** It is in `localStorage` under the name `calcseum-models.sound`, with the value `on` or `off`. Read it when your page starts. If it is missing, has another value, or cannot be read, the sound is on. Store it when the user chooses the entry, and end the current tone at once if the sound is now off. If the browser refuses to store it, keep the choice until your page is closed. A model on a server of its own cannot read this name; it stores its own choice.

## What the page has to do

- **Answer in time.** Calcseum waits 10 seconds from the choice until `ready`. After that it shows a message in the place of your calculator. Until `ready`, your page is hidden, so do not wait for an animation.
- **Fill the window.** The frame has the proportions of `width` and `height` in the list, and it is as large as the showcase allows, but not higher than `startHeight` in CSS pixels. Your drawing has to grow and shrink with it, for example as SVG or with the unit `vw`. Phones show it about 340 pixels wide.
- **Leave the background free.** What you do not paint stays transparent, and the showcase is behind it. A background of `body` fills the whole frame. Do not set a dark `color-scheme`, or the browser paints the background.
- **Hear the keyboard twice.** While the page of Calcseum has the focus, the keys come as messages. After a click into the frame, the browser gives them directly to your page. A key never comes both ways. At `blur` of your window, all held keys go up.
- **Count a held key once.** Ignore `keydown` with `repeat`.
- **Say if a file leaves the browser.** If your page sends a file of the user to a server, the entry in the menu says so, see [A file of the user](#a-file-of-the-user).
- **Do not leave your address.** If the frame shows a page of another origin, Calcseum ignores its messages.

The frame has `sandbox="allow-scripts allow-same-origin"` and `allow="autoplay"`. Your page can run scripts, use its own storage, and play [sound](#sound). It cannot read or navigate the page of Calcseum, open windows, submit forms, start downloads, or show `alert`. For a download, there is [a message](#a-file-for-the-user).

**Storage:** all models on `calcseum-models.emaginasion.com` have the same origin, so they share one `localStorage` and one IndexedDB: each can read and change what the others store. Begin each name in `localStorage` and each name of a database with the name of your folder, for example `example.high-score`, and store nothing secret. The only exception is `calcseum-models.sound`, the common choice for the [sound](#sound). The Casio MG-880 keeps its high score this way, see [high-score.ts](../models/mg-880/high-score.ts). The HP 48GX keeps its whole memory in a database `hp-48gx`, see [state-store.ts](../models/hp-48gx/state-store.ts). Do not read or set cookies either: a cookie for the domain `emaginasion.com` would reach the main site. A browser can also refuse the storage, above all for a page of another website in a frame. Each access can then throw an exception; your calculator has to work without it.

## What the server has to do

- **HTTPS** with a valid certificate.
- **Another origin than Calcseum.** Calcseum leaves out models of its own origin, because the sandbox would not protect it from them.
- **Allow the frame.** The server must not send `X-Frame-Options`, and if it sends `Content-Security-Policy`, then with both addresses of the site: `frame-ancestors https://emaginasion.com https://www.emaginasion.com`. To try your model on your own computer, add the address of your local Calcseum, for example `http://localhost:5173`. For Apache, [server/.htaccess](../server/.htaccess) shows it.
- **No redirect to another origin.** The origin in the list has to be the one that answers in the end.
- **Files `*.js` as JavaScript.** All usual servers do so.

## An engine on the server

The engine can also run on your server, in any language. The folder [models/php-example](../models/php-example) shows it with plain PHP, without a framework:

| File | Content |
|---|---|
| `engine.php` | The engine and its address. It gets `{ "state": …, "keys": ["1", "2"] }` and answers with `{ "state": …, "display": "12" }` |
| `key-queue.js` | Sends the keys, so that none is lost and none overtakes another |
| `php-example.js`, `index.html` | The page |

Try it in a clone of this repository with `php -S localhost:8080` and the address `http://localhost:8080/models/php-example/`. It needs PHP 8.1 or newer.

- **The answer comes late.** The page sends one request at a time. Keys that are pressed meanwhile wait and go together with the next one. The display is pale as long as keys wait.
- **The answer gets lost.** The page sends the same keys again after a second. That is harmless, because the server stores nothing: the state comes with each request and goes back with the answer. So you need no session and no cookie. Browsers often refuse cookies in a frame of another website.
- **Somebody else sends a request.** The address is public. Check the state and the keys, limit the size, and answer with status 400 if something is wrong. The page then does not repeat the request.
- **The user should know it.** The server sees each key. Say so in `engineLine`, as the example does with `PHP on the server`.

### With Laravel

This section describes the differences; the repository has no Laravel project, and nobody has tried one with Calcseum yet.

- Put the page into a view with a route in `routes/web.php`, and the engine as a class of its own into `app`, with a controller for the request.
- Give the address of the engine a route in `routes/api.php` (`php artisan install:api` creates the file). Routes in `routes/web.php` demand a CSRF token, which needs the session cookie, and the browser can refuse it in the frame. You would see status 419.
- Read the request with `json_decode($request->getContent(), true)`. Laravel changes empty texts in `$request->input()` to `null`, and the state of the example contains empty texts.
- `$request->validate()` answers with status 422 and not 400. Treat both in the page as refused.
- If your routes have a limit (`throttle`), it has to allow quick typing. The page treats status 429 like a lost answer and tries again.
- `X-Frame-Options` often comes from the configuration of the web server and not from Laravel. Remove it there, and send `Content-Security-Policy` as the section above says.

## How a model gets into Calcseum

There are two ways. In both, the owner of Calcseum decides, and enters the model by hand into the list `models.json` of the site. There is no registration.

1. **A pull request in this repository.** Your model gets a folder in `models` and is served from `calcseum-models.emaginasion.com`. [CONTRIBUTING.md](../CONTRIBUTING.md) has the conditions. The site has no database and stores nothing for a model.
2. **Your own server.** Your code stays with you. Open an [issue](https://github.com/dmaginas/calcseum-models/issues) with the entry for the list and a link to the source. Before Calcseum loads your model for the first time, it names your server to the user and asks.

### The entry in the list

| Name | Content |
|---|---|
| `name` | The name in the menu and on the label. No other model may have it, also not in upper or lower case |
| `year` | The year or decade on the label, as text: `"1974"` or `"1970s"` |
| `author` | The menu shows it as "by …". Can be left out. The label shows the author that your page reports |
| `url` | The complete address of the page. The label shows it |
| `width`, `height` | The proportions of the calculator, as numbers above 0 |
| `startHeight` | The largest height in CSS pixels |

Calcseum leaves out a faulty entry without a message. `ownServers`, beside `models`, lists the servers of the owner, for which Calcseum does not ask.

### The rules for the admission

- The code and the drawing are your own work, or their licence allows this use and you name it.
- No ROM, firmware, scan, photo, or manual, no code of an emulator of others, and no logo of a manufacturer.
- A model of a real calculator behaves like it, and you can name the sources: the manual, or measurements on the device.
- No advertising, no tracking, and nothing from a third server.
- If the page sends to a server what the user enters, it says so. If it sends a file of the user, the entry in the menu says so before the selection.
- It works with mouse, touch, and keyboard, also in a window of 360 × 640 pixels.

The owner can remove a model from the list at any time, for example if it no longer answers or has changed.

## When the model does not appear

| What you see | What helps |
|---|---|
| It is missing in the menu | The entry is faulty: a name is taken, `year` is a number and not a text, a measure is missing, or the address has `http` or the origin of Calcseum. A comma too many makes the whole list unreadable |
| The message "could not be loaded" after 10 seconds, and the console names `X-Frame-Options` or `frame-ancestors` | The server forbids the frame, see [What the server has to do](#what-the-server-has-to-do) |
| The same message at once | The page sends `ready` without `author` or without `version`, or one of them is empty or no text |
| The same message after 10 seconds without such a hint | The page does not send `ready`. Open its address alone and look for errors in the console. A redirect to another origin has the same effect |
| The model appears, but the keyboard works only after a click on it | The page ignores the messages `keydown` and `keyup` |
| A key counts twice | The page reacts to `keydown` and also to the `click` of a button that has the focus. Prevent the default of the key, as the example does |
| The model is cut off | The page does not adapt to the size of its window, or its proportions are not those of the list |
