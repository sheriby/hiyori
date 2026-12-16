// Singleton Dictionary Surface & Modal Dialog Registry.
// Routes lookup requests between the full-page DictionaryView and the modal LexiconDialog.

let pageHandle = null;
let dialogHandle = null;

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

export function openLexicon(query = "", id, reading) {
  if (dialogHandle?.isOpen()) {
    dialogHandle.openQuery(query, id, reading);
    return;
  }
  if (document.querySelector("dialog[open]")) {
    dialogHandle?.openModal(query, id, reading);
    return;
  }
  if (pageHandle) {
    pageHandle.openQuery(query, id, reading);
    return;
  }
  dialogHandle?.openModal(query, id, reading);
}

export function quickLookup(query = "") {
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
  dialogHandle?.close();
}
