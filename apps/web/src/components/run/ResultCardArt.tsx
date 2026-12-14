import {
  BRAND,
  BUBBLE,
  CHART_PATH,
  FLASK_BOX,
  FLASK_PATH,
  LIP_PATH,
} from "@/components/brand/brand";
import { SEAL_RING } from "@/lib/lab-report";
import type { Spark } from "@/lib/result-card";

/**
 * The shareable result image, drawn for next/og (Satori): plain flexbox and
 * inline styles only, no MUI. 1200 × 630, the size every social site and chat
 * app previews well. Light and dark versions share one layout.
 */

export const CARD_W = 1200;
export const CARD_H = 630;

export interface CardFigure {
  label: string;
  value: string;
  /** Second line, such as "SPY +71.2%". */
  vs?: string;
  tone?: "gain" | "loss" | null;
}

export interface ResultCardData {
  dark: boolean;
  runLabel: string;
  title: string;
  subtitle: string;
  figures: CardFigure[];
  spark: Spark | null;
  benchmark: string;
  sealed: boolean;
  /** The seal, drawn separately with SealArt, as a data: URL. */
  sealSrc?: string | null;
  footer: string;
}

/** The seal's size on the card, and the size it is drawn at (2x, for crisp edges). */
export const SEAL_ON_CARD = 176;
export const SEAL_PX = SEAL_ON_CARD * 2;

const palette = (dark: boolean) =>
  dark
    ? {
        bg: "#161618",
        sheet: "#1F1F22",
        grid: "rgba(235,235,245,0.045)",
        text: "#F5F5F7",
        muted: "rgba(235,235,245,0.62)",
        faint: "rgba(235,235,245,0.14)",
        ink: BRAND.indigoLight,
        line: BRAND.mint,
        bench: "rgba(235,235,245,0.42)",
        gain: "#30D158",
        loss: "#FF453A",
        gradient: `linear-gradient(90deg, ${BRAND.indigoLight} 0%, ${BRAND.mint} 58%, ${BRAND.apricot} 100%)`,
      }
    : {
        bg: "#F5F5F7",
        sheet: "#FFFFFF",
        grid: "rgba(52,51,105,0.045)",
        text: "#1D1D1F",
        muted: "rgba(60,60,67,0.72)",
        faint: "rgba(60,60,67,0.14)",
        ink: BRAND.indigo,
        line: BRAND.mintDeep,
        bench: "rgba(60,60,67,0.45)",
        gain: "#248A3D",
        loss: "#D70015",
        gradient: `linear-gradient(90deg, ${BRAND.indigo} 0%, ${BRAND.mint} 58%, ${BRAND.apricot} 100%)`,
      };

function Flask({ size, flask, line }: { size: number; flask: string; line: string }) {
  const h = (size * FLASK_BOX.h) / FLASK_BOX.w;
  return (
    <svg
      width={size}
      height={h}
      viewBox={`${FLASK_BOX.x} ${FLASK_BOX.y} ${FLASK_BOX.w} ${FLASK_BOX.h}`}
    >
      <path
        d={FLASK_PATH}
        fill="none"
        stroke={flask}
        strokeWidth={46}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={LIP_PATH} fill="none" stroke={flask} strokeWidth={46} strokeLinecap="round" />
      <path
        d={CHART_PATH}
        fill="none"
        stroke={line}
        strokeWidth={30}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={BUBBLE.cx} cy={BUBBLE.cy} r={BUBBLE.r} fill={BRAND.apricot} />
    </svg>
  );
}

const TILT = (9 * Math.PI) / 180;

/**
 * The seal, with its ring of words set letter by letter (Satori has no
 * textPath). Satori only turns letters around the right point when the seal is
 * the whole picture, so it is drawn on its own first (see SEAL_PX) and placed
 * on the card as an image.
 */
export function SealArt({
  label,
  ink,
  line,
  size = 176,
}: {
  label: string;
  ink: string;
  line: string;
  size?: number;
}) {
  const k = size / 200;
  const letters = SEAL_RING.split("");
  const r = 81 * k;
  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        display: "flex",
        color: ink,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 4 * k,
          top: 4 * k,
          width: 192 * k,
          height: 192 * k,
          borderRadius: 999,
          border: `${3 * k}px solid ${ink}`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 9 * k,
          top: 9 * k,
          width: 182 * k,
          height: 182 * k,
          borderRadius: 999,
          border: `${1 * k}px solid ${ink}`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 32 * k,
          top: 32 * k,
          width: 136 * k,
          height: 136 * k,
          borderRadius: 999,
          border: `${1 * k}px solid ${ink}`,
        }}
      />
      {letters.map((ch, i) => {
        // Place each letter on the ring, then turn it to face outward.
        // Satori can't nest rotations, so the seal's -9° tilt is added to each letter.
        const a = (i / letters.length) * 2 * Math.PI - TILT;
        const x = size / 2 + r * Math.sin(a);
        const y = size / 2 - r * Math.cos(a);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x - 6 * k,
              top: y - 7 * k,
              width: 12 * k,
              height: 14 * k,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              fontFamily: "Geist Mono",
              fontWeight: 600,
              fontSize: 10.5 * k,
              transform: `rotate(${(a * 180) / Math.PI}deg)`,
            }}
          >
            {ch}
          </div>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 40 * k,
          width: size,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          transform: "rotate(-9deg)",
        }}
      >
        <Flask size={66 * k} flask={ink} line={line} />
        <div
          style={{
            marginTop: 10 * k,
            fontFamily: "Geist Mono",
            fontWeight: 600,
            fontSize: 15 * k,
            letterSpacing: 2 * k,
          }}
        >
          VERIFIED
        </div>
        <div
          style={{
            marginTop: 2 * k,
            fontFamily: "Geist Mono",
            fontWeight: 500,
            fontSize: 9.5 * k,
            letterSpacing: 0.8 * k,
          }}
        >
          {label.toUpperCase()}
        </div>
      </div>
    </div>
  );
}

