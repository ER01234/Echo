import { flagEnabled } from './dev-flags';

/**
 * Parse the `?debug=1` switch from a location search string.
 *
 * Any present value enables debug mode except an explicit `0` or `false`, so
 * `?debug`, `?debug=1` and `?debug=true` all work. The rule itself lives in
 * `dev-flags.ts` next to the other development switches; this wrapper keeps the
 * existing call sites and their tests unchanged.
 */
export function isDebugEnabled(search: string): boolean {
  return flagEnabled(search, 'debug');
}
