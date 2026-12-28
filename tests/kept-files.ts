import { expect, type Page } from '@playwright/test';

/**
 * Waits until the browser keeps copies of exactly these files for the next visit. Calcseum stores and deletes them in
 * the background, so a test that loads the page again waits for this first.
 */
export async function expectKeptFiles(page: Page, ...names: string[]): Promise<void> {
  await expect.poll(() => readKeptFiles(page)).toEqual(names);
}

/** The names of the files in the storage of Calcseum, which `web/src/kept-file.ts` of Calcseum describes. */
const readKeptFiles = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    // Opening a database that is missing would create it without its store.
    if (!(await indexedDB.databases()).some(({ name }) => name === 'calcseum')) {
      return [];
    }

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('calcseum');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<string[]>((resolve, reject) => {
        const request = database.transaction('files').objectStore('files').getAll();
        request.onsuccess = () => resolve(request.result.map(({ name }: { name: string }) => name));
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  });
