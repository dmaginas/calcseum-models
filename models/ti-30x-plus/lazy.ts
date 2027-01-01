/**
 * A table that is made when it is first read. The modules of the engine use each other, so a module must not read
 * another one while it loads.
 */
export function lazy<T>(create: () => T): () => T {
  let made: { readonly value: T } | null = null;
  return () => (made ??= { value: create() }).value;
}
