import { BUBBLE, CHART_PATH, FLASK_PATH, LIP_PATH } from "./brand";

/**
 * The flask from the Strategy Lab mark as bare line art (no tile), for use
 * inside an <svg> in the icon's own coordinates (see FLASK_BOX). Colors come
 * from CSS custom properties so the parent can switch them for dark mode:
 * --fa-flask, --fa-line and --fa-bubble.
 *
 * `weight` scales every stroke: 1 is the logo's own heavy line; a watermark
 * reads better as a fine drawing (about 0.4).
 */
export function FlaskArt({
  weight = 1,
  graduations = false,
}: {
  weight?: number;
  graduations?: boolean;
}) {
  const w = 58 * weight;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke="var(--fa-flask)" strokeWidth={w}>
        <path d={FLASK_PATH} />
        <path d={LIP_PATH} />
        {graduations && (
          // Measuring marks, like the printed scale on lab glassware.
          <g strokeWidth={w * 0.55}>
            <path d="M708 586 H742" />
            <path d="M722 628 H742" />
            <path d="M708 670 H742" />
          </g>
        )}
      </g>
      <path d={CHART_PATH} stroke="var(--fa-line)" strokeWidth={34 * weight} />
      <circle
        cx={BUBBLE.cx}
        cy={BUBBLE.cy}
        r={BUBBLE.r * Math.max(0.6, weight)}
        fill="var(--fa-bubble)"
      />
    </g>
  );
}
