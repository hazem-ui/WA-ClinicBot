/** Public entry point for router contracts and deterministic routing. */
export type * from "./router.types.js";
export { deterministicRouter, routeDeterministically } from "./deterministic-router.js";
export { aiRouter, routeWithAI } from "./ai-router.js";
