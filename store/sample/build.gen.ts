/**
 * Sicherungen mit Beispieldaten für die Store-Aufnahmen, je Sprache eine JSON-Datei, die die App über
 * „Wiederherstellen“ einliest. Grundlage sind die eingebauten Beispieldaten (lib/dev), dazu kommt, was
 * die Store-Bilder zeigen sollen: eine zweite Skala (Angst), Gesundheitsdaten, ein Wendepunkt, ein
 * beendeter Selbstversuch und ein Eintrag am Morgen, dazu je Sprache der PDF-Bericht als HTML (report-<sprache>.html).
 * Nichts davon stammt aus echten Daten. Aufgerufen von scripts/store-screens.sh.
 *
 * STORE_SAMPLE_LANGS=de,en beschränkt auf diese Sprachen, STORE_SAMPLE_REMINDER=HH:MM schaltet die Erinnerung
 * zu dieser Uhrzeit ein (für die Aufnahme der Benachrichtigung).
 *
 *   STORE_SAMPLE_OUT=/pfad npx jest --testMatch '<rootDir>/store/sample/build.gen.ts' --watchman=false
 *
 * Heute ist der Tag des Aufrufs; die Aufnahmen müssen am selben Tag entstehen.
 */
import BetterSqlite3 from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { listActivities, listGroups, listMoods, listScales } from '@/db/repositories';
import { ensureDefaults } from '@/db/repositories/defaults';
import { listEntryDetails } from '@/db/repositories/entries';
import { createExperiment } from '@/db/repositories/experiments';
import { listHealthDays, restoreHealthDays } from '@/db/repositories/health';
import { createScale } from '@/db/repositories/scales';
import { updateSettings } from '@/db/repositories/settings';
import { createTurningPoint, listTurningPoints } from '@/db/repositories/turningPoints';
import * as schema from '@/db/schema';
import type { Database } from '@/db/types';
import { activityLabel, buildCatalog } from '@/lib/catalog/catalog';
import { addDaysToDateString, today as todayDate, type DateString } from '@/lib/dates';
import { ENGLISH } from '@/lib/dev/english';
import { generateSample, SAMPLE_SCALE, type SampleData } from '@/lib/dev/generateSample';
import { noteFor } from '@/lib/dev/notes';
import { createRandom } from '@/lib/dev/random';
import { applySample } from '@/lib/dev/sample';
import { contentTranslation, translateSample } from '@/lib/dev/translate';
import { buildExport } from '@/lib/export/serialize';
import i18n from '@/lib/i18n';
import type { Language } from '@/lib/i18n/language';
import { renderReportHtml } from '@/lib/report/html';
import { buildReport, defaultReportOptions, type ReportSource } from '@/lib/report/model';

const LANGS: Language[] = ['de', 'en', 'es', 'pt', 'fr', 'it', 'nl', 'pl', 'tr', 'id'];

/** Was die eingebauten Beispieldaten nicht übersetzen: [Skala, Wendepunkt, Selbstversuch, Notiz am Morgen, Gesprächspunkt im Bericht]. */
const EXTRA: Record<Language, [string, string, string, string, string]> = {
  de: ['Angst', 'Neuer Job', 'Jeden Tag spazieren', 'Gut geschlafen, Kaffee auf dem Balkon.', 'Montags oft angespannt, abends schwer abzuschalten.'],
  en: ['Anxiety', 'New job', 'Walk every day', 'Slept well, coffee on the balcony.', 'Often tense on Mondays, hard to switch off in the evening.'],
  es: ['Ansiedad', 'Nuevo trabajo', 'Caminar cada día', 'Dormí bien, café en el balcón.', 'Los lunes suelo estar tenso, me cuesta desconectar por la noche.'],
  pt: ['Ansiedade', 'Novo emprego', 'Caminhar todo dia', 'Dormi bem, café na varanda.', 'Às segundas fico tenso, à noite é difícil desligar.'],
  fr: ['Anxiété', 'Nouveau travail', 'Marcher chaque jour', 'Bien dormi, café sur le balcon.', 'Souvent tendu le lundi, du mal à décrocher le soir.'],
  it: ['Ansia', 'Nuovo lavoro', 'Camminare ogni giorno', 'Dormito bene, caffè sul balcone.', 'Il lunedì spesso teso, la sera fatico a staccare.'],
  nl: ['Angst', 'Nieuwe baan', 'Elke dag wandelen', 'Goed geslapen, koffie op het balkon.', 'Op maandag vaak gespannen, ’s avonds moeilijk uitschakelen.'],
  pl: ['Lęk', 'Nowa praca', 'Codzienny spacer', 'Dobrze spałem, kawa na balkonie.', 'W poniedziałki często spięty, wieczorem trudno mi się wyłączyć.'],
  tr: ['Kaygı', 'Yeni iş', 'Her gün yürüyüş', 'İyi uyudum, balkonda kahve.', 'Pazartesileri sık sık gerginim, akşamları kafamı boşaltmak zor.'],
  id: ['Kecemasan', 'Pekerjaan baru', 'Jalan kaki setiap hari', 'Tidur nyenyak, kopi di balkon.', 'Sering tegang di hari Senin, sulit rileks di malam hari.'],
};

