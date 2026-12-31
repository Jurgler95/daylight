import { addTemplate, createActivity, createGroup, listActivities, listGroups, mergeActivities, templateStatus, templateStatuses, updateActivity, updateGroup } from '@/db/repositories';
import { tidyStandards } from '@/db/repositories/standards';
import { createTestDb } from '@/db/testDb';
import type { Database } from '@/db/types';
import { buildCatalog, editorGroups } from '@/lib/catalog/catalog';
import { setCurrentLanguage } from '@/lib/i18n/language';
import { findTemplate, GROUP_TEMPLATES, type TemplateActivityKey, type TemplateKey } from '@/lib/templates/catalog';

const template = (key: TemplateKey) => findTemplate(key)!;
const keysOf = (key: TemplateKey) => template(key).activities.map((activity) => activity.key);
const state = (db: Database, group: TemplateKey, key: TemplateActivityKey) => templateStatus(db, template(group)).items.find((item) => item.key === key)!;

/** What the entry editor offers, by group name. */
function offered(db: Database): Record<string, string[]> {
  const catalog = buildCatalog({ moods: [], groups: listGroups(db, { includeArchived: true }), activities: listActivities(db, { includeArchived: true }), scales: [] });
  return Object.fromEntries(editorGroups(catalog, []).map(({ group, activities }) => [group.name, activities.map((activity) => activity.name)]));
}

afterEach(() => setCurrentLanguage('de'));

