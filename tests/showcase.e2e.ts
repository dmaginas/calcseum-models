import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { guideList } from './guide.ts';
import { guidePort, modelsPort } from './ports.ts';

/** The examples in the real showcase of Calcseum. */
const measures = { year: '2026', width: 300, height: 400, startHeight: 500 };
const models = `http://127.0.0.1:${modelsPort}`;
const example = { ...measures, name: 'Example', url: `${models}/example/` };
const phpExample = { ...measures, name: 'PHP example', url: `${models}/php-example/` };

const frame = (page: Page) => page.frameLocator('iframe');
const display = (page: Page) => frame(page).locator('output');
const key = (page: Page, name: string) => frame(page).locator(`[data-key="${name}"]`);

async function open(page: Page, model: { name: string; url: string }): Promise<void> {
  await page.route('**/models.json', (route) => route.fulfill({ json: { ownServers: [models], models: [model] } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('listitem').getByRole('button', { name: model.name }).click();
}

/** Without a pause between the keys. */
async function type(page: Page, keys: string): Promise<void> {
  for (const name of keys) {
    await page.keyboard.press(name);
  }
}

/** REQ-41, REQ-39, REQ-46 */
for (const model of [example, phpExample]) {
  test(`the label of the ${model.name} names author, version, and address`, async ({ page }) => {
    await open(page, model);
    const label = page.locator('footer p');
    await expect(label).toHaveText([`${model.name} 2026`, 'Model by Dimos Maginas Version 1.0.0', model.url]);
  });

  test.describe(`${model.name}: 12 + 3 = is 15`, () => {
    test.use({ hasTouch: true });

    for (const way of ['click', 'tap'] as const) {
      test(`by ${way}`, async ({ page }) => {
        await open(page, model);
        for (const name of '12+3=') {
          await key(page, name)[way]();
        }

        await expect(display(page)).toHaveText('15');
      });
    }

    test('by keyboard with the focus in the page and in the frame', async ({ page }) => {
      await open(page, model);
      await expect(display(page)).toBeVisible();
      await type(page, '12+3=');
      await expect(display(page)).toHaveText('15');

      await display(page).click();
      await type(page, '+4');
      await page.keyboard.press('Enter');
      await expect(display(page)).toHaveText('19');
      await page.keyboard.press('Delete');
      await expect(display(page)).toHaveText('0');
    });

    test('and a held key is down until it goes up', async ({ page }) => {
      await open(page, model);
      await expect(display(page)).toBeVisible();
      await page.keyboard.down('5');
      await expect(key(page, '5')).toHaveClass('down');
      await page.keyboard.up('5');
      await expect(key(page, '5')).not.toHaveClass('down');

      await page.keyboard.down('6');
      await expect(key(page, '6')).toHaveClass('down');
      await page.getByRole('button', { name: 'Menu' }).click();
      await expect(key(page, '6')).not.toHaveClass('down');
    });

    test('in a small window, where nothing is cut off', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await open(page, model);
      await expect(key(page, 'C')).toBeInViewport({ ratio: 1 });
      await expect(display(page)).toBeInViewport({ ratio: 1 });
      const size = await display(page).evaluate(() => {
        const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
        return [scrollWidth - clientWidth, scrollHeight - clientHeight];
      });
      expect(size).toEqual([0, 0]);

      // Outside of the round corners, the showcase is visible.
      for (const part of ['html', 'body']) {
        await expect(frame(page).locator(part)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      }
    });
  });
}

/** REQ-36 */
test('the entry in the menu changes the decimal sign', async ({ page }) => {
  await open(page, example);
  await expect(display(page)).toBeVisible();
  await type(page, '1.5');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Simulator' })).toHaveCount(1);
  const entry = page.getByRole('listitem').getByRole('button', { name: 'Decimal comma' });
  await expect(entry).toHaveAttribute('aria-pressed', 'false');
  await entry.click();
  await expect(display(page)).toHaveText('1,5');

  await type(page, '+,5=');
  await expect(display(page)).toHaveText('2');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(entry).toHaveAttribute('aria-pressed', 'true');
});

/** REQ-38, REQ-48, REQ-49 */
test('a model gets the file of the user, also after a change of the model, until it drops it', async ({ page }) => {
  const model = { ...measures, name: 'Reader', url: `${models}/example/test-file/` };
  const chooseInMenu = async (name: string) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('listitem').getByRole('button', { name }).click();
  };
  const leaveAndReturn = async () => {
    await chooseInMenu('TI-Datamath');
    await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
    await chooseInMenu(model.name);
    await expect(page.locator('footer')).toContainText('Version 1.0.0');
    await expect(page.locator('iframe')).toBeVisible();
  };

  await open(page, model);
  await expect(page.locator('iframe')).toBeVisible();
  const opened = page.waitForEvent('filechooser');
  await chooseInMenu('Open file');
  await (await opened).setFiles({ name: 'numbers.txt', mimeType: 'text/plain', buffer: Buffer.from('1 2 3') });
  await expect(display(page)).toHaveText('file open numbers.txt 1 2 3;');

  await leaveAndReturn();
  await expect(display(page)).toHaveText('file open numbers.txt 1 2 3;');

  await chooseInMenu('Drop file');
  await expect(display(page)).toHaveText('file open numbers.txt 1 2 3;choose drop;');
  await leaveAndReturn();
  await page.waitForTimeout(300); // The file would arrive now.
  await expect(display(page)).toHaveText('');
});

/** REQ-27 and REQ-28 of epic-hp-48gx */
test('a model gets a file for once beside its kept one, and saves one', async ({ page }) => {
  const chooseInMenu = async (name: string) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('listitem').getByRole('button', { name }).click();
  };
  const select = async (name: string, content: string) => {
    const opened = page.waitForEvent('filechooser');
    await chooseInMenu(name);
    await (await opened).setFiles({ name: 'numbers.txt', mimeType: 'text/plain', buffer: Buffer.from(content) });
  };

  await open(page, { ...measures, name: 'Reader', url: `${models}/example/test-file/` });
  await expect(page.locator('iframe')).toBeVisible();
  await select('Open file', '1');
  await expect(display(page)).toHaveText('file open numbers.txt 1;');
  await select('Load once', '2');
  await expect(display(page)).toHaveText('file open numbers.txt 1;file once numbers.txt 2;');

  const started = page.waitForEvent('download');
  await chooseInMenu('Save now');
  const download = await started;
  expect(download.suggestedFilename()).toBe('saved.txt');
  expect(readFileSync(await download.path(), 'utf8')).toBe('4 5 6');

  await chooseInMenu('TI-Datamath');
  await expect(page.getByRole('group', { name: 'TI-Datamath' })).toBeVisible();
  await chooseInMenu('Reader');
  await expect(display(page)).toHaveText('file open numbers.txt 1;');
  await page.waitForTimeout(300); // The file for once would arrive now.
  await expect(display(page)).toHaveText('file open numbers.txt 1;');
});

/** REQ-38: only the files and the list of the guide. */
test('the example of the guide calculates', async ({ page }) => {
  const [model] = guideList.models;
  const url = model!.url.replace('http://localhost:8080', `http://127.0.0.1:${guidePort}`);
  await open(page, { ...model!, url });
  await page.getByRole('dialog').getByRole('button', { name: 'Load' }).click();
  await expect(display(page)).toBeVisible();
  await expect(page.locator('footer')).toContainText('Model by Dimos Maginas Version 1.0.0');
  await type(page, '12+3=');
  await expect(display(page)).toHaveText('15');
});

/** REQ-39 */
test.describe('the PHP example', () => {
  const engine = '**/engine.php';

  test('loses no key while each answer is 200 ms late', async ({ page }) => {
    await page.route(engine, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      await route.continue();
    });
    await open(page, phpExample);
    await expect(display(page)).toBeVisible();
    await type(page, '12+3=');
    await expect(display(page)).toHaveAttribute('aria-busy', 'true');
    await expect(display(page)).toHaveText('15');
    await expect(display(page)).toHaveAttribute('aria-busy', 'false');
  });

  test('sends the keys again after a lost answer', async ({ page }) => {
    let requests = 0;
    await page.route(engine, (route) => (++requests === 2 ? route.abort() : route.continue()));
    await open(page, phpExample);
    await expect(display(page)).toBeVisible();
    await type(page, '1');
    await expect(display(page)).toHaveText('1');
    await type(page, '2+3=');
    await expect(display(page)).toHaveAttribute('aria-busy', 'true');
    await expect(display(page)).toHaveText('15');
    await expect(display(page)).toHaveAttribute('aria-busy', 'false');
    expect(requests).toBeGreaterThan(2);
  });
});
