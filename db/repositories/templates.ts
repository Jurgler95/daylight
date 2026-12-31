import { eq } from 'drizzle-orm';

import type { IconName } from '@/lib/icons';
import { findTemplate, matchTemplateActivity, templateActivityName, templateGroup, templateKeyOf, type GroupTemplate, type TemplateActivityKey, type TemplateKey, type TemplateMatch } from '@/lib/templates/catalog';

import { activities, activityGroups, type Activity, type ActivityGroup } from '../schema';
import { RepositoryError, type Database } from '../types';
import { createActivity, listActivities } from './activities';
import { createGroup, listGroups, updateGroup } from './groups';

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
  /**
   * Whether the group describes the mood: `marked`, or a new one will be; `unmarked` when the template
   * would mark it but the user's own group is not. Null when there is nothing to say.
   */
  mood: 'marked' | 'unmarked' | null;
  /** The group is on offer and has activities, whatever they are called and archived ones too. */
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

/** An activity of the journal with the template activity its name stands for, looked up once. */
type Matched = Activity & { match: TemplateMatch };

function matched(rows: readonly Activity[]): Matched[] {
  return rows.flatMap((activity) => {
    const match = matchTemplateActivity(activity);
    return match ? [{ ...activity, match }] : [];
  });
}

/** The one of the template's own group: by its name in the app's language, else in another one, an active one first. */
function ownActivity(rows: readonly Matched[], key: TemplateActivityKey): Matched | undefined {
  const same = rows.filter(({ match }) => match.key === key);
  return same.find(({ match }) => match.inLanguage) ?? same.find((activity) => !activity.archived) ?? same[0];
}

/**
 * One of another group, an active one first. A name of another language counts only with the template's
 * icon, as taken over before the language changed: a place "Café" in a German journal is no "Kaffee".
 */
function otherActivity(rows: readonly Matched[], key: TemplateActivityKey): Matched | undefined {
  const same = rows.filter(({ match }) => match.key === key && (match.inLanguage || match.sameIcon));
  return same.find((activity) => !activity.archived) ?? same[0];
}

function statusOf(template: GroupTemplate, groups: readonly ActivityGroup[], all: readonly Matched[], archivedGroups: ReadonlySet<number>, filled: ReadonlySet<number>): TemplateStatus {
  const own = ownGroup(groups, template.key);
  const inOwn = all.filter((activity) => activity.group_id === own?.id);
  const others = all.filter((activity) => activity.group_id !== own?.id).map((activity) => ({ ...activity, archived: activity.archived || archivedGroups.has(activity.group_id) }));

  const items = template.activities.map(({ key, icon }): TemplateItem => {
    const mine = ownActivity(inOwn, key);
    const look = mine ? { key, name: mine.name, icon: mine.icon as IconName } : { key, name: templateActivityName(key), icon };
    if (mine && !mine.archived && !own?.archived) return { ...look, state: 'present', other: null };
    const other = otherActivity(others, key);
    // One that is here and only put away elsewhere comes back in its own group without making a second one.
    if (!other || (mine && other.archived)) return { ...look, state: mine?.archived ? 'archived' : 'free', other: null };
    return { ...look, state: 'elsewhere', other: { group: groups.find((group) => group.id === other.group_id)?.name ?? '', archived: other.archived } };
  });
  return {
    group: own ? { name: own.name, archived: own.archived } : null,
    mood: (own ? own.describes_mood : template.describesMood) ? 'marked' : template.describesMood ? 'unmarked' : null,
    added: own !== undefined && !own.archived && filled.has(own.id),
    items,
  };
}

/** Where each of `templates` stands, from one read of the journal. */
export function templateStatuses(db: Database, templates: readonly GroupTemplate[]): TemplateStatus[] {
  const groups = listGroups(db, { includeArchived: true });
  // Whatever sits in another group that is archived is out of the picker, like an archived activity.
  const archivedGroups = new Set(groups.filter((group) => group.archived).map((group) => group.id));
  const rows = listActivities(db, { includeArchived: true });
  const filled = new Set(rows.map((activity) => activity.group_id));
  const all = matched(rows);
  return templates.map((template) => statusOf(template, groups, all, archivedGroups, filled));
}

export function templateStatus(db: Database, template: GroupTemplate): TemplateStatus {
  return templateStatuses(db, [template])[0]!;
}

/**
 * Takes over the chosen activities of a template, in one transaction. Adds to the group when there is
 * one already, in any language and also an archived one, else makes it; only a new one gets the
 * template's mark for describing the mood. What is there keeps its name
 * and icon; a chosen activity that was archived comes back. A group that comes back shows only what was
 * chosen: the rest of it was out of the picker and stays so, now archived one by one. Safe to run twice.
 */
export function addTemplate(db: Database, key: TemplateKey, chosen: readonly TemplateActivityKey[]): void {
  const template = findTemplate(key);
  if (!template) throw new RepositoryError(`unknown template "${key}"`);
  const picked = template.activities.filter((activity) => chosen.includes(activity.key));
  if (picked.length === 0) return;
  db.transaction((tx) => {
    const existing = ownGroup(listGroups(tx, { includeArchived: true }), key);
    const group = existing ?? createGroup(tx, templateGroup(key).name);
    if (!existing && template.describesMood) updateGroup(tx, group.id, { describes_mood: true });
    if (group.archived) {
      tx.update(activities).set({ archived: true }).where(eq(activities.group_id, group.id)).run();
      tx.update(activityGroups).set({ archived: false }).where(eq(activityGroups.id, group.id)).run();
    }
    const present = matched(tx.select().from(activities).where(eq(activities.group_id, group.id)).all());
    for (const { key: activityKey, icon } of picked) {
      const mine = ownActivity(present, activityKey);
      if (!mine) createActivity(tx, { group_id: group.id, name: templateActivityName(activityKey), icon });
      else if (mine.archived) tx.update(activities).set({ archived: false }).where(eq(activities.id, mine.id)).run();
    }
  });
}
