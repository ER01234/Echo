/**
 * Node-side entry point of the balance bot.
 *
 * The policy itself lives in `src/sim/bot.ts` so the browser soak (`?bot=1`) can
 * drive the same `World` without importing anything from `tools/`. This module
 * stays as the stable import for the balance scripts and their tests.
 */
export { botInput } from '../src/sim/bot';
