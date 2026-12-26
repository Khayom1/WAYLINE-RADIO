export async function resolve(specifier,context,nextResolve){
 if(specifier==='pg')return {url:new URL('./catalog-pg.mjs',import.meta.url).href,shortCircuit:true};
 return nextResolve(specifier,context);
}
