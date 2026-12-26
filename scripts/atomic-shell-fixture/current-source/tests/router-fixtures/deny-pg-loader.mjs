// Resolve only pg to a strict no-database fixture; all other imports stay exact.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'pg') return {url:new URL('./deny-pg.mjs',import.meta.url).href,shortCircuit:true};
  return nextResolve(specifier,context);
}