const LEVEL = ['', 'Mies', 'Schlecht', 'Ok', 'Gut', 'Super'] as const;
const FEELINGS = {
  high: ['Glücklich', 'Zufrieden', 'Entspannt', 'Aufgeregt', 'Dankbar'],
  mid: ['Müde', 'Zufrieden', 'Entspannt', 'Gestresst', 'Angespannt'],
  low: ['Gestresst', 'Angespannt', 'Müde', 'Unsicher', 'Traurig', 'Verzweifelt', 'Wütend'],
};
const ALL_FEELINGS = new Set(Object.values(FEELINGS).flat());
const levelOf = (mood: string) => LEVEL.indexOf(mood as (typeof LEVEL)[number]);

function freshDb(language: Language): Database {
  const sqlite = new BetterSqlite3(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '..', '..', 'drizzle') });
  ensureDefaults(db, language);
  return db as unknown as Database;
}

interface Plan {
  turning: DateString;
  expStart: DateString;
  expDays: number;
}

/**
 * Die deutschen Rohdaten, bevor sie übersetzt werden: nach dem Wendepunkt etwas bessere Tage, im
 * Selbstversuch deutlich bessere mit Natur, eine zweite Skala und ein Eintrag heute Morgen.
 */
function shape(data: SampleData, today: DateString, plan: Plan): SampleData {
  const random = createRandom(7);
  const expEnd = addDaysToDateString(plan.expStart, plan.expDays - 1);
  const roughStart = addDaysToDateString(today, -325);
  const roughEnd = addDaysToDateString(roughStart, 16);
  const entries = data.entries.map((entry) => {
    const activities = [...entry.activities];
    const month = Number(entry.date.slice(5, 7));
    const during = entry.date >= plan.expStart && entry.date <= expEnd;
    // Mehr Streuung als die eingebauten Daten: dunkle Monate schwerer, Sommer leichter, eine schwierige
    // Phase im Frühjahr, nach dem Wendepunkt und im Selbstversuch etwas besser, die letzten Wochen gut.
    let score = levelOf(entry.mood) - 0.6 + (random.next() - 0.5) * 2;
    score += month === 11 || month === 12 || month <= 2 ? -0.35 : month >= 5 && month <= 8 ? 0.3 : 0;
    if (entry.date >= roughStart && entry.date <= roughEnd) score -= 1.6;
    if (random.chance(0.06)) score -= 1.6;
    if (entry.date >= plan.turning) score += 0.3;
    if (during) score += 1.4;
    if (entry.date >= addDaysToDateString(plan.expStart, -21) && entry.date < plan.expStart) score -= 0.25;
    if (entry.date >= addDaysToDateString(today, -21)) score += 0.35;
    const level = Math.min(5, Math.max(1, Math.round(score)));
    if (during && !activities.includes('Natur') && random.chance(0.85)) activities.push('Natur');
    // Gefühle und Notiz passend zur neuen Stimmung, sonst stünde „Richtig guter Tag“ an einem schlechten
    const pool = [...FEELINGS[level >= 5 ? 'high' : level >= 4 ? 'mid' : 'low']];
    const feelings: string[] = [];
    for (let n = 1 + Math.floor(random.next() * 3); n > 0 && pool.length; n--) feelings.push(pool.splice(Math.floor(random.next() * pool.length), 1)[0]!);
    const rest = activities.filter((name) => !ALL_FEELINGS.has(name));
    activities.length = 0;
    activities.push(...feelings, ...rest);
    const note = entry.note === null ? null : noteFor(random, activities, level);
    const badSleep = activities.includes('Schlecht');
    const anxiety = Math.min(5, Math.max(1, Math.round(6 - level + (badSleep ? 0.8 : 0) + (random.next() - 0.5) * 2.2)));
    const scales = entry.scales.map((scale) => ({ ...scale, value: Math.min(5, Math.max(1, Math.round(level * 0.7 + 1.1 + (random.next() - 0.5) * 2 - (badSleep ? 0.8 : 0)))) }));
    if (random.chance(0.62)) scales.push({ name: 'Angst', value: anxiety });
    return { ...entry, mood: LEVEL[level] as string, activities, scales, note: entry.time < '18:00' ? entry.note : note };
  });
  entries.push({
    line: entries.length + 2,
    date: today,
    time: '08:10',
    mood: 'Gut',
    activities: ['Entspannt', 'Gut', 'Sonnig', 'zu Hause'],
    scales: [{ name: SAMPLE_SCALE.name, value: 4 }, { name: 'Angst', value: 2 }],
    noteTitle: null,
    note: '__MORNING__',
    photos: [],
  });
  return { ...data, entries };
}

