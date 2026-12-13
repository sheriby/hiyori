type Fields = Record<string, unknown>;

function record(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function emptyProgress() {
  return {
    version: 1,
    stars: [] as string[], done: [] as number[], points: [] as number[], heard: [] as string[],
    skills: { hear: {}, recall: {} },
    review: {}, mistakes: {}, days: {}, groups: {}, grammarReview: {},
    daily: {}, sessions: {}, history: {},
  };
}

function decode(raw: string) {
  const input: unknown = JSON.parse(raw);
  if (!record(input) || ("version" in input && input.version !== 1)) return null;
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
  const state = { ...defaults, ...input };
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
  return state;
}

export function openProgress(storage: () => Storage, key: string) {
  function load() {
    try {
      const raw = storage().getItem(key);
      return raw === null ? emptyProgress() : decode(raw);
    } catch {
      return null;
    }
  }
  const loaded = load();
  const state = loaded ?? emptyProgress();
  return {
    state,
    readOnly: !loaded,
    save() {
      if (!loaded) return false;
      try {
        storage().setItem(key, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
  };
}
