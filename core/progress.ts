type Fields = Record<string, unknown>;

function record(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function emptyProgress() {
  return {
    version: 2,
    stars: [] as string[], done: [] as number[], points: [] as number[], heard: [] as string[],
    topics: [] as string[],
    skills: { hear: {}, recall: {} },
    review: {}, mistakes: {}, days: {}, groups: {}, grammarReview: {},
    daily: {}, sessions: {}, history: {},
  };
}

// Integrity check for accidental corruption, not an authenticity guarantee.
function checksum(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

// FSRS cards account for most of a mature learner's data. Store their fixed
// fields once per schema, keeping incomplete or extended records verbatim.
const fields = ["stability", "difficulty", "elapsed_days", "scheduled_days",
  "reps", "lapses", "learning_steps", "state"] as const;

function pack(table: Fields) {
  const rows: Fields = {};
  for (const key of Object.keys(table)) {
    const row = table[key];
    rows[key] = row;
    if (!record(row) || Object.keys(row).length !== 3 || !record(row.card)) continue;
    const {level, due, card} = row;
    if (Object.keys(card).length !== fields.length + 2 || !Number.isFinite(level) ||
        !Number.isFinite(due) || !fields.every(k => Number.isFinite(card[k]))) continue;
    const reviewed = card.last_review instanceof Date ? card.last_review.getTime() : Date.parse(String(card.last_review));
    const cardDue = card.due instanceof Date ? card.due.getTime() : Date.parse(String(card.due));
    if (Number.isFinite(reviewed) && cardDue === due)
      rows[key] = [level, due, reviewed, ...fields.map(k => card[k])];
  }
  return rows;
}

function unpack(table: unknown) {
  if (!record(table)) return;
  for (const key of Object.keys(table)) {
    const row = table[key];
    if (!Array.isArray(row)) continue;
    if (row.length !== fields.length + 3 || !row.every(Number.isFinite)) throw Error("Invalid card");
    const [level, due, reviewed] = row;
    const card: Fields = {due: new Date(due).toISOString(), last_review: new Date(reviewed).toISOString()};
    fields.forEach((name, i) => card[name] = row[i+3]);
    table[key] = {level, due, card};
  }
}

function encode(state: ReturnType<typeof emptyProgress>) {
  const payload = JSON.stringify({
    ...state,
    review: pack(state.review),
    grammarReview: pack(state.grammarReview),
    skills: {...state.skills, hear: pack(state.skills.hear), recall: pack(state.skills.recall)},
  });
  return JSON.stringify({ version: 2, catalogue: 2, checksum: checksum(payload), payload });
}

interface Catalogue {
  w: number; g: number; l: number;
  sections: number[]; lines: Record<string, number[]>;
}
function index(value: unknown, length: number) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length;
}
function validStar(id: string, limits: Catalogue) {
  if (/^x[0-9]+$/.test(id)) return true;
  const line = /^((?:n\d+-)?[slp])(\d+)-(\d+)$/.exec(id);
  if (line) return index(+line[3], limits.lines[line[1]]?.[+line[2]]);
  return /^[wgl]\d+$/.test(id) && index(+id.slice(1), limits[id[0] as "w"|"g"|"l"]);
}
function validQuiz(q: unknown) {
  return record(q) && Array.isArray(q.qs) && q.qs.every(record) &&
    index(q.idx, q.qs.length + 1) && Array.isArray(q.answers);
}

function decode(raw: string, limits?: Catalogue) {
  const envelope: unknown = JSON.parse(raw);
  if (!record(envelope)) return null;
  let input = envelope;
  if (envelope.version === 2) {
    const payload = envelope.payload;
    if (envelope.catalogue !== 2 || typeof payload !== "string" || checksum(payload) !== envelope.checksum) return null;
    const parsed: unknown = JSON.parse(payload);
    if (!record(parsed) || parsed.version !== 2) return null;
    unpack(parsed.review);
    unpack(parsed.grammarReview);
    if (record(parsed.skills)) {
      unpack(parsed.skills.hear);
      unpack(parsed.skills.recall);
    }
    input = parsed;
  } else if ("version" in envelope && envelope.version !== 1) return null;
  const defaults = emptyProgress();
  for (const [key, initial] of Object.entries(defaults)) {
    if (!(key in input) || key === "version") continue;
    const value = input[key];
    if (Array.isArray(initial)) {
      if (!Array.isArray(value)) return null;
      const numeric = key === "done" || key === "points";
      if (!value.every(item => numeric ? Number.isInteger(item) : typeof item === "string")) return null;
    } else if (!record(value)) return null;
  }
  const state = { ...defaults, ...input, version: defaults.version };
  if (!record(state.skills.hear) || !record(state.skills.recall)) return null;
  for (const group of Object.values(state.groups)) {
    if (!record(group) || !Array.isArray(group.passed) ||
        !group.passed.every(Number.isInteger) || !record(group.sessions) ||
        !Object.values(group.sessions).every(record)) return null;
  }
  for (const table of [state.review, state.grammarReview, state.skills.hear,
    state.skills.recall, state.mistakes, state.history, state.sessions, state.daily]) {
    if (!Object.values(table).every(record)) return null;
  }
  if ("weak" in input && !record(input.weak)) return null;
  if ("lexicon" in input && (!record(input.lexicon) ||
      !Array.isArray(input.lexicon.history) || ("review" in input.lexicon && !record(input.lexicon.review)))) return null;
  if (limits) {
    if (!state.stars.every(id => validStar(id, limits)) ||
        !state.done.every(i => index(i, limits.l)) ||
        !state.points.every(i => index(i, limits.g))) return null;
    for (const table of [state.review, state.skills.hear, state.skills.recall, state.grammarReview]) {
      const size = table === state.grammarReview ? limits.g : limits.w;
      if (!Object.keys(table).every(k => index(+k, size))) return null;
    }
    for (const row of Object.values(state.history))
      if (!record(row) || !index(row.i, limits.l)) return null;
    for (const [id, group] of Object.entries(state.groups)) {
      const count = limits.sections[+id];
      if (!count || !record(group) || !Array.isArray(group.passed) || !record(group.sessions) ||
          !group.passed.every(n => index(n, count)) || new Set(group.passed).size !== group.passed.length ||
          (group.active != null && !index(group.active, count))) return null;
      for (const [n, session] of Object.entries(group.sessions))
        if (!index(+n, count) || !record(session) || (session.quiz && !validQuiz(session.quiz))) return null;
    }
  }
  return state;
}

type Slot = "manual" | "previous";
type Store = Pick<Storage, "getItem" | "setItem"> & { flush?(): Promise<void> };
export function openProgress(storage: () => Store, key: string, limits?: Catalogue) {
  let raw: string | null = null;
  let protectedVersion = false;
  let conflict = false;
  function load() {
    try {
      raw = storage().getItem(key);
      if (raw === null) return emptyProgress();
      const header = JSON.parse(raw);
      protectedVersion = record(header) && (
        ("version" in header && ![1, 2].includes(Number(header.version))) ||
        (header.version === 2 && header.catalogue !== 2)
      );
      return decode(raw, limits);
    } catch {
      return null;
    }
  }
  const loaded = load();
  const state = loaded ?? emptyProgress();
  const slotKey = (slot: Slot) => key + "-" + slot;
  function snapshot(slot: Slot) {
    try {
      const copy = JSON.parse(storage().getItem(slotKey(slot)) ?? "null");
      if (copy && Number.isFinite(copy.time) && typeof copy.raw === "string" && decode(copy.raw, limits))
        return { time: Number(copy.time), raw: String(copy.raw) };
    } catch { /* Invalid snapshots cannot be restored. */ }
    return null;
  }
  function unchanged() {
    if (conflict) return false;
    conflict = raw !== storage().getItem(key);
    return !conflict;
  }
  function write(slot: Slot, content: string) {
    storage().setItem(slotKey(slot), JSON.stringify({ time: Date.now(), raw: content }));
  }
  function commit(next: string) {
    if (!unchanged()) return false;
    if (raw === next) return true;
    if (raw !== null) {
      if (loaded) write("previous", raw);
      else storage().setItem(key + "-damaged", raw);
    }
    storage().setItem(key, next);
    raw = next;
    return true;
  }
  return {
    state,
    readOnly: !loaded,
    flush: () => storage().flush?.() ?? Promise.resolve(),
    get conflict() { return conflict; },
    save() {
      try { return !!loaded && commit(encode(state)); }
      catch { return false; }
    },
    backup() {
      try {
        if (!loaded || !unchanged()) return false;
        write("manual", encode(state));
        return true;
      } catch { return false; }
    },
    backupTime(slot: Slot) { return protectedVersion ? null : snapshot(slot)?.time; },
    restore(slot: Slot) {
      try {
        const copy = snapshot(slot);
        if (protectedVersion || !copy || !commit(copy.raw)) return false;
        // A restore is followed by reload. Invalidate this writer immediately.
        conflict = true;
        return true;
      } catch { return false; }
    },
  };
}

// Carry over stable word/grammar/kana/activity records when moving from N5 v2 to N5 v3,
// while isolating v2 broadcast-club lesson/section/sentence bookmarks.
export function migrateV2ToV3(storage: () => Store, oldKey: string, newKey: string, limits?: Catalogue) {
  try {
    const store = storage();
    if (store.getItem(newKey) !== null) return false;
    const raw = store.getItem(oldKey);
    if (!raw) return false;
    const old = decode(raw);
    if (!old) return false;
    const next = {
      ...old,
      stars: old.stars.filter((id) => {
        if (/^[wgx]/.test(id)) return !limits || validStar(id, limits);
        const m = /^([lp])(\d+)/.exec(id);
        if (!m) return false;
        const ok = m[1] === "l" ? +m[2] >= 24 : +m[2] >= 96;
        return ok && (!limits || validStar(id, limits));
      }),
      done: old.done.filter((i) => i >= 24 && (!limits || index(i, limits.l))),
      groups: Object.fromEntries(
        Object.entries(old.groups).filter(([id]) => +id >= 24),
      ),
      history: Object.fromEntries(
        Object.entries(old.history).filter(([s]) => +s > 0),
      ),
      sessions: {},
    };
    store.setItem(newKey, encode(next));
    return true;
  } catch {
    return false;
  }
}
