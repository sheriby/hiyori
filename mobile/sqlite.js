let db;
export async function init() {
  importScripts("sql-wasm-browser.js");
  const SQL = await self.initSqlJs();
  const response = await fetch("dictionary.bin");
  if (!response.ok) throw Error("Missing dictionary");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const bytes = new Uint8Array(DICTIONARY_BYTES);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      throw Error("词库大小异常");
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  if (offset !== bytes.length) throw Error("词库大小异常");
  db = new SQL.Database(bytes);
}
export function open() {
  return {
    prepare(sql) {
      function read(params, one) {
        const statement = db.prepare(sql);
        try {
          statement.bind(params);
          const rows = [];
          while (statement.step()) {
            const row = statement.getAsObject();
            if (one) return row;
            rows.push(row);
          }
          return one ? undefined : rows;
        } finally {
          statement.free();
        }
      }
      return {
        get: (...args) => read(args, true),
        all: (...args) => read(args, false),
      };
    },
  };
}
