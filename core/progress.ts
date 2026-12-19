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

export function encodeProgress(state: ReturnType<typeof emptyProgress>) {
  return encode(state);
}

export function decodeProgress(raw: string, limits?: Catalogue) {
  try {
    return decode(raw, limits);
  } catch {
    return null;
  }
}

function unionStrings(a: readonly string[], b: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...a, ...b]) {
    if (typeof item === "string" && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function unionNumbers(a: readonly number[], b: readonly number[]): number[] {
  return [...new Set([...a, ...b].filter(Number.isInteger))].sort((x, y) => x - y);
}

function cardRank(entry: unknown): [number, number, number] {
  if (!record(entry)) return [0, 0, 0];
  const c = record(entry.card) ? entry.card : null;
  const rev = c && c.last_review != null
    ? (c.last_review instanceof Date ? c.last_review.getTime() : Date.parse(String(c.last_review)))
    : 0;
  const reps = c && Number.isFinite(Number(c.reps)) ? Number(c.reps) : 0;
  const due = Number.isFinite(Number(entry.due)) ? Number(entry.due) : 0;
  return [Number.isFinite(rev) ? rev : 0, reps, due];
}

function pickCard(a: unknown, b: unknown): unknown {
  if (a == null) return b;
  if (b == null) return a;
  const ra = cardRank(a);
  const rb = cardRank(b);
  for (let i = 0; i < 3; i++) {
    if (rb[i] !== ra[i]) return rb[i] > ra[i] ? b : a;
  }
  return a;
}

function mergeCardTable(a: Fields, b: Fields): Fields {
  const out: Fields = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = pickCard(out[k], v);
  }
  return out;
}

function mergeNumberMap(a: Fields, b: Fields): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    for (const [k, v] of Object.entries(src)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) {
        out[k] = Math.max(out[k] ?? 0, n);
      }
    }
  }
  return out;
}

function sessionRank(s: unknown): [number, number, number, number] {
  if (!record(s)) return [0, 0, 0, 0];
  let phaseRank = 0;
  if (record(s.quiz) || s.phase === "quiz") phaseRank = 6;
  else if (s.phase === "reply" || s.phase === "comprehension") phaseRank = 5;
  else if (s.phase === "listen") phaseRank = 4;
  else if (s.phase === "grammar") phaseRank = 3;
  else if (s.phase === "read") phaseRank = 2;
  else if (s.phase === "words" || Number(s.pos) > 0 || s.flip === true) phaseRank = 1;
  const quizIdx = record(s.quiz) && Number.isFinite(Number(s.quiz.idx)) ? Number(s.quiz.idx) : 0;
  const quizAns = record(s.quiz) && Array.isArray(s.quiz.answers) ? s.quiz.answers.length : 0;
  const pos = Number.isFinite(Number(s.pos))
    ? Number(s.pos)
    : Number.isFinite(Number(s.sentence))
      ? Number(s.sentence)
      : Number.isFinite(Number(s.at))
        ? Number(s.at)
        : 0;
  return [phaseRank, quizIdx, quizAns, pos];
}

function pickSession(a: unknown, b: unknown): unknown {
  if (a == null) return b;
  if (b == null) return a;
  const ra = sessionRank(a);
  const rb = sessionRank(b);
  for (let i = 0; i < 4; i++) {
    if (rb[i] !== ra[i]) return rb[i] > ra[i] ? b : a;
  }
  return a;
}

function mergeGroups(a: Fields, b: Fields): Fields {
  const out: Fields = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const ga = record(a[k]) ? a[k] : null;
    const gb = record(b[k]) ? b[k] : null;
    if (!ga) { out[k] = gb; continue; }
    if (!gb) { out[k] = ga; continue; }
    const passedA = Array.isArray(ga.passed) ? (ga.passed as number[]) : [];
    const passedB = Array.isArray(gb.passed) ? (gb.passed as number[]) : [];
    const passed = unionNumbers(passedA, passedB);
    const passedSet = new Set(passed);
    const sessionsA = record(ga.sessions) ? ga.sessions : {};
    const sessionsB = record(gb.sessions) ? gb.sessions : {};
    const sessions: Fields = { ...sessionsA };
    for (const [sk, sv] of Object.entries(sessionsB)) {
      sessions[sk] = pickSession(sessions[sk], sv);
    }
    const actA = typeof ga.active === "number" ? ga.active : null;
    const actB = typeof gb.active === "number" ? gb.active : null;
    let active: number | null = null;
    if (actA != null && actB != null) {
      const aUnpassed = !passedSet.has(actA);
      const bUnpassed = !passedSet.has(actB);
      if (aUnpassed !== bUnpassed) {
        active = aUnpassed ? actA : actB;
      } else if (passedA.length !== passedB.length) {
        active = passedB.length > passedA.length ? actB : actA;
      } else {
        active = Math.max(actA, actB);
      }
    } else {
      active = actA ?? actB;
    }
    const merged: Fields = { passed, sessions };
    if (active != null) merged.active = active;
    out[k] = merged;
  }
  return out;
}

