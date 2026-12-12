let db;
export async function init() {
  importScripts("sql-wasm-browser.js");
  const SQL = await self.initSqlJs();
  const response = await fetch("dictionary.bin");
  if (!response.ok) throw Error("Missing dictionary");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  db = new SQL.Database(
    new Uint8Array(await new Response(stream).arrayBuffer()),
  );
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