describe('addTemplate', () => {
  it('makes an ordinary group at the end, with the chosen activities in template order', () => {
    const db = createTestDb();
    expect(templateStatus(db, template('body'))).toMatchObject({ added: false });
    addTemplate(db, 'body', ['nausea', 'headache']);
    const group = listGroups(db).at(-1)!;
    expect(group).toMatchObject({ name: 'Körper', describes_mood: false, archived: false });
    expect(listActivities(db).map(({ name, icon }) => [name, icon])).toEqual([
      ['Kopfschmerzen', 'head-alert-outline'],
      ['Übelkeit', 'emoticon-sick-outline'],
    ]);
    expect(templateStatus(db, template('body')).added).toBe(true);
    expect([state(db, 'body', 'headache').state, state(db, 'body', 'migraine').state]).toEqual(['present', 'free']);
  });

  it('writes nothing without a choice and changes nothing the second time', () => {
    const db = createTestDb();
    addTemplate(db, 'food', []);
    expect(listGroups(db)).toHaveLength(6);
    addTemplate(db, 'food', keysOf('food'));
    const before = [listGroups(db), listActivities(db)];
    addTemplate(db, 'food', keysOf('food'));
    expect([listGroups(db), listActivities(db)]).toEqual(before);
  });

  it('adds to a group of that name and leaves its activities alone', () => {
    const db = createTestDb();
    const own = createGroup(db, 'KORPER');
    const knee = createActivity(db, { group_id: own.id, name: 'Knie' });
    const head = createActivity(db, { group_id: own.id, name: 'kopfschmerzen', icon: 'brain' });
    expect(templateStatus(db, template('body')).added).toBe(true);
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'present', name: 'kopfschmerzen', icon: 'brain' });
    addTemplate(db, 'body', ['headache', 'migraine']);
    expect(listGroups(db)).toHaveLength(7);
    expect(listActivities(db).slice(0, 2)).toEqual([knee, head]);
    expect(offered(db)).toMatchObject({ KORPER: ['Knie', 'kopfschmerzen', 'Migräne'] });
  });

  it('brings an archived activity back only when it is chosen', () => {
    const db = createTestDb();
    addTemplate(db, 'body', keysOf('body').slice(0, 3));
    const [head, migraine] = listActivities(db);
    updateActivity(db, head!.id, { archived: true, icon: 'brain' });
    updateActivity(db, migraine!.id, { archived: true });
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'archived', other: null });
    addTemplate(db, 'body', ['headache']);
    expect(listActivities(db, { includeArchived: true }).map((a) => [a.id, a.icon, a.archived]).slice(0, 2)).toEqual([
      [head!.id, 'brain', false],
      [migraine!.id, 'head-flash-outline', true],
    ]);
  });

  it('brings an archived group back with exactly what was chosen', () => {
    const db = createTestDb();
    const own = createGroup(db, 'Körper');
    for (const name of ['Knie', 'Migräne', 'Schwindel']) createActivity(db, { group_id: own.id, name });
    updateActivity(db, listActivities(db)[2]!.id, { archived: true });
    updateGroup(db, own.id, { archived: true });
    expect(templateStatus(db, template('body'))).toMatchObject({ added: false, group: { name: 'Körper', archived: true } });
    // Only out of the picker with its group, unlike the one put away by itself.
    expect([state(db, 'body', 'migraine').state, state(db, 'body', 'dizziness').state]).toEqual(['free', 'archived']);
    addTemplate(db, 'body', ['migraine', 'nausea']);
    expect(listGroups(db)).toHaveLength(7);
    expect(offered(db)['Körper']).toEqual(['Migräne', 'Übelkeit']);
    expect(listActivities(db, { includeArchived: true })).toHaveLength(4);
  });

  it('says which other group has the name, also under a renamed group', () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache']);
    updateGroup(db, listGroups(db).at(-1)!.id, { name: 'Gesundheit' });
    expect(templateStatus(db, template('body')).added).toBe(false);
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'elsewhere', other: { group: 'Gesundheit', archived: false } });
    addTemplate(db, 'body', ['migraine']);
    expect(offered(db)).toMatchObject({ Gesundheit: ['Kopfschmerzen'], Körper: ['Migräne'] });

    updateGroup(db, listGroups(db).find((group) => group.name === 'Gesundheit')!.id, { archived: true });
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'elsewhere', other: { archived: true } });
    // Chosen all the same: a second one in the template's group, the other one untouched.
    addTemplate(db, 'body', ['headache']);
    expect(offered(db)['Körper']).toEqual(['Migräne', 'Kopfschmerzen']);
    expect(state(db, 'body', 'headache').state).toBe('present');
  });

  it('prefers the group on offer when an activity is archived here and active elsewhere', () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine']);
    updateActivity(db, listActivities(db)[0]!.id, { archived: true });
    createActivity(db, { group_id: listGroups(db)[0]!.id, name: 'Kopfschmerzen' });
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'elsewhere', other: { group: 'Gefühle' } });
  });

  it('finds the group and its activities again after the language changed', () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine']);
    setCurrentLanguage('en');
    tidyStandards(db, 'en', ['de']);
    expect(listGroups(db).at(-1)!.name).toBe('Körper');
    expect(templateStatus(db, template('body')).group).toEqual({ name: 'Körper', archived: false });
    expect(templateStatus(db, template('food')).group).toBeNull();
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'present', name: 'Kopfschmerzen' });
    addTemplate(db, 'body', keysOf('body').slice(0, 3));
    expect(listGroups(db)).toHaveLength(7);
    expect(offered(db)['Körper']).toEqual(['Kopfschmerzen', 'Migräne', 'Back pain']);
    setCurrentLanguage('pl');
    tidyStandards(db, 'pl', ['en']);
    expect(templateStatus(db, template('body')).items.filter((item) => item.state === 'present')).toHaveLength(3);
  });

  it('finds an activity in a renamed group after the language changed, without making a second one', () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache', 'migraine']);
    updateGroup(db, listGroups(db).at(-1)!.id, { name: 'Gesundheit' });
    setCurrentLanguage('en');
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'elsewhere', other: { group: 'Gesundheit' } });
    expect(state(db, 'body', 'backPain').state).toBe('free');
  });

  it('takes a name of another language in another group for the same thing only with its icon', () => {
    const db = createTestDb();
    const places = createGroup(db, 'Orte');
    const cafe = createActivity(db, { group_id: places.id, name: 'Café' });
    expect(state(db, 'food', 'coffee')).toMatchObject({ state: 'free', name: 'Kaffee' });
    // In the app's own language the name is enough.
    updateActivity(db, cafe.id, { name: 'Kaffee' });
    expect(state(db, 'food', 'coffee')).toMatchObject({ state: 'elsewhere', other: { group: 'Orte' } });
  });

  it("looks for the name in the app's language first inside the template's group", () => {
    const db = createTestDb();
    addTemplate(db, 'food', ['tea']);
    const food = listGroups(db).at(-1)!;
    createActivity(db, { group_id: food.id, name: 'Café' });
    expect(state(db, 'food', 'coffee')).toMatchObject({ state: 'present', name: 'Café' });
    createActivity(db, { group_id: food.id, name: 'Kaffee' });
    expect(state(db, 'food', 'coffee')).toMatchObject({ state: 'present', name: 'Kaffee' });
  });

  it('marks only a new group as describing the mood, and only the ones of energy and overwhelm', () => {
    const db = createTestDb();
    expect(GROUP_TEMPLATES.filter((each) => templateStatus(db, each).mood === 'marked').map((each) => each.key)).toEqual(['energy', 'overwhelm']);
    expect(templateStatus(db, template('body'))).toMatchObject({ group: null, mood: null });
    for (const key of ['energy', 'senses', 'overwhelm', 'body'] as const) addTemplate(db, key, keysOf(key));
    expect(listGroups(db).slice(-4).map((group) => [group.name, group.describes_mood])).toEqual([
      ['Energie', true],
      ['Reize und Routinen', false],
      ['Überlastung', true],
      ['Körper', false],
    ]);
    expect(offered(db)['Überlastung']).toEqual(['Meltdown', 'Shutdown', 'Nicht in Gang gekommen', 'Rückzug gebraucht']);
    expect(offered(db)['Reize und Routinen']).toContain('Reizüberflutung');

    for (const [key, name] of [['energy', 'Energie'], ['overwhelm', 'Überlastung']] as const) {
      const other = createTestDb();
      const own = createGroup(other, name);
      expect(templateStatus(other, template(key)).mood).toBe('unmarked');
      addTemplate(other, key, keysOf(key).slice(0, 1));
      expect(listGroups(other).at(-1)).toMatchObject({ name, describes_mood: false });
      updateGroup(other, own.id, { describes_mood: true });
      expect(templateStatus(other, template(key)).mood).toBe('marked');
    }
  });

  it('counts a group as there once it has an activity of any name, archived or not', () => {
    const db = createTestDb();
    const own = createGroup(db, 'Körper');
    expect(templateStatus(db, template('body')).added).toBe(false);
    const knee = createActivity(db, { group_id: own.id, name: 'Knie' });
    expect(templateStatus(db, template('body')).added).toBe(true);
    updateActivity(db, knee.id, { archived: true });
    expect(templateStatus(db, template('body')).added).toBe(true);
    updateGroup(db, own.id, { archived: true });
    expect(templateStatus(db, template('body')).added).toBe(false);
  });

  it('takes an active one before an archived one, in the own group and in others', () => {
    const db = createTestDb();
    const own = createGroup(db, 'Körper');
    const old = createActivity(db, { group_id: own.id, name: 'Headache' });
    createActivity(db, { group_id: own.id, name: 'Mal de tête' });
    updateActivity(db, old.id, { archived: true });
    expect(state(db, 'body', 'headache')).toMatchObject({ state: 'present', name: 'Mal de tête' });

    const [first, second] = [createGroup(db, 'Früher'), createGroup(db, 'Heute')];
    const away = createActivity(db, { group_id: first.id, name: 'Migräne' });
    createActivity(db, { group_id: second.id, name: 'Migräne' });
    updateActivity(db, away.id, { archived: true });
    expect(state(db, 'body', 'migraine')).toMatchObject({ state: 'elsewhere', other: { group: 'Heute', archived: false } });
  });

  it('gives each template the same status in one read for all of them', () => {
    const db = createTestDb();
    addTemplate(db, 'body', ['headache']);
    createActivity(db, { group_id: listGroups(db)[0]!.id, name: 'Podcast' });
    expect(templateStatuses(db, GROUP_TEMPLATES)).toEqual(GROUP_TEMPLATES.map((each) => templateStatus(db, each)));
  });

  it('keeps activities of a template apart from standard ones when all eight are taken over', () => {
    const db = createTestDb();
    for (const { key } of GROUP_TEMPLATES) addTemplate(db, key, keysOf(key));
    expect(listGroups(db)).toHaveLength(14);
    expect(listActivities(db)).toHaveLength(69);
    const before = listActivities(db);
    tidyStandards(db);
    expect(listActivities(db)).toEqual(before);
    mergeActivities(db, before[0]!.id, before[1]!.id);
    expect(state(db, 'body', 'headache').state).toBe('free');
  });
});
