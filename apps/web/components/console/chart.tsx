"use client";

/*
 * Console chart primitive — the reusable, token-styled trend chart other data
 * pages inherit (Costs seeds it). Recharts under the hood, but styled DOWN to
 * warg's tokens so it reads custom (Linear-restrained), never the generic
 * dashboard look:
 *   - colors resolved from CSS variables (one accent + neutrals), theme-aware
 *   - hairline horizontal grid only, no vertical grid, no axis lines
 *   - JBM mono numerics, faint ticks
 *   - NO animation (a data page viewed constantly — motion would be noise; see
 *     the console doctrine + Emil's frequency rule), so it snaps on data refresh
 *   - a custom minimal tooltip, not Recharts' boxed default
 * Functional motion only: the hover crosshair + active dot are feedback, not
 * decoration, and there's no enter/refresh animation to gate behind reduced
 * motion.
 */

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Rgb = string;
interface TokenColors {
  accent: Rgb;
  border: Rgb;
  muted: Rgb;
  faint: Rgb;
  card: Rgb;
}

const FALLBACK: TokenColors = {
  accent: "rgb(91 91 214)",
  border: "rgb(232 233 236)",
  muted: "rgb(138 144 154)",
  faint: "rgb(180 185 194)",
  card: "rgb(255 255 255)",
};

/** Resolve warg's semantic tokens to concrete rgb() so Recharts (SVG) can use
 *  them; re-reads when the theme flips. Tokens, never literals. */
export function useTokenColors(): TokenColors {
  const { resolvedTheme } = useTheme();
  const [colors, setColors] = useState<TokenColors>(FALLBACK);
  useEffect(() => {
    const s = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => {
      const raw = s.getPropertyValue(name).trim();
      return raw ? `rgb(${raw})` : fallback;
    };
    setColors({
      accent: v("--accent", FALLBACK.accent),
      border: v("--border", FALLBACK.border),
      muted: v("--muted-foreground", FALLBACK.muted),
      faint: v("--faint-foreground", FALLBACK.faint),
      card: v("--card", FALLBACK.card),
    });
  }, [resolvedTheme]);
  return colors;
}

export interface ChartPoint {
  t: string;
  value: number;
  /** Extra rows surfaced in the tooltip, e.g. { calls: "412" }. */
  meta?: { label: string; value: string }[];
}

export function TrendChart({
  data,
  variant = "area",
  height = 176,
  formatX,
  formatValue,
  formatTick,
  ariaLabel,
}: {
  data: ChartPoint[];
  variant?: "area" | "line";
  height?: number;
  formatX: (iso: string) => string;
  formatValue: (n: number) => string;
  /** Axis ticks want fewer digits than the tooltip (a tick is a landmark, not a
   *  reading) — pass a coarser formatter here; defaults to formatValue. */
  formatTick?: (n: number) => string;
  ariaLabel?: string;
}) {
  const c = useTokenColors();
  // Recharts measures the DOM; render a sized placeholder until mounted so SSR
  // and first paint don't mismatch (and reduced-motion users see a stable box).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div style={{ height }} aria-hidden className="w-full" />;
  }

  // One font. Time labels and money values both read as normal text, so both
  // axes are Inter (sans). Mono is reserved for literal code/keys/expressions,
  // which an axis label is not. (DESIGN §3.)
  const xTick = { fontSize: 11, fill: c.faint, fontFamily: "var(--font-sans)" };
  const yTick = { fontSize: 11, fill: c.faint, fontFamily: "var(--font-sans)" };
  const common = (
    <>
      {/* The Linear Insights register: FINE DASHED horizontal rules (a solid
          hairline grid reads like ledger paper; dashes read like guides) and
          the value axis on the RIGHT, where the eye lands after reading the
          shape left→right. No vertical grid, no axis lines. */}
      <CartesianGrid stroke={c.border} strokeDasharray="2 5" vertical={false} />
      <XAxis
        dataKey="t"
        tickFormatter={formatX}
        tickLine={false}
        axisLine={false}
        tick={xTick}
        minTickGap={28}
        tickMargin={8}
      />
      <YAxis
        orientation="right"
        width={52}
        tickFormatter={formatTick ?? formatValue}
        tickLine={false}
        axisLine={false}
        tick={yTick}
        tickMargin={8}
      />
      <Tooltip
        cursor={{ stroke: c.border, strokeWidth: 1 }}
        content={<ChartTooltip formatX={formatX} formatValue={formatValue} />}
        isAnimationActive={false}
      />
    </>
  );

  return (
    <div role="img" aria-label={ariaLabel} className="w-full">
      <ResponsiveContainer width="100%" height={height}>
        {variant === "area" ? (
          <AreaChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: 6 }}>
            {common}
            <Area
              type="monotone"
              dataKey="value"
              stroke={c.accent}
              strokeWidth={1.5}
              fill={c.accent}
              fillOpacity={0.06}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 3, fill: c.accent, stroke: c.card, strokeWidth: 2 }}
            />
          </AreaChart>
        ) : (
          <LineChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: 6 }}>
            {common}
            <Line
              type="monotone"
              dataKey="value"
              stroke={c.accent}
              strokeWidth={1.5}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 3, fill: c.accent, stroke: c.card, strokeWidth: 2 }}
            />
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

