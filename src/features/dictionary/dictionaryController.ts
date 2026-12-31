// Singleton Dictionary Surface & Modal Dialog Registry.
// Routes lookup requests between the full-page DictionaryView and the modal LexiconDialog.
import { ref } from "vue";
import { sanitizeContext, type MinedContext } from "./dictionaryData.ts";

export interface PageSurfaceHandle {
  openQuery(query?: string, id?: number, reading?: string, context?: MinedContext | null): void;
  focusInput(): void;
}

export interface DialogSurfaceHandle extends PageSurfaceHandle {
  isOpen(): boolean;
  openModal(query?: string, id?: number, reading?: string, context?: MinedContext | null): void;
  close(): void;
}

export interface LookupContextState {
  query: string;
  context: MinedContext;
}

let pageHandle: PageSurfaceHandle | null = null;
let dialogHandle: DialogSurfaceHandle | null = null;

export const lookupContextRef = ref<LookupContextState | null>(null);

export function setLookupContext(query = "", context: unknown = null): void {
  const clean = sanitizeContext(context);
  lookupContextRef.value = clean
    ? { query: String(query ?? "").trim(), context: clean }
    : null;
}

export function clearLookupContext(): void {
  lookupContextRef.value = null;
}

export function registerPageSurface(handle: PageSurfaceHandle): void {
  pageHandle = handle;
}

export function unregisterPageSurface(handle: PageSurfaceHandle): void {
  if (pageHandle === handle) pageHandle = null;
}

export function registerDialog(handle: DialogSurfaceHandle): void {
  dialogHandle = handle;
}

export function unregisterDialog(handle: DialogSurfaceHandle): void {
  if (dialogHandle === handle) dialogHandle = null;
}

export function openLexicon(
  query = "",
  id?: number,
  reading?: string,
  context: unknown = null,
): void {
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

export function quickLookup(query = ""): void {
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

export function closeLexiconDialog(): void {
  clearLookupContext();
  dialogHandle?.close();
}
