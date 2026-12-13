import { LabMark, type LabMarkAnimation } from "../brand/LabMark";

/**
 * The app's mark: the "Chart in a Flask" icon, the same artwork as the
 * desktop app icon (apps/desktop/assets/icon.svg), cropped to its tile.
 * Still by default; see LabMark for the animated states.
 */
export function AppMark({
  size = 28,
  animation,
  hover,
}: {
  size?: number;
  animation?: LabMarkAnimation;
  hover?: boolean;
}) {
  return <LabMark size={size} animation={animation} hover={hover} />;
}