function mergeDays(a: Fields, b: Fields): Fields {
  const out: Fields = {};
  for (const src of [a, b]) {
    for (const [k, v] of Object.entries(src)) {
      if (v === true) {
        if (typeof out[k] !== "number") out[k] = true;
      } else if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        out[k] = typeof out[k] === "number" ? Math.max(out[k] as number, v) : v;
      }
    }
  }
  return out;
}

function mergeDaily(a: Fields, b: Fields): Fields {
  const out: Fields = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const prev = out[k];
    if (!record(prev) || !record(v)) {
      out[k] = v;
      continue;
    }
    if (prev.completed && !v.completed) continue;
    if (v.completed && !prev.completed) {
      out[k] = v;
      continue;
    }
    const ta = Number(prev.at ?? prev.time ?? 0);
    const tb = Number(v.at ?? v.time ?? 0);
    if (ta || tb) {
      out[k] = tb >= ta ? v : prev;
      continue;
    }
    const la = Array.isArray(prev.answers) ? prev.answers.length : Number(prev.idx ?? 0);
    const lb = Array.isArray(v.answers) ? v.answers.length : Number(v.idx ?? 0);
    out[k] = lb > la ? v : prev;
  }
  return out;
}

function mergeTopSessions(a: Fields, b: Fields, doneSet: Set<number>): Fields {
  const out: Fields = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const m = /^[qf](\d+)$/.exec(k);
    if (m && doneSet.has(Number(m[1]))) continue;
    const va = record(a[k]) ? a[k] : null;
    const vb = record(b[k]) ? b[k] : null;
    if (!va) { if (vb) out[k] = vb; continue; }
    if (!vb) { out[k] = va; continue; }
    const ta = Number(va.at ?? va.time ?? 0);
    const tb = Number(vb.at ?? vb.time ?? 0);
    if (ta || tb) {
      out[k] = tb >= ta ? vb : va;
      continue;
    }
    const rankA = [
      Number.isFinite(Number(va.idx)) ? Number(va.idx) : 0,
      Array.isArray(va.answers) ? va.answers.length : 0,
      Number.isFinite(Number(va.pos)) ? Number(va.pos) : 0,
    ];
    const rankB = [
      Number.isFinite(Number(vb.idx)) ? Number(vb.idx) : 0,
      Array.isArray(vb.answers) ? vb.answers.length : 0,
      Number.isFinite(Number(vb.pos)) ? Number(vb.pos) : 0,
    ];
    let pickB = false;
    for (let i = 0; i < 3; i++) {
      if (rankB[i] !== rankA[i]) { pickB = rankB[i] > rankA[i]; break; }
    }
    out[k] = pickB ? vb : va;
  }
  return out;
}

function mergeHistory(a: Fields, b: Fields, doneSet: Set<number>, mergedGroups: Fields): Fields {
  const out: Fields = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = record(a[k]) ? a[k] : null;
    const vb = record(b[k]) ? b[k] : null;
    if (!va) { if (vb) out[k] = vb; continue; }
    if (!vb) { out[k] = va; continue; }
    const ia = Number(va.i ?? -1);
    const ib = Number(vb.i ?? -1);
    const aDone = doneSet.has(ia);
    const bDone = doneSet.has(ib);
    if (aDone !== bDone) {
      out[k] = aDone ? vb : va;
      continue;
    }
    const ta = Number(va.at ?? va.time ?? 0);
    const tb = Number(vb.at ?? vb.time ?? 0);
    if (ta > 0 && tb > 0 && ta !== tb) {
      out[k] = tb > ta ? vb : va;
      continue;
    }
    if (ib !== ia) {
      out[k] = ib > ia ? vb : va;
      continue;
    }
    const sa = Number(va.step ?? 0);
    const sb = Number(vb.step ?? 0);
    if (sb !== sa) {
      out[k] = sb > sa ? vb : va;
      continue;
    }
    const ga = record(mergedGroups[String(ia)]) && Array.isArray((mergedGroups[String(ia)] as Fields).passed)
      ? ((mergedGroups[String(ia)] as Fields).passed as number[]).length
      : 0;
    const gb = record(mergedGroups[String(ib)]) && Array.isArray((mergedGroups[String(ib)] as Fields).passed)
      ? ((mergedGroups[String(ib)] as Fields).passed as number[]).length
      : 0;
    out[k] = gb > ga ? vb : va;
  }
  return out;
}

