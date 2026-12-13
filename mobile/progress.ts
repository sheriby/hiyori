type Snapshot = Record<string, string>;
interface Bridge {
  load(): Promise<Snapshot>;
  write(changes: Snapshot): Promise<void>;
}

// Batch the previous value and its replacement into one atomic native edit.
export async function nativeProgress(bridge: Bridge, legacy: Pick<Storage,"getItem">) {
  const values = await bridge.load();
  let pending: Snapshot | null = null;
  let failure: unknown;
  let ready = Promise.resolve();
  return {
    getItem(key: string) {
      return values[key] ?? legacy.getItem(key);
    },
    setItem(key: string, value: string) {
      if (failure) throw failure;
      if (!pending) {
        pending = {};
        ready = ready.then(async () => {
          const changes = pending!;
          pending = null;
          await bridge.write(changes);
        });
        ready.catch(error => { failure = error; });
      }
      values[key] = pending[key] = value;
    },
    flush: () => ready,
  };
}
