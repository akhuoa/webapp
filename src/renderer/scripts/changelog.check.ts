#!/usr/bin/env bun

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { OpenCORChangelogChangeType } from '../index';

// Check that our changelog starts with an entry for our current version and that it is well formed.
// Note: OpenCOR is robust against mistakes in our changelog (see src/common/changelog.ts), i.e. it silently ignores
//       invalid entries and changes, merges the entries that have the same version, sorts the entries, and hides the
//       entries that are newer than its version. So, we want to catch those mistakes here (and in CI/CD) rather than
//       have some changes not listed or listed under the wrong version.

const scriptDirName = path.dirname(fileURLToPath(import.meta.url));
const errors: string[] = [];

// A version is of the form X.YYYYMMDD.Z (see version.new.ts), so we expect three numbers without leading zeros.

const VERSION_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const isValidVersion = (version: unknown): version is string => {
  return typeof version === 'string' && VERSION_REGEX.test(version);
};

const compareVersions = (versionA: string, versionB: string): number => {
  const partsA = versionA.split('.').map(Number);
  const partsB = versionB.split('.').map(Number);

  for (let i = 0; i < Math.max(partsA.length, partsB.length); ++i) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);

    if (diff !== 0) {
      return diff;
    }
  }

  return 0;
};

// Our current version, from our package.json files, which must have the same valid version.

const packageJsonVersion = (filePath: string): unknown => {
  return (JSON.parse(fs.readFileSync(filePath, 'utf8')) as { version?: unknown }).version;
};

const currentVersion = packageJsonVersion(`${scriptDirName}/../package.json`);
const rootVersion = packageJsonVersion(`${scriptDirName}/../../../package.json`);

if (!isValidVersion(currentVersion)) {
  errors.push(`The version in src/renderer/package.json (${JSON.stringify(currentVersion)}) is not valid.`);
} else if (rootVersion !== currentVersion) {
  errors.push(
    `The version in package.json (${JSON.stringify(rootVersion)}) doesn't match the one in src/renderer/package.json (${currentVersion}).`
  );
}

// The types of changes.
// Note: they are those of OpenCORChangelogChangeType, something that is enforced when type checking our code.

const CHANGE_TYPES = Object.keys({
  added: true,
  removed: true,
  improved: true,
  fixed: true
} satisfies Record<OpenCORChangelogChangeType, true>);

// Check our changelog.

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

let changelog: unknown;

try {
  changelog = JSON.parse(fs.readFileSync(`${scriptDirName}/../changelog.json`, 'utf8'));
} catch (error: unknown) {
  errors.push(`The changelog cannot be read (${error instanceof Error ? error.message : String(error)}).`);
}

if (changelog !== undefined) {
  if (!Array.isArray(changelog)) {
    errors.push('The changelog is not an array.');
  } else if (changelog.length === 0) {
    errors.push('The changelog has no entries.');
  } else {
    const versions = new Set<string>();
    let previousVersion: string | undefined;

    changelog.forEach((entry: unknown, entryIndex: number) => {
      const entryName = `Changelog entry #${entryIndex + 1}`;

      if (!isObject(entry)) {
        errors.push(`${entryName} is not an object.`);

        return;
      }

      const entryVersion = entry.version;

      if (!isValidVersion(entryVersion)) {
        errors.push(`${entryName} doesn't have a valid version (${JSON.stringify(entryVersion)}).`);
      } else {
        if (versions.has(entryVersion)) {
          errors.push(`${entryName} has the same version as another entry (${entryVersion}).`);
        } else if (previousVersion !== undefined && compareVersions(entryVersion, previousVersion) > 0) {
          errors.push(`${entryName} (${entryVersion}) is newer than the entry before it (${previousVersion}).`);
        }

        if (isValidVersion(currentVersion) && compareVersions(entryVersion, currentVersion) > 0) {
          errors.push(`${entryName} (${entryVersion}) is newer than the current version (${currentVersion}).`);
        }

        versions.add(entryVersion);

        previousVersion = entryVersion;
      }

      const entryChanges = entry.changes;
      const entryDetails = isValidVersion(entryVersion) ? ` (${entryVersion})` : '';

      if (!Array.isArray(entryChanges) || entryChanges.length === 0) {
        errors.push(`${entryName}${entryDetails} doesn't have any changes.`);

        return;
      }

      entryChanges.forEach((change: unknown, changeIndex: number) => {
        const changeName = `Change #${changeIndex + 1} of changelog entry #${entryIndex + 1}${entryDetails}`;

        if (!isObject(change)) {
          errors.push(`${changeName} is not an object.`);

          return;
        }

        if (typeof change.type !== 'string' || !CHANGE_TYPES.includes(change.type)) {
          errors.push(
            `${changeName} doesn't have a valid type (${JSON.stringify(change.type)}, expected one of ${CHANGE_TYPES.join(', ')}).`
          );
        }

        if (typeof change.description !== 'string' || change.description.trim() === '') {
          errors.push(`${changeName} doesn't have a description.`);
        }
      });
    });

    // Make sure that our first entry is for our current version.

    const firstVersion = isObject(changelog[0]) ? changelog[0].version : undefined;

    if (isValidVersion(currentVersion) && firstVersion !== currentVersion) {
      errors.push(
        `The changelog doesn't start with an entry for the current version (${currentVersion}), but with one for version ${JSON.stringify(firstVersion)}.`
      );
    }
  }
}

// Report our findings.

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`\x1b[1;31mError:\x1b[0m ${error}`);
  }

  process.exit(1);
}

console.log(`The changelog starts with an entry for the current version (${currentVersion}).`);
