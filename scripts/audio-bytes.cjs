const { createHash } = require("node:crypto");

// Legacy recordings share this exact block of 44 silent MPEG-2 frames.
// Match the entire block so naturally quiet speech and new clips stay intact.
const padding = 44 * 240;
const fingerprint = "5432ba26f0320f16386b3e9367b61f6cf8da55ee20ffd5154c71e632f1627ba6";
function speechBytes(bytes) {
  if (bytes.length <= padding) return bytes;
  const hash = createHash("sha256").update(bytes.subarray(0, padding)).digest("hex");
  return hash === fingerprint ? bytes.subarray(padding) : bytes;
}

module.exports = { speechBytes };
