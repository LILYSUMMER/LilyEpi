// Match the production import map when exercising the real scene graph in Node.
export async function resolve(name, context, next) {
  if (name === 'three') {
    return { shortCircuit: true, format: 'module', url: new URL('../assets/vendor/three-0.160.0/three.module.js', import.meta.url).href };
  }
  return next(name, context);
}
