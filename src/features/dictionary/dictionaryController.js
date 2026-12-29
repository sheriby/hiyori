// Singleton Dictionary Surface & Modal Dialog Registry.
// Routes lookup requests between the full-page DictionaryView and the modal LexiconDialog.
import { ref } from "vue";
import { sanitizeContext } from "./dictionaryData.js";

let pageHandle = null;
let dialogHandle = null;

export const lookupContextRef = ref(null);

export function setLookupContext(query = "", context = null) {
  const clean = sanitizeContext(context);
  lookupContextRef.value = clean
    ? { query: String(query ?? "").trim(), context: clean }
    : null;
}

export function clearLookupContext() {
  lookupContextRef.value = null;
}

export function registerPageSurface(handle) {
  pageHandle = handle;
}

export function unregisterPageSurface(handle) {
  if (pageHandle === handle) pageHandle = null;
}

export function registerDialog(handle) {
  dialogHandle = handle;
}

export function unregisterDialog(handle) {
  if (dialogHandle === handle) dialogHandle = null;
}

export function openLexicon(query = "", id, reading, context = null) {
  const clean = sanitizeContext(context);
  setLookupContext(query, clean);
  if (dialogHandle?.isOpen()) {
    dialogHandle.openQuery(query, id, reading, clean);
    return;
  }
  if (document.querySelector("dialog[open]")) {
    dialogHandle?.openModal(query, id, reading, clean);
    return;
  }
  if (pageHandle) {
    pageHandle.openQuery(query, id, reading, clean);
    return;
  }
  dialogHandle?.openModal(query, id, reading, clean);
}

export function quickLookup(query = "") {
  clearLookupContext();
  if (dialogHandle?.isOpen()) {
    dialogHandle.focusInput();
    return;
  }
  if (pageHandle && !document.querySelector("dialog[open]")) {
    pageHandle.focusInput();
    return;
  }
  openLexicon(query);
}

export function closeLexiconDialog() {
  clearLookupContext();
  dialogHandle?.close();
}
