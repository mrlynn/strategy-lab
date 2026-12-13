/**
 * The app's mark: the "Chart in a Flask" icon, the same artwork as the
 * desktop app icon (apps/desktop/assets/icon.svg), cropped to its tile.
 * A mint flask holding a market line and an apricot bubble, on indigo.
 */
export function AppMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="100 100 824 824"
      style={{ flexShrink: 0, display: "block" }}
    >
      <rect x="100" y="100" width="824" height="824" rx="185" fill="#343369" />
      <g
        fill="none"
        stroke="#8BD5BA"
        strokeWidth={58}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M422 258 C438 304 432 334 405 366 L324 452 C277 505 255 547 255 595 C255 666 306 716 377 716 H647 C718 716 769 666 769 595 C769 547 747 505 700 452 L619 366 C592 334 586 304 602 258" />
        <path d="M396 256 H628" />
        <path d="M344 626 L426 562 L503 600 L603 514 L671 550" strokeWidth={34} />
      </g>
      <circle cx="548" cy="448" r="30" fill="#F2B18F" />
    </svg>
  );
}
