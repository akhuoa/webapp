<template>
  <div class="changelog">
    <section v-for="entry in entries" :key="entry.version" class="changelog-entry">
      <div class="changelog-entry-header">
        <h3 class="changelog-entry-version">Version {{ entry.version }}</h3>
        <span v-if="entry.version === currentVersion" class="changelog-entry-current">Current</span>
        <span v-if="releaseDate(entry.version)" class="changelog-entry-date">{{ releaseDate(entry.version) }}</span>
      </div>
      <div class="changelog-groups">
        <section v-for="group in changeGroups(entry)" :key="group.type" class="changelog-group" :class="`change-type-${group.type}`">
          <h4 class="changelog-group-title">
            <i :class="`pi ${CHANGE_TYPE_ICONS[group.type]}`" aria-hidden="true" />
            {{ CHANGE_TYPE_LABELS[group.type] }}
          </h4>
          <ul class="changelog-changes">
            <li v-for="(description, index) in group.descriptions" :key="index" class="changelog-change">
              <template v-for="(part, partIndex) in changelogDescriptionParts(description)" :key="partIndex">
                <code v-if="part.type === 'code'">{{ part.text }}</code>
                <strong v-else-if="part.type === 'bold'">{{ part.text }}</strong>
                <em v-else-if="part.type === 'italic'">{{ part.text }}</em>
                <template v-else>{{ part.text }}</template>
              </template>
            </li>
          </ul>
        </section>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { OpenCORChangelogEntry, OpenCORChangelogChangeType } from '../../index';

import { changelogDescriptionParts } from '../common/changelog';
import { currentVersion } from '../common/version';

defineProps<{
  entries: OpenCORChangelogEntry[];
}>();

const CHANGE_TYPE_LABELS: Record<OpenCORChangelogChangeType, string> = {
  added: 'Added',
  removed: 'Removed',
  improved: 'Improved',
  fixed: 'Fixed'
};

const CHANGE_TYPE_ICONS: Record<OpenCORChangelogChangeType, string> = {
  added: 'pi-plus-circle',
  removed: 'pi-minus-circle',
  improved: 'pi-arrow-circle-up',
  fixed: 'pi-wrench'
};

// The changes of the given entry, grouped by type.
// Note: the changes of an entry are already sorted by type (see sanitisedChangelog() in changelog.ts), so our groups are
//       in the same order as our types and the changes of a group remain in the order in which they are listed.

interface ChangeGroup {
  type: OpenCORChangelogChangeType;
  descriptions: string[];
}

const changeGroups = (entry: OpenCORChangelogEntry): ChangeGroup[] => {
  const res = new Map<OpenCORChangelogChangeType, ChangeGroup>();

  for (const change of entry.changes) {
    let group = res.get(change.type);

    if (!group) {
      group = { type: change.type, descriptions: [] };

      res.set(change.type, group);
    }

    group.descriptions.push(change.description);
  }

  return [...res.values()];
};

// The release date of the given version, if it can be determined.
// Note: our versions are of the form 1.YYYYMMDD.N, where YYYYMMDD is the date of the release.

const RELEASE_DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const releaseDate = (version: string): string => {
  const match = version.match(/^\d+\.(\d{4})(\d{2})(\d{2})\.\d+$/);

  if (!match) {
    return '';
  }

  // Note: an invalid month or day (e.g., 13 or 32) would roll over (e.g., to the following year or month), so we make
  //       sure that our date is the one that was given to us.

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);

  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? RELEASE_DATE_FORMAT.format(date)
    : '';
};
</script>

<style scoped>
/**
 * Note #1: our entries are separated by a line, so that each version can easily be told apart from the next one.
 * Note #2: the header of an entry sticks to the top of the element that scrolls us (e.g., our dialog), so that we always
 *          know which version the changes that we are reading are for. It therefore needs a background, which is that
 *          of our dialog by default, but which can be customised using --opencor-changelog-background (e.g., when we
 *          are shown in a panel, see UpdateAvailableDialog.vue).
 * Note #3: a header sticks below the top padding of the element that scrolls us, i.e. where the header of our first
 *          entry is to start with, so that it doesn't move when we start being scrolled. Our changes would, however,
 *          show through that padding, so a header covers it using a shadow that has its background. That padding is
 *          the one of the content of our dialog by default (see BaseDialog.vue), but it can be customised using
 *          --opencor-changelog-scroll-padding (e.g., when we are shown in a panel, see UpdateAvailableDialog.vue).
 *          Either way, it must be smaller than the space above the header of an entry (see .changelog-entry +
 *          .changelog-entry), so that the shadow of a header never covers the line that separates two entries.
 */

