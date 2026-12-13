/**
 * Motion tokens for the Strategy Lab mark. Every logo animation in the app uses
 * these, so the timing feels like one hand made it: quick, decelerating
 * entrances, slow even loops, and nothing that bounces for the sake of it.
 */
export const easing = {
  /** Entrances: fast start, long soft landing (ease-out-quint). */
  enter: "cubic-bezier(0.22, 1, 0.36, 1)",
  /** Lines drawing themselves: even acceleration and settle. */
  draw: "cubic-bezier(0.65, 0, 0.35, 1)",
  /** Loops that rise and fall, like a bubble in liquid. */
  float: "cubic-bezier(0.45, 0, 0.55, 1)",
  /** The bubble's arrival: the one place with a hint (4%) of overshoot. */
  pop: "cubic-bezier(0.34, 1.3, 0.64, 1)",
} as const;

export const duration = {
  /** Hover and focus responses. */
  micro: 240,
  /** One stroke drawing in. */
  draw: 700,
  /** The whole intro, start to settled. */
  intro: 1300,
  /** One loop of the "brewing" (working) state. */
  brew: 2400,
} as const;

/** Before showing a loader, wait this long so quick loads never flash it. */
export const loaderDelay = 180;
