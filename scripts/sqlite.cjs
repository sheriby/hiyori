const fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const root = path.resolve(__dirname, "../lexicon");
let db;
function open() {
  if (db) return db;
  const gz = path.join(root, "ja-zh.sqlite.gz");
  const filename = path.join(
    root,
    "cache-" + fs.statSync(gz).mtimeMs + ".sqlite",
  );
  if (!fs.existsSync(filename)) {
    const temp = filename + "." + process.pid;
    fs.writeFileSync(temp, zlib.gunzipSync(fs.readFileSync(gz)));
    fs.renameSync(temp, filename);
  }
  db = new (require("node:sqlite").DatabaseSync)(filename, { readOnly: true });
  return db;
}
module.exports = { open };
