import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// better-sqlite3 13+ ships no prebuilt binary for 32-bit ARM, and the production
// Raspberry Pi (ARMv7) can neither compile native addons nor be upgraded.
// A 13.x copy would install without errors there and only fail when the app starts.
const SUPPORTED_MAJOR_VERSION = 12;

describe('better-sqlite3 version', () => {
  it('resolves every copy in the lockfile to a version with a 32-bit ARM binary', () => {
    const lockfile = JSON.parse(
      readFileSync(resolve('package-lock.json'), 'utf8'),
    ) as { packages: Record<string, { version?: string }> };

    const copies = Object.entries(lockfile.packages).filter(([path]) =>
      path.endsWith('node_modules/better-sqlite3'),
    );

    expect(copies.length).toBeGreaterThan(0);
    for (const [path, { version }] of copies) {
      expect(Number(version?.split('.')[0]), `${path}@${version}`).toBe(
        SUPPORTED_MAJOR_VERSION,
      );
    }
  });
});
