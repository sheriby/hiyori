// Reactive pagination composable wrapping layoutPages, pageObserver, and turnPage.
import { onBeforeUnmount, onMounted, watch } from "vue";
import { layoutPages, pageObserver, turnPage } from "../services/pagination.js";

/**
 * Bind `.page-body` pagination and ResizeObserver lifecycle to a Vue component.
 *
 * @param {import("vue").Ref<HTMLElement | null>} bodyRef - Ref to the `.page-body` container.
 * @param {() => unknown} [depsGetter] - Optional reactive getter whose changes trigger re-layout.
 */
export function usePageBook(bodyRef, depsGetter) {
  let observed = null;

  function syncObserver(el) {
    if (observed && observed !== el) {
      pageObserver.unobserve(observed);
      observed = null;
    }
    if (el && observed !== el) {
      pageObserver.observe(el);
      observed = el;
    }
  }

  function relayout(anchor = 0) {
    const el = bodyRef?.value || null;
    syncObserver(el);
    if (el) layoutPages(el, anchor);
  }

  function turn(direction) {
    turnPage(direction, bodyRef?.value || undefined);
  }

  onMounted(() => {
    relayout(0);
  });

  watch(
    () => [
      bodyRef?.value,
      typeof depsGetter === "function" ? depsGetter() : depsGetter?.value,
    ],
    () => {
      relayout(0);
    },
    { flush: "post" },
  );

  onBeforeUnmount(() => {
    if (observed) {
      pageObserver.unobserve(observed);
      observed = null;
    }
  });

  return { relayout, turn };
}
