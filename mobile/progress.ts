type Snapshot = Record<string, string | null>;
interface Bridge {
  load(): Promise<Record<string, string>>;
  write(changes: Snapshot): Promise<void>;
}

// Batch the previous value and its replacement into one atomic native edit.
// A transient write failure surfaces once and keeps unwritten changes queued
// so subsequent saves recover automatically once storage is writable again.
export async function nativeProgress(bridge: Bridge, legacy: Pick<Storage, "getItem">) {
  const loaded = await bridge.load();
  const values: Record<string, string | null> = Object.assign(Object.create(null), loaded);
  let pending: Snapshot | null = null;
  let failedChanges: Snapshot | null = null;
  let failure: unknown;
  let ready: Promise<void> = Promise.resolve();

  function enqueue(key: string, value: string | null) {
    if (failure) {
      const err = failure;
      failure = undefined;
      throw err;
    }
    if (!pending) {
      pending = {};
      ready = ready
        .catch(() => {})
        .then(async () => {
          const changes: Snapshot = { ...(failedChanges || {}), ...(pending || {}) };
          pending = null;
          try {
            await bridge.write(changes);
            failedChanges = null;
          } catch (error) {
            failedChanges = { ...(failedChanges || {}), ...changes };
            failure = error;
            throw error;
          }
        });
      ready.catch(() => {});
    }
    values[key] = value;
    pending[key] = value;
  }

  return {
    getItem(key: string) {
      if (Object.prototype.hasOwnProperty.call(values, key)) {
        return values[key];
      }
      return legacy.getItem(key);
    },
    setItem(key: string, value: string) {
      enqueue(key, String(value));
    },
    removeItem(key: string) {
      enqueue(key, null);
    },
    flush: () => ready,
  };
}
