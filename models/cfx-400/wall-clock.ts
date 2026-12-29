/**
 * The local wall clock in milliseconds, written as if it were UTC, as the watch expects it: it has no time zone, so a
 * change to summer time is a jump, as on the desktop.
 */
export const readWallClock = (date = new Date()): number =>
  Date.UTC(
    date.getFullYear(), date.getMonth(), date.getDate(),
    date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
