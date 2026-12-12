import { init } from "./sqlite";
import { query } from "../scripts/search.cjs";
let ready;
self.onmessage = async ({ data: { id, params } }) => {
  try {
    await (ready ??= init());
    self.postMessage({
      id,
      result: query(new URL("https://localhost/?" + params)),
    });
  } catch (error) {
    console.error(error);
    self.postMessage({ id, error: String(error) });
  }
};
