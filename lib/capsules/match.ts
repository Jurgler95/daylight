/** What tells one letter from another across journals, whose ids mean nothing to each other. */
interface CapsuleIdentity {
  id: number;
  written_on: string;
  open_on: string;
  body: string;
  created_at: string;
}

const keyOf = (capsule: CapsuleIdentity) => JSON.stringify([capsule.written_on, capsule.open_on, capsule.body]);

/**
 * The stored letter each incoming one is, by the incoming id: same text, same day written, same day
 * to open. Each stored letter is given away once, so of two letters that read the same neither gets
 * lost; the one sealed at the same moment goes first.
 */
export function matchCapsules<T extends CapsuleIdentity>(stored: readonly T[], incoming: readonly CapsuleIdentity[]): Map<number, T> {
  const free = new Map<string, T[]>();
  for (const capsule of stored) {
    const same = free.get(keyOf(capsule));
    if (same) same.push(capsule);
    else free.set(keyOf(capsule), [capsule]);
  }
  const matches = new Map<number, T>();
  const take = (capsule: CapsuleIdentity, fits: (own: T) => boolean) => {
    const same = free.get(keyOf(capsule)) ?? [];
    const at = same.findIndex(fits);
    if (at >= 0) matches.set(capsule.id, same.splice(at, 1)[0]!);
  };
  for (const capsule of incoming) take(capsule, (own) => own.created_at === capsule.created_at);
  for (const capsule of incoming) if (!matches.has(capsule.id)) take(capsule, () => true);
  return matches;
}

/** Stored letters a replace deletes: every one the file does not bring again. */
export function capsulesLost(stored: readonly (CapsuleIdentity & { opened_at: string | null })[], incoming: readonly CapsuleIdentity[]): { unread: number; opened: number } {
  const kept = new Set([...matchCapsules(stored, incoming).values()].map((capsule) => capsule.id));
  const lost = stored.filter((capsule) => !kept.has(capsule.id));
  const opened = lost.filter((capsule) => capsule.opened_at !== null).length;
  return { unread: lost.length - opened, opened };
}

interface AnsweredItem {
  capsule_id: number;
  kind: string;
  text: string;
  outcome: string | null;
  answer: string | null;
}

/**
 * Stored letters a replace takes back a step: the file brings them, but closed again, or without a
 * tick or an answer given here since. What the file knows more of is no loss.
 */
export function capsulesReset<T extends CapsuleIdentity & { opened_at: string | null }>(
  stored: { capsules: readonly T[]; items: readonly AnsweredItem[] },
  incoming: { capsules: readonly (CapsuleIdentity & { opened_at: string | null })[]; items: readonly AnsweredItem[] },
): number {
  const matches = matchCapsules(stored.capsules, incoming.capsules);
  /** What was ticked and answered in one letter; two lines that read the same stay apart by their order. */
  const given = (items: readonly AnsweredItem[], id: number) => {
    const seen = new Map<string, number>();
    return items
      .filter((item) => item.capsule_id === id)
      .map((item) => {
        const line = JSON.stringify([item.kind, item.text]);
        const nth = seen.get(line) ?? 0;
        seen.set(line, nth + 1);
        return { line: `${line}${nth}`, value: item.outcome || item.answer ? JSON.stringify([item.outcome ?? '', item.answer ?? '']) : null };
      });
  };
  return incoming.capsules.filter((capsule) => {
    const own = matches.get(capsule.id);
    if (!own || own.opened_at === null) return false;
    if (capsule.opened_at === null) return true;
    const brought = new Map(given(incoming.items, capsule.id).map((item) => [item.line, item.value]));
    return given(stored.items, own.id).some((item) => item.value !== null && item.value !== brought.get(item.line));
  }).length;
}
