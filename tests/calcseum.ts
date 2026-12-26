import { join, resolve } from 'node:path';
import { repository } from './guide.ts';

/** The folder of the repository Calcseum. The tests need its web app and its test cases. */
export const calcseum = resolve(process.env.CALCSEUM ?? join(repository, '../Calcseum'));