function health(entries: SampleData['entries'], today: DateString, plan: Plan) {
  const random = createRandom(11);
  // Eigener Zufall für Schlafzeiten und -phasen, damit Schritte, Schlaf und Puls gleich bleiben
  const details = createRandom(23);
  const expEnd = addDaysToDateString(plan.expStart, plan.expDays - 1);
  const levels = new Map<string, { level: number; sleep: string; nature: boolean }>();
  for (const entry of entries) {
    if (entry.time < '18:00') continue;
    const sleep = ['Gut', 'Mäßig', 'Schlecht'].find((name) => entry.activities.includes(name)) ?? 'Mäßig';
    levels.set(entry.date, { level: levelOf(entry.mood), sleep, nature: entry.activities.includes('Natur') });
  }
  const days = [];
  for (let i = 420; i >= 1; i--) {
    const date = addDaysToDateString(today, -i);
    const day = levels.get(date);
    if (!day || random.chance(0.05)) continue;
    const during = date >= plan.expStart && date <= expEnd;
    const sleepMean = (day.sleep === 'Gut' ? 455 : day.sleep === 'Schlecht' ? 365 : 415) + (day.level - 3.7) * 24;
    const sleepMinutes = Math.round(random.normal(sleepMean, 26, 250, 560));
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const awake = Math.round(details.normal(day.sleep === 'Schlecht' ? 42 : 22, 9, 4, 90));
    const deep = Math.round(sleepMinutes * details.normal(0.12 + (day.level - 3) * 0.025, 0.025, 0.05, 0.25));
    const rem = Math.round(sleepMinutes * details.normal(0.21 + (day.level - 3) * 0.015, 0.03, 0.1, 0.3));
    const start = Math.round(details.normal((weekend ? -20 : -65) + (day.sleep === 'Schlecht' ? 35 : 0) - (day.level - 3.7) * 12, 22, -180, 120));
    days.push({
      date,
      steps: Math.round(random.normal(5600 + (day.level - 3.7) * 2600 + (day.nature ? 3500 : 0) + (during ? 2500 : 0), 2300, 900, 21000)),
      sleep_minutes: sleepMinutes,
      deep_minutes: deep,
      rem_minutes: rem,
      light_minutes: sleepMinutes - deep - rem,
      awake_minutes: awake,
      sleep_start: start,
      sleep_end: start + sleepMinutes + awake,
      resting_hr: Math.round(random.normal(day.sleep === 'Schlecht' ? 65 : 60, 2, 52, 74)),
      exercise_minutes: random.chance(during ? 0.8 : 0.08 + 0.06 * day.level) ? Math.round(random.normal(38, 10, 15, 90)) : 0,
      synced_at: `${date}T21:00:00.000Z`,
    });
  }
  return days;
}

