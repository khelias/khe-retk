import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * The family's part: the overlay, the photo picks, the stock photos, the road files and the archive,
 * which are private and not this repo's. `FAMILY_DIR` names the folder; without it, `family/` in the
 * working directory is read where there is one, and an empty value reads none. The code, the tests
 * and the demo need none. Relative to the working directory, not `import.meta.url`, which is not a
 * `file:` URL under vitest; npm and vitest both run from the repository root.
 */
export function familyDir(): string | undefined {
  const named = process.env.FAMILY_DIR;
  if (named === '') return undefined;
  const dir = resolve(named ?? 'family');
  if (existsSync(dir)) return realpathSync(dir);
  // A named folder that is not there is a mistake, never "no family".
  if (named !== undefined) throw new Error(`FAMILY_DIR: no folder ${dir}`);
  return undefined;
}

/** A path in the family's part, for a script that cannot do without it. */
export function familyPath(path: string): string {
  const dir = familyDir();
  if (dir === undefined) throw new Error(`${path} is in the family's part: set FAMILY_DIR to its folder`);
  return resolve(dir, path);
}
