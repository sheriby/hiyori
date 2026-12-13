type Files = Record<string, string>;

export function audioIndex(paths: string[], list: () => Promise<Files>, convert: (path: string) => string) {
  const bundled = new Set(paths);
  const files: Files = Object.create(null);
  let pending: Promise<void> | undefined;
  let loaded = false;

  function ready() {
    if (loaded) return Promise.resolve();
    return pending ??= list().then(result => {
      Object.assign(files, result);
      loaded = true;
    }).finally(() => { pending = undefined; });
  }

  const available = (path: string) => bundled.has(path) || !!files[path];
  const downloaded = (path: string) => files[path] ? convert(files[path]) : null;
  function source(path: string) {
    if (bundled.has(path)) return path;
    return loaded ? downloaded(path) : ready().then(() => downloaded(path));
  }
  function clear() {
    if (pending) return;
    for (const key of Object.keys(files)) delete files[key];
    loaded = false;
  }
  return { source, available, ready, files, clear };
}
