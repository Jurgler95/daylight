import { eq } from 'drizzle-orm';

import type { IconName } from '@/lib/icons';
import { findTemplate, templateActivityKeyOf, templateActivityName, templateGroup, templateKeyOf, type GroupTemplate, type TemplateActivityKey, type TemplateKey } from '@/lib/templates/catalog';

import { activities, activityGroups, type Activity, type ActivityGroup } from '../schema';
import { RepositoryError, type Database } from '../types';
import { createActivity, listActivities } from './activities';
import { createGroup, listGroups } from './groups';

/**
 * Where an activity of a template stands in the journal:
 * - `present`: on offer in the template's own group, nothing to add.
 * - `elsewhere`: another group has one of that name, so taking it over makes a second one.
 * - `archived`: put away one by one in the template's own group, so coming back is a choice.
 * - `free`: new, or out of the picker only because the template's own group is archived.
 */
export type TemplateItemState = 'present' | 'elsewhere' | 'archived' | 'free';

export interface TemplateItem {
  key: TemplateActivityKey;
  /** As the journal has it when it is in the template's group, else the app's name. */
  name: string;
  icon: IconName;
  state: TemplateItemState;
  /** Only for `elsewhere`: the other group, and whether the activity is out of the picker there. */
  other: { group: string; archived: boolean } | null;
}

export interface TemplateStatus {
  /** The group the template adds to, under its own name; null when taking over makes a new one. */
  group: { name: string; archived: boolean } | null;
  /** The group is on offer and holds something of the template. */
  added: boolean;
  items: TemplateItem[];
}

/** The template's group in any language, archived ones included: active first, then the one in the app's language. */
function ownGroup(groups: readonly ActivityGroup[], key: TemplateKey): ActivityGroup | undefined {
  const { name } = templateGroup(key);
  return groups
    .filter((group) => templateKeyOf(group.name) === key)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || Number(a.name !== name) - Number(b.name !== name))[0];
}

/** The activity called like the template's one in any language, an active one first. */
function named(rows: readonly Activity[], key: TemplateActivityKey): Activity | undefined {
  const same = rows.filter((activity) => templateActivityKeyOf(activity.name) === key);
  return same.find((activity) => !activity.archived) ?? same[0];
}

export function templateStatus(db: Database, template: GroupTemplate): TemplateStatus {
  const groups = listGroups(db, { includeArchived: true });
  const all = listActivities(db, { includeArchived: true });
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const own = ownGroup(groups, template.key);
  const inOwn = all.filter((activity) => activity.group_id === own?.id);
  // Whatever sits in an archived group is out of the picker, like an archived activity.
  const others = all.filter((activity) => activity.group_id !== own?.id).map((activity) => ({ ...activity, archived: activity.archived || groupById.get(activity.group_id)?.archived === true }));

  const items = template.activities.map(({ key, icon }): TemplateItem => {
    const mine = named(inOwn, key);
    const look = mine ? { key, name: mine.name, icon: mine.icon as IconName } : { key, name: templateActivityName(key), icon };
    if (mine && !mine.archived && !own?.archived) return { ...look, state: 'present', other: null };
    const other = named(others, key);
    // One that is here and only put away elsewhere comes back in its own group without making a second one.
    if (!other || (mine && other.archived)) return { ...look, state: mine?.archived ? 'archived' : 'free', other: null };
    return { ...look, state: 'elsewhere', other: { group: groupById.get(other.group_id)?.name ?? '', archived: other.archived } };
  });
  return { group: own ? { name: own.name, archived: own.archived } : null, added: items.some((item) => item.state === 'present'), items };
}

/**
 * Takes over the chosen activities of a template, in one transaction. Adds to the group when there is
 * one already, in any language and also an archived one, else makes it. What is there keeps its name
 * and icon; a chosen activity that was archived comes back. A group that comes back shows only what was
 * chosen: the rest of it was out of the picker and stays so, now archived one by one. Safe to run twice.
 */
export function addTemplate(db: Database, key: TemplateKey, chosen: readonly TemplateActivityKey[]): void {
  const template = findTemplate(key);
  if (!template) throw new RepositoryError(`unknown template "${key}"`);
  const picked = template.activities.filter((activity) => chosen.includes(activity.key));
  if (picked.length === 0) return;
  db.transaction((tx) => {
    const group = ownGroup(listGroups(tx, { includeArchived: true }), key) ?? createGroup(tx, templateGroup(key).name);
    if (group.archived) {
      tx.update(activities).set({ archived: true }).where(eq(activities.group_id, group.id)).run();
      tx.update(activityGroups).set({ archived: false }).where(eq(activityGroups.id, group.id)).run();
    }
    const present = tx.select().from(activities).where(eq(activities.group_id, group.id)).all();
    for (const { key: activityKey, icon } of picked) {
      const existing = named(present, activityKey);
      if (!existing) createActivity(tx, { group_id: group.id, name: templateActivityName(activityKey), icon });
      else if (existing.archived) tx.update(activities).set({ archived: false }).where(eq(activities.id, existing.id)).run();
    }
  });
}
