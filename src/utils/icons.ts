export const paths: Record<string, string> = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  library: '<path d="M3 4h4v16H3zM10 4h4v16h-4zM16 5l4-1 3 15-4 1z"/>',
  pen: '<path d="m14 5 5 5M3 21l5-1L21 7a2 2 0 0 0-4-4L4 16z"/>',
  bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  headphones:
    '<path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/>',
  stop: '<rect x="4" y="4" width="16" height="16" rx="2.5" fill="currentColor" stroke="none"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 3.9a1 1 0 0 1 1.5-.9L21 11.1a1 1 0 0 1 0 1.8L7.5 21a1 1 0 0 1-1.5-.9z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  appearance: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M9 15h6"/>',
  spacebar: '<path d="M3 10v5h18v-5"/>',
  collapseKeyboard: '<path d="m5 9 7 7 7-7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  cards:
    '<rect x="7" y="7" width="14" height="14" rx="2.5"/><path d="M4 16H3V4a1 1 0 0 1 1-1h12v1m-6 9h8m-8 4h5"/>',
  book: '<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1zm0 0v14"/>',
  grammar:
    '<path d="M12 8v4m-7 4v-3h14v3"/><rect x="8.5" y="2" width="7" height="6" rx="1.5"/><rect x="2" y="16" width="6" height="5" rx="1.5"/><rect x="16" y="16" width="6" height="5" rx="1.5"/>',
  test: '<path d="M12 3H6a2 2 0 0 0-2 2v15h15v-7M8 8h3m-3 5h2m3-2 7-7 2 2-7 7-3 1z"/>',
  speaker:
    '<path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  route:
    '<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M8 5h7a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h7"/>',
};

export function icon(k: string): string {
  return (
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
    (paths[k] || "") +
    "</svg>"
  );
}
