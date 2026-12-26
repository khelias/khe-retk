/** Custom properties of the first block opened by `selector {` at line start,
 *  indented or not (a system-dark block sits inside `@media`), keyed by name
 *  without the leading `--`. `file` names the source in the error. */
export function cssBlock(source: string, selector: string, file: string): Map<string, string> {
  const open = new RegExp(`^[ \\t]*${selector.replace(/[[\]().*+?^$|\\]/g, '\\$&')}\\s*\\{`, 'm').exec(source);
  if (open === null) throw new Error(`${file} has no ${selector} block`);
  const bodyStart = open.index + open[0].length;
  const body = source.slice(bodyStart, source.indexOf('}', bodyStart));
  const properties = new Map<string, string>();
  // A block may put several declarations on one line, so split on `;`.
  for (const declaration of body.split(';')) {
    const trimmed = declaration.trim();
    if (!trimmed.startsWith('--')) continue;
    const colon = trimmed.indexOf(':');
    properties.set(trimmed.slice(2, colon).trim(), trimmed.slice(colon + 1).trim());
  }
  return properties;
}