/* Bar variant — the "Growth" register from the metric-card references: rounded
 * accent bars, hairline horizontal grid only, same tooltip family. Own component
 * (not a TrendChart variant) because bars carry different margins/radii. */
export function BarTrendChart({
  data,
  height = 176,
  formatX,
  formatValue,
  formatTick,
  ariaLabel,
}: {
  data: ChartPoint[];
  height?: number;
  formatX: (iso: string) => string;
  formatValue: (n: number) => string;
  formatTick?: (n: number) => string;
  ariaLabel?: string;
}) {
  const c = useTokenColors();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) {
    return <div style={{ height }} aria-hidden className="w-full" />;
  }
  const tick = { fontSize: 11, fill: c.faint, fontFamily: "var(--font-sans)" };
  return (
    <div role="img" aria-label={ariaLabel} className="w-full">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: 6 }} barCategoryGap="28%">
          {/* Same Insights register as TrendChart: dashed guides, right axis. */}
          <CartesianGrid stroke={c.border} strokeDasharray="2 5" vertical={false} />
          <XAxis
            dataKey="t"
            tickFormatter={formatX}
            tickLine={false}
            axisLine={false}
            tick={tick}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            orientation="right"
            width={40}
            tickFormatter={formatTick ?? formatValue}
            tickLine={false}
            axisLine={false}
            tick={tick}
            tickMargin={8}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: c.border, opacity: 0.35 }}
            content={<ChartTooltip formatX={formatX} formatValue={formatValue} />}
            isAnimationActive={false}
          />
          {/* Slim, fully-capped bars (Linear's are near-pill sticks) — cap the
              width so a sparse window (one bucket) never renders a slab. */}
          <Bar
            dataKey="value"
            fill={c.accent}
            fillOpacity={0.85}
            radius={[3, 3, 0, 0]}
            maxBarSize={14}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* Minimal tooltip — a hairline card (a real floating container earns its border),
 * accent value in sans. Replaces the boxed Recharts default so it stays on-system. */
function ChartTooltip({
  active,
  payload,
  label,
  formatX,
  formatValue,
}: {
  active?: boolean;
  payload?: { payload: ChartPoint }[];
  label?: string;
  formatX: (iso: string) => string;
  formatValue: (n: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    /* The Insights tooltip is a compact PILL, not a stat card: swatch · label ·
       value on one line ("Medium 1 100%"). Meta rows stack beneath if present. */
    <div className="pointer-events-none rounded-md border border-border-strong bg-card px-2 py-1.5 shadow-[0_2px_8px_rgb(16_18_23_/_0.06)]">
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <span aria-hidden className="h-2 w-2 rounded-[3px] bg-accent" />
        <span className="text-[11px] text-muted">{formatX(label ?? point.t)}</span>
        <span className="text-[12px] font-medium tabular-nums text-foreground">
          {formatValue(point.value)}
        </span>
      </div>
      {point.meta?.map((m) => (
        <div key={m.label} className="mt-1 flex items-center gap-3 text-[11px] text-muted">
          <span>{m.label}</span>
          <span className="ml-auto tabular-nums text-secondary">{m.value}</span>
        </div>
      ))}
    </div>
  );
}