function mergeWeak(a: Fields | undefined, b: Fields | undefined): Fields | undefined {
  if (!record(a) && !record(b)) return undefined;
  const out: Fields = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys) {
    const va = a && record(a[k]) ? a[k] : null;
    const vb = b && record(b[k]) ? b[k] : null;
    if (!va) { if (vb) out[k] = vb; continue; }
    if (!vb) { out[k] = va; continue; }
    const totalA = Number(va.miss ?? 0) + Number(va.hit ?? 0);
    const totalB = Number(vb.miss ?? 0) + Number(vb.hit ?? 0);
    out[k] = totalB >= totalA ? vb : va;
  }
  return out;
}

function mergeLexicon(a: unknown, b: unknown): Fields | undefined {
  const la = record(a) ? a : null;
  const lb = record(b) ? b : null;
  if (!la && !lb) return undefined;
  const ha = la && Array.isArray(la.history) ? (la.history as string[]) : [];
  const hb = lb && Array.isArray(lb.history) ? (lb.history as string[]) : [];
  const history = unionStrings(hb, ha).slice(0, 50);
  const out: Fields = { history };
  if ((la && record(la.review)) || (lb && record(lb.review))) {
    out.review = mergeCardTable(
      la && record(la.review) ? la.review : {},
      lb && record(lb.review) ? lb.review : {},
    );
  }
  return out;
}

export function mergeProgress(
  a: ReturnType<typeof emptyProgress> & Fields,
  b: ReturnType<typeof emptyProgress> & Fields,
) {
  const done = unionNumbers(a.done || [], b.done || []);
  const doneSet = new Set(done);
  const groups = mergeGroups(a.groups || {}, b.groups || {});
  const merged: ReturnType<typeof emptyProgress> & Fields = {
    ...emptyProgress(),
    version: 2,
    stars: unionStrings(a.stars || [], b.stars || []),
    done,
    points: unionNumbers(a.points || [], b.points || []),
    heard: unionStrings(a.heard || [], b.heard || []),
    topics: unionStrings(a.topics || [], b.topics || []),
    skills: {
      hear: mergeCardTable(a.skills?.hear || {}, b.skills?.hear || {}),
      recall: mergeCardTable(a.skills?.recall || {}, b.skills?.recall || {}),
    },
    review: mergeCardTable(a.review || {}, b.review || {}),
    grammarReview: mergeCardTable(a.grammarReview || {}, b.grammarReview || {}),
    mistakes: { ...(a.mistakes || {}), ...(b.mistakes || {}) },
    days: mergeDays(a.days || {}, b.days || {}),
    groups,
    daily: mergeDaily(a.daily || {}, b.daily || {}),
    sessions: mergeTopSessions(a.sessions || {}, b.sessions || {}, doneSet),
    history: mergeHistory(a.history || {}, b.history || {}, doneSet, groups),
  };
  const weak = mergeWeak(record(a.weak) ? a.weak : undefined, record(b.weak) ? b.weak : undefined);
  if (weak) merged.weak = weak;
  const lexicon = mergeLexicon(a.lexicon, b.lexicon);
  if (lexicon) merged.lexicon = lexicon;
  return merged;
}

export function mergeStudyTimes(
  a: Record<string, number> | null | undefined,
  b: Record<string, number> | null | undefined,
): Record<string, number> {
  return mergeNumberMap(record(a) ? a : {}, record(b) ? b : {});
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
    exportRaw() {
      try { return encode(state); }
      catch { return null; }
    },
    importMerged(incomingRaw: string) {
      try {
        if (protectedVersion || !loaded) return null;
        const incoming = decode(incomingRaw, limits);
        if (!incoming) return null;
        const merged = mergeProgress(state, incoming);
        const encoded = encode(merged);
        if (!commit(encoded)) return null;
        // Followed by reload so all reactive views hydrate from the merged state.
        conflict = true;
        return encoded;
      } catch {
        return null;
      }
    },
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
        Object.entries(old.groups).filter(([id]) => +id >= 24 && (!limits || index(+id, limits.l))),
      ),
      history: Object.fromEntries(
        Object.entries(old.history).filter(([s, h]) => +s > 0 && (!limits || index((h as { i?: number })?.i, limits.l))),
      ),
      sessions: {},
    };
    store.setItem(newKey, encode(next));
    return true;
  } catch {
    return false;
  }
}