export const sealColors = (dark: boolean) => {
  const c = palette(dark);
  return { ink: c.ink, line: c.line };
};

export function ResultCardArt(d: ResultCardData) {
  const c = palette(d.dark);
  const chartW = 640;
  const chartH = 150;
  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        display: "flex",
        flexDirection: "column",
        backgroundColor: c.bg,
        fontFamily: "Geist",
        color: c.text,
        padding: 28,
      }}
    >
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          backgroundColor: c.sheet,
          borderRadius: 22,
          overflow: "hidden",
          position: "relative",
          border: `1px solid ${c.faint}`,
          // Faint graph-paper squares, like a page from a lab notebook.
          backgroundImage: `linear-gradient(${c.grid} 1px, transparent 1px), linear-gradient(90deg, ${c.grid} 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
        }}
      >
        <div style={{ height: 6, width: "100%", backgroundImage: c.gradient }} />
        <div
          style={{ flex: 1, display: "flex", flexDirection: "column", padding: "26px 40px 24px" }}
        >
          {/* Masthead */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <Flask size={34} flask={c.ink} line={c.line} />
              <div style={{ marginLeft: 12, fontSize: 22, fontWeight: 600, letterSpacing: -0.3 }}>
                Strategy Lab
              </div>
              <div
                style={{
                  marginLeft: 14,
                  fontFamily: "Geist Mono",
                  fontSize: 15,
                  color: c.muted,
                  letterSpacing: 2,
                }}
              >
                LAB REPORT
              </div>
            </div>
            <div
              style={{
                fontFamily: "Geist Mono",
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: 0.5,
              }}
            >
              {`RUN ${d.runLabel.toUpperCase()}`}
            </div>
          </div>

          {/* Specimen */}
          <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
            <div
              style={{
                fontSize: 46,
                fontWeight: 700,
                letterSpacing: -1.2,
                lineHeight: 1.1,
                maxWidth: 1000,
              }}
            >
              {d.title.length > 48 ? `${d.title.slice(0, 47)}…` : d.title}
            </div>
            <div style={{ marginTop: 10, fontFamily: "Geist Mono", fontSize: 17, color: c.muted }}>
              {d.subtitle}
            </div>
          </div>

          {/* Readings */}
          <div style={{ display: "flex", marginTop: 30 }}>
            {d.figures.map((f, i) => (
              <div
                key={f.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  paddingLeft: i ? 30 : 0,
                  marginLeft: i ? 30 : 0,
                  borderLeft: i ? `1px solid ${c.faint}` : "none",
                }}
              >
                <div
                  style={{
                    fontFamily: "Geist Mono",
                    fontSize: 13,
                    letterSpacing: 1.6,
                    color: c.muted,
                  }}
                >
                  {f.label.toUpperCase()}
                </div>
                <div
                  style={{
                    fontFamily: "Geist Mono",
                    fontSize: 52,
                    fontWeight: 600,
                    letterSpacing: -1.5,
                    marginTop: 4,
                    color: f.tone === "gain" ? c.gain : f.tone === "loss" ? c.loss : c.text,
                  }}
                >
                  {f.value}
                </div>
                {f.vs && (
                  <div
                    style={{ fontFamily: "Geist Mono", fontSize: 16, color: c.muted, marginTop: 2 }}
                  >
                    {f.vs}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Curve + seal */}
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              marginTop: 8,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column" }}>
              {d.spark && (
                <svg width={chartW} height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
                  {d.spark.splitX != null && (
                    <rect
                      x={d.spark.splitX}
                      y={0}
                      width={chartW - d.spark.splitX}
                      height={chartH}
                      fill={c.faint}
                      opacity={0.45}
                    />
                  )}
                  <path d={d.spark.area} fill={c.line} opacity={0.1} />
                  <path
                    d={d.spark.benchmark}
                    fill="none"
                    stroke={c.bench}
                    strokeWidth={2}
                    strokeDasharray="5 5"
                  />
                  <path
                    d={d.spark.strategy}
                    fill="none"
                    stroke={c.line}
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <div
                style={{
                  display: "flex",
                  marginTop: 8,
                  fontFamily: "Geist Mono",
                  fontSize: 13,
                  color: c.muted,
                }}
              >
                <div style={{ display: "flex", alignItems: "center" }}>
                  <div style={{ width: 18, height: 3, backgroundColor: c.line, marginRight: 8 }} />
                  Strategy
                </div>
                <div style={{ display: "flex", alignItems: "center", marginLeft: 22 }}>
                  <div
                    style={{
                      width: 18,
                      height: 0,
                      borderTop: `2px dashed ${c.bench}`,
                      marginRight: 8,
                    }}
                  />
                  {`Holding ${d.benchmark}`}
                </div>
                {d.spark?.splitX != null && (
                  <div style={{ display: "flex", alignItems: "center", marginLeft: 22 }}>
                    <div
                      style={{ width: 14, height: 12, backgroundColor: c.faint, marginRight: 8 }}
                    />
                    Test period
                  </div>
                )}
              </div>
            </div>
            {d.sealed && d.sealSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.sealSrc} width={SEAL_ON_CARD} height={SEAL_ON_CARD} alt="" />
            )}
          </div>

          {/* Conditions */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: 18,
              paddingTop: 14,
              borderTop: `1px solid ${c.faint}`,
              fontFamily: "Geist Mono",
              fontSize: 13,
              color: c.muted,
            }}
          >
            <div style={{ display: "flex" }}>{d.footer}</div>
            <div style={{ display: "flex" }}>A test on past prices, not a prediction.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
