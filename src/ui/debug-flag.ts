/**
 * Parse the `?debug=1` switch from a location search string.
 *
 * Any present value enables debug mode except an explicit `0` or `false`, so
 * `?debug`, `?debug=1` and `?debug=true` all work. The function only inspects
 * the string, which keeps it testable without a browser.
 */
export function isDebugEnabled(search: string): boolean {
  const value = new URLSearchParams(search).get('debug');

  if (value === null) {
    return false;
  }

  const normalized = value.trim().toLowerCase();

  return normalized !== '0' && normalized !== 'false';
}