.changelog {
  --changelog-background: var(--opencor-changelog-background, var(--p-dialog-background, var(--p-content-background)));
  --changelog-scroll-padding: var(--opencor-changelog-scroll-padding, var(--opencor-focus-ring-extent, 0px));

  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.changelog-entry {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.changelog-entry + .changelog-entry {
  padding-top: 1rem;
  border-top: 1px solid var(--p-content-border-color);
}

.changelog-entry-header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.5rem;
  padding: 0.25rem 0;
  background-color: var(--changelog-background);
  box-shadow: 0 calc(-1 * var(--changelog-scroll-padding)) 0 var(--changelog-background);
}

/**
 * Note: our version is a heading (so that assistive technologies can navigate between our versions), which stands out
 *       from our changes.
 */

.changelog-entry-version {
  margin: 0;
  color: var(--p-text-color);
  font-size: 1.0625rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.changelog-entry-current {
  align-self: center;
  padding: 0 0.4375rem;
  border-radius: 9999px;
  background-color: color-mix(in srgb, var(--p-primary-color) 15%, transparent);
  color: var(--p-primary-color);
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.125rem;
}

/**
 * Note: our date is right aligned, i.e. away from our version (and our Current badge, if any).
 */

.changelog-entry-date {
  margin-left: auto;
  color: var(--p-text-muted-color);
  font-style: italic;
  font-size: 0.8125rem;
}

.changelog-groups {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

/**
 * Note: a group has the colour of its type (see the change-type-* classes below), which its title and the bullets of
 *       its changes use, so that the type of a change can be told at a glance.
 */

.changelog-group {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.changelog-group-title {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: 0.375rem;
  margin: 0;
  padding: 0.0625rem 0.5rem 0.0625rem 0.375rem;
  border: 1px solid var(--change-type-border-color);
  border-radius: 9999px;
  background-color: var(--change-type-background);
  color: var(--change-type-color);
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.125rem;
  text-transform: uppercase;
}

.changelog-group-title .pi {
  font-size: 0.75rem;
}

/**
 * Note #1: our changes are indented, so that they are clearly under the title of their group.
 * Note #2: our changes are slightly softer than our bold text, which would otherwise hardly stand out since our text is
 *          already almost as dark (or as light, in dark mode) as it can be. Their contrast is still well above the
 *          4.5:1 that WCAG AA requires (i.e. about 5.7:1 in light mode and 11.6:1 in dark mode).
 */

.changelog-changes {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  margin: 0;
  padding: 0 0 0 1.25rem;
  list-style: none;
}

.changelog-change {
  position: relative;
  min-width: 0;
  color: color-mix(in srgb, var(--p-text-color) 80%, var(--changelog-background));
  line-height: 1.375rem;
}

/**
 * Note: our bullet is vertically centred on the first line of our change.
 */

.changelog-change::before {
  content: "";
  position: absolute;
  top: calc((1.375rem - 0.375rem) / 2);
  left: -0.875rem;
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 9999px;
  background-color: var(--change-type-color);
}

.changelog-change strong {
  color: var(--p-text-color);
  font-weight: 700;
}

/**
 * Note: our code is slightly smaller than our text since a monospace font looks bigger than a proportional one, it has
 *       a background, so that it stands out from our text (e.g., the name of a package or a file), and it doesn't
 *       change the height of the line that it is on.
 */

.changelog-change code {
  padding: 0.0625rem 0.3125rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.25rem;
  background-color: color-mix(in srgb, var(--p-text-color) 6%, transparent);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.875em;
  line-height: 1;
  overflow-wrap: anywhere;
}

.change-type-added {
  --change-type-background: var(--opencor-success-background);
  --change-type-border-color: var(--opencor-success-border-color);
  --change-type-color: var(--opencor-success-color);
}

.change-type-removed {
  --change-type-background: var(--opencor-error-background);
  --change-type-border-color: var(--opencor-error-border-color);
  --change-type-color: var(--opencor-error-color);
}

.change-type-improved {
  --change-type-background: var(--opencor-info-background);
  --change-type-border-color: var(--opencor-info-border-color);
  --change-type-color: var(--opencor-info-color);
}

.change-type-fixed {
  --change-type-background: var(--opencor-warn-background);
  --change-type-border-color: var(--opencor-warn-border-color);
  --change-type-color: var(--opencor-warn-color);
}
</style>