test('Sicherungen für die Store-Aufnahmen', () => {
  const out = process.env.STORE_SAMPLE_OUT;
  if (!out) throw new Error('STORE_SAMPLE_OUT fehlt');
  mkdirSync(out, { recursive: true });
  const today = todayDate();
  const plan: Plan = { turning: addDaysToDateString(today, -215), expStart: addDaysToDateString(today, -255), expDays: 21 };

  const only = process.env.STORE_SAMPLE_LANGS?.split(',');
  for (const language of LANGS.filter((lang) => !only || only.includes(lang))) {
    const [scaleName, turningTitle, experimentTitle, morningNote, talkingPoints] = EXTRA[language];
    const german = shape(generateSample({ seed: 42, today, days: 540 }), today, plan);
    if (language === 'de') console.log('Stimmungen', [1, 2, 3, 4, 5].map((l) => german.entries.filter((e) => levelOf(e.mood) === l).length));
    const translation = language === 'de' ? null : language === 'en' ? ENGLISH : contentTranslation(language);
    let data = translation ? translateSample(german, translation) : german;
    data = {
      ...data,
      entries: data.entries.map((entry) => ({
        ...entry,
        note: entry.note === '__MORNING__' ? morningNote : entry.note,
        scales: entry.scales.map((scale) => (scale.name === 'Angst' ? { ...scale, name: scaleName } : scale)),
      })),
    };

    const db = freshDb(language);
    createScale(db, { name: scaleName, min: 1, max: 5 });
    applySample(db, data, language);
    createTurningPoint(db, { date: plan.turning, title: turningTitle });
    const experiment = createExperiment(db, { title: experimentTitle, start_date: plan.expStart, days: plan.expDays, check_in: true }, today);
    for (let i = 0; i < plan.expDays; i++) {
      const date = addDaysToDateString(plan.expStart, i);
      db.insert(schema.experimentDays).values({ experiment_id: experiment.id, date, kept: i % 7 !== 3 }).run();
    }
    restoreHealthDays(db, health(german.entries, today, plan));
    updateSettings(db, {
      design_seasons: false,
      design_festivals: false,
      health_in_backup: true,
      // Mit STORE_SAMPLE_REMINDER=HH:MM kommt die Erinnerung zu dieser Uhrzeit, für die Aufnahme der Benachrichtigung
      reminder_enabled: !!process.env.STORE_SAMPLE_REMINDER,
      reminder_times: ['08:00', process.env.STORE_SAMPLE_REMINDER ?? '13:00', '20:30'],
    } as never);
    const payload = buildExport(db, '1.3.0');
    writeFileSync(path.join(out, `daylight-${language}.json`), JSON.stringify(payload));

    // Der PDF-Bericht als HTML, wie die App ihn druckt; die Store-Grafik zeigt seine erste Seite.
    const catalog = buildCatalog({ moods: listMoods(db, { includeArchived: true }), groups: listGroups(db, { includeArchived: true }), activities: listActivities(db, { includeArchived: true }), scales: listScales(db, { includeArchived: true }) } as never);
    const source: ReportSource = { entries: listEntryDetails(db), health: listHealthDays(db), turningPoints: listTurningPoints(db), catalog, today };
    const report = buildReport(source, { ...defaultReportOptions(source), period: '90', name: '', talkingPoints });
    const t = (key: string, values?: Record<string, unknown>) => i18n.t(key, { ...values, lng: language }) as string;
    writeFileSync(path.join(out, `report-${language}.html`), renderReportHtml(report, t, (id) => activityLabel(catalog, id), language));
    console.log(language, payload.entries.length, 'Einträge', payload.health_days?.length, 'Gesundheitstage');
  }
});
