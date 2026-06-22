"use client";

/*
 * WIRE CONVERGENCE - the integrations hero's signature visual.
 *
 * Real connector app-icons float on the left and right, joined by thin curved
 * wires that converge inward onto the warg mark at the center: the page's whole
 * thesis in one image - every action flows through warg. The wires draw in on
 * load (stroke-dashoffset, CSS, off the main thread) and the tiles + center pop;
 * reduced motion lands on the resolved drawn state.
 *
 * The SVG uses a 0..100 viewBox with preserveAspectRatio="none" so its path
 * coordinates line up exactly with the percentage-positioned HTML tiles, while
 * vector-effect="non-scaling-stroke" keeps the stroke a constant hairline. This
 * is deliberately structured (declarative nodes + paths) so a .riv can replace
 * it later without touching the page.
 */

import { useInViewOnce } from "@/components/marketing/product/primitives";
import { BrandMark } from "@/app/console/settings/brand-marks";

type WireNode = { name: string; side: "left" | "right"; y: number };

/* Real connector logos: the live four plus four from the roadmap set. */
const NODES: WireNode[] = [
  { name: "Stripe", side: "left", y: 16 },
  { name: "GitHub", side: "left", y: 39 },
  { name: "Shopify", side: "left", y: 61 },
  { name: "Postgres", side: "left", y: 84 },
  { name: "Slack", side: "right", y: 16 },
  { name: "Notion", side: "right", y: 39 },
  { name: "Linear", side: "right", y: 61 },
  { name: "Datadog", side: "right", y: 84 },
];

const CX = 50;
const CY = 50;
const LX = 11;
const RX = 89;

/** A gentle cubic from a connector tile inward to the center node. */
function pathFor(n: WireNode): string {
  const ix = n.side === "left" ? LX : RX;
  const dir = Math.sign(CX - ix); // +1 from the left, -1 from the right
  const sx = ix + dir * 4; // start just inside the tile, toward center
  const c1x = ix + (CX - ix) * 0.5;
  const c2x = CX - dir * 9; // flatten into the node horizontally
  const ex = CX - dir * 2.5; // tuck under the center tile
  return `M ${sx} ${n.y} C ${c1x} ${n.y}, ${c2x} ${CY}, ${ex} ${CY}`;
}

export function WireConvergence() {
  const { ref, inView } = useInViewOnce<HTMLDivElement>("-8%");
  return (
    <div ref={ref} aria-hidden className="relative mx-auto w-full max-w-4xl">
      <div className="relative aspect-[16/11] sm:aspect-[2/1]">
        {/* Soft accent glow at the convergence point. */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: "radial-gradient(circle, rgb(var(--accent) / 0.13), transparent 70%)" }}
        />

        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
        >
          <defs>
            {/* Symmetric horizontal gradient: quiet grey at the edges, indigo at
             * the center, so every wire reads as flowing into warg. One accent. */}
            <linearGradient id="warg-wire-grad" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="rgb(var(--muted-foreground))" stopOpacity="0.16" />
              <stop offset="0.5" stopColor="rgb(var(--accent))" stopOpacity="0.7" />
              <stop offset="1" stopColor="rgb(var(--muted-foreground))" stopOpacity="0.16" />
            </linearGradient>
          </defs>
          {NODES.map((n, i) => (
            <path
              key={n.name}
              d={pathFor(n)}
              pathLength={1}
              stroke="url(#warg-wire-grad)"
              strokeWidth={1.25}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className={inView ? "warg-wire" : undefined}
              style={{
                ["--wire-delay" as string]: `${140 + i * 90}ms`,
                strokeDasharray: 1,
                strokeDashoffset: inView ? undefined : 1,
              }}
            />
          ))}
        </svg>

        {/* Connector tiles, positioned to match each wire endpoint. */}
        {NODES.map((n, i) => (
          <div
            key={n.name}
            className={inView ? "warg-pop" : undefined}
            style={{
              position: "absolute",
              left: `${n.side === "left" ? LX : RX}%`,
              top: `${n.y}%`,
              transform: "translate(-50%, -50%)",
              ["--pop-delay" as string]: `${i * 70}ms`,
              opacity: inView ? undefined : 0,
            }}
          >
            <BrandMark name={n.name} size="md" />
          </div>
        ))}

        {/* The convergence point: the warg mark. */}
        <div
          className={inView ? "warg-pop" : undefined}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            ["--pop-delay" as string]: "660ms",
            opacity: inView ? undefined : 0,
          }}
        >
          <div className="grid h-16 w-16 place-items-center rounded-2xl border border-border bg-card shadow-[0_6px_24px_-8px_rgb(var(--accent)/0.4)]">
            <span className="font-mono text-[16px] font-medium tracking-tight">
              <span className="text-accent">//</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
