import { Hp35Rom } from './rom';

/** What a ROM file contains: either the program, or what is wrong and where, as a text for the user. */
export type Hp35RomFile = { rom: Hp35Rom; problem?: undefined } | { rom?: undefined; problem: string };

/**
 * Reads the text of a file in the form of hp35-processor.md, ROM file.
 * @param name The name of the file, for the text about a problem.
 */
export function parseRomFile(name: string, text: string): Hp35RomFile {
  const words: number[] = [];
  let lastAddress = -1;
  for (const [i, line] of text.split(/\r\n|\r|\n/).entries()) {
    if (!line.trim()) {
      continue;
    }

    if (words.length === Hp35Rom.size) {
      return { problem: `${name} has more than ${Hp35Rom.size} words` };
    }

    const [address, word, ...rest] = line.trim().split(':').map(parseOctal);
    const isValid = address !== undefined && word !== undefined && rest.length === 0
      && address > lastAddress && word <= Hp35Rom.largestWord;
    if (!isValid) {
      return { problem: `${name}, line ${i + 1} is not valid` };
    }

    lastAddress = address;
    words.push(word);
  }

  return words.length === Hp35Rom.size
    ? { rom: new Hp35Rom(words) }
    : { problem: `${name} has ${words.length} words instead of ${Hp35Rom.size}` };
}

/** Six digits are more than any address needs. */
function parseOctal(text: string): number | undefined {
  return /^[0-7]{1,6}$/.test(text) ? parseInt(text, 8) : undefined;
}
