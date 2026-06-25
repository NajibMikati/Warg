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
  ariaLabel,
}: {
  data: ChartPoint[];
  variant?: "area" | "line";
  height?: number;
  formatX: (iso: string) => string;
  formatValue: (n: number) => string;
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

  const gridId = "chart-grid";
  const axisTick = { fontSize: 10.5, fill: c.faint, fontFamily: "var(--font-mono)" };
  const common = (
    <>
      <CartesianGrid stroke={c.border} strokeDasharray="0" vertical={false} />
      <XAxis
        dataKey="t"
        tickFormatter={formatX}
        tickLine={false}
        axisLine={false}
        tick={axisTick}
        minTickGap={28}
        tickMargin={8}
      />
      <YAxis
        width={48}
        tickFormatter={formatValue}
        tickLine={false}
        axisLine={false}
        tick={axisTick}
        tickMargin={6}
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
          <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gridId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={c.accent} stopOpacity={0.16} />
                <stop offset="100%" stopColor={c.accent} stopOpacity={0} />
              </linearGradient>
            </defs>
            {common}
            <Area
              type="monotone"
              dataKey="value"
              stroke={c.accent}
              strokeWidth={1.5}
              fill={`url(#${gridId})`}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 3, fill: c.accent, stroke: c.card, strokeWidth: 2 }}
            />
          </AreaChart>
        ) : (
          <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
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

/* Minimal tooltip — a hairline card, mono numerics, accent value. Replaces the
 * boxed Recharts default so the chart stays on-system. */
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
    <div className="pointer-events-none min-w-[120px] rounded-md border border-border-strong bg-card px-2.5 py-2">
      <div className="mb-1 font-mono text-[10.5px] uppercase tracking-wide text-faint">
        {formatX(label ?? point.t)}
      </div>
      <div className="font-mono text-[13px] font-medium tabular-nums text-accent">
        {formatValue(point.value)}
      </div>
      {point.meta?.map((m) => (
        <div key={m.label} className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
          <span>{m.label}</span>
          <span className="ml-auto font-mono tabular-nums text-secondary">{m.value}</span>
        </div>
      ))}
    </div>
  );
}
