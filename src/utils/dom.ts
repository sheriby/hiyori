// Pure DOM scroll/layout helpers (zero store dependencies).

/**
 * Scroll `box` (or its enclosing `.story-panel` when `box` itself is not
 * scrollable) so that `line` is vertically visible (or centered when `center`
 * is true).
 */
export function followLine(
  box: HTMLElement | null,
  line: HTMLElement | null,
  center = false,
): void {
  if (!box || !line) return;
  const scroller: HTMLElement =
    box.scrollHeight > box.clientHeight + 1
      ? box
      : (box.closest<HTMLElement>(".story-panel") ?? box);
  const area = scroller.getBoundingClientRect();
  const row = line.getBoundingClientRect();
  if (center || row.top < area.top || row.bottom > area.bottom) {
    scroller.scrollTop +=
      row.top - area.top - Math.max(0, (area.height - row.height) / 2);
  }
}
