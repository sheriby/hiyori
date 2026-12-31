// Reactive pagination composable wrapping layoutPages, pageObserver, and turnPage.
import { onBeforeUnmount, onMounted, watch, type Ref } from "vue";
import { layoutPages, pageObserver, turnPage } from "../services/pagination.ts";

/**
 * Bind `.page-body` pagination and ResizeObserver lifecycle to a Vue component.
 */
export function usePageBook(
  bodyRef: Ref<HTMLElement | null>,
  depsGetter?: (() => unknown) | Ref<unknown>,
) {
  let observed: HTMLElement | null = null;

  function syncObserver(el: HTMLElement | null) {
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

  function turn(direction: number) {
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
