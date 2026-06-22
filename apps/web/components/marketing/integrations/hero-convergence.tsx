"use client";

/*
 * HERO CONVERGENCE - the integrations signature visual.
 *
 * Real connector logos sit on the left and right as big rounded-square tiles,
 * joined by smooth curved bezier wires that converge onto the warg mark at the
 * center. Light pulses flow continuously INWARD along every wire toward the mark
 * (staggered per wire); the center mark breathes as energy arrives. The whole
 * thesis in one image: every action flows through warg.
 *
 * Engineering: the wires + pulses + center glow are drawn on a single <canvas>
 * with requestAnimationFrame (DPR-aware, off the layout/paint path), so it is
 * smooth and never reflows the page. The logo tiles and the warg mark are real
 * DOM overlaid on top, so the marks stay crisp vectors. Two "inputs" drive it,
 * mirroring a Rive state machine so this can be swapped for a real .riv later
 * with no page change:
 *   - inView  : the flow only runs while the hero is on screen (IntersectionObserver)
 *   - hover   : pointer over the visual intensifies + speeds the pulses
 * prefers-reduced-motion renders a single clean static frame (wires + glow), no loop.
 */

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { ConnectorLogo } from "./logo";

type Node = { name: string; x: number; y: number; phase: number };

/* Normalized 0..1 positions inside the visual box. Four logos per side, fanned
 * symmetrically; the warg mark is dead center. phase staggers each wire's pulses. */
const NODES: Node[] = [
  { name: "Stripe", x: 0.12, y: 0.16, phase: 0.0 },
  { name: "GitHub", x: 0.12, y: 0.38, phase: 0.55 },
  { name: "Shopify", x: 0.12, y: 0.62, phase: 0.2 },
  { name: "Postgres", x: 0.12, y: 0.84, phase: 0.75 },
  { name: "Slack", x: 0.88, y: 0.16, phase: 0.35 },
  { name: "Notion", x: 0.88, y: 0.38, phase: 0.9 },
  { name: "Linear", x: 0.88, y: 0.62, phase: 0.1 },
  { name: "Datadog", x: 0.88, y: 0.84, phase: 0.65 },
];
const CENTER = { x: 0.5, y: 0.5 };

const ACCENT = "91, 91, 214"; // #5B5BD6
const GREY = "150, 152, 165";
const PERIOD = 2600; // ms for a pulse to travel a wire

function cubic(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  t: number,
) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

export function HeroConvergence() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const px = (n: { x: number; y: number }) => ({ x: n.x * w, y: n.y * h });

    const drawFrame = (time: number, intensity: number) => {
      ctx.clearRect(0, 0, w, h);
      const C = px(CENTER);

      for (const node of NODES) {
        const N = px(node);
        const c1 = { x: N.x + (C.x - N.x) * 0.45, y: N.y };
        const c2 = { x: C.x - (C.x - N.x) * 0.1, y: C.y };

        // Wire: quiet grey at the logo, indigo as it reaches warg.
        const grad = ctx.createLinearGradient(N.x, N.y, C.x, C.y);
        grad.addColorStop(0, `rgba(${GREY}, 0.14)`);
        grad.addColorStop(1, `rgba(${ACCENT}, ${0.4 + 0.25 * intensity})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(N.x, N.y);
        ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, C.x, C.y);
        ctx.stroke();

        // Inward pulses: two per wire, traveling node -> center, staggered.
        const count = 2;
        const speed = 1 + 0.6 * intensity;
        for (let k = 0; k < count; k++) {
          const offset = k / count + node.phase;
          const t = ((time / PERIOD) * speed + offset) % 1;
          const p = cubic(N, c1, c2, C, t);
          const fade = Math.sin(Math.PI * t); // 0 at the ends, 1 mid-wire
          const r = 2.4 + 1.8 * intensity;
          const alpha = (0.45 + 0.45 * intensity) * fade;
          const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
          rg.addColorStop(0, `rgba(${ACCENT}, ${alpha})`);
          rg.addColorStop(1, `rgba(${ACCENT}, 0)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Center breathe: a soft indigo glow behind the warg mark.
      const breathe = 0.5 + 0.5 * Math.sin(time / 900);
      const gr = (30 + 8 * breathe + 14 * intensity) * 2.2;
      const cg = ctx.createRadialGradient(C.x, C.y, 0, C.x, C.y, gr);
      cg.addColorStop(0, `rgba(${ACCENT}, ${0.16 + 0.12 * breathe + 0.1 * intensity})`);
      cg.addColorStop(1, `rgba(${ACCENT}, 0)`);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(C.x, C.y, gr, 0, Math.PI * 2);
      ctx.fill();
    };

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Reduced motion: one clean static frame, no loop.
    if (reduce) {
      drawFrame(PERIOD * 0.25, 0);
      return () => ro.disconnect();
    }

    let raf = 0;
    let running = false;
    let intensity = 0;
    const startedAt = performance.now();

    const loop = (now: number) => {
      intensity += ((hoverRef.current ? 1 : 0) - intensity) * 0.06;
      drawFrame(now - startedAt, intensity);
      raf = requestAnimationFrame(loop);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !running) {
          running = true;
          raf = requestAnimationFrame(loop);
        } else if (!entry.isIntersecting && running) {
          running = false;
          cancelAnimationFrame(raf);
        }
      },
      { threshold: 0.05 },
    );
    io.observe(wrap);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [reduce]);

  return (
    <div
      ref={wrapRef}
      aria-hidden
      onMouseEnter={() => (hoverRef.current = true)}
      onMouseLeave={() => (hoverRef.current = false)}
      className="relative mx-auto aspect-[16/11] w-full max-w-4xl sm:aspect-[16/8]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {NODES.map((node) => (
        <div
          key={node.name}
          className="absolute"
          style={{ left: `${node.x * 100}%`, top: `${node.y * 100}%`, transform: "translate(-50%, -50%)" }}
        >
          <div className="scale-[0.78] sm:scale-100">
            <ConnectorLogo name={node.name} size={60} />
          </div>
        </div>
      ))}

      {/* The convergence point: the warg mark. */}
      <div
        className="absolute"
        style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}
      >
        <div className="grid h-[68px] w-[68px] place-items-center rounded-[20px] border border-border bg-card shadow-[0_8px_30px_-8px_rgb(var(--accent)/0.5)] sm:h-[80px] sm:w-[80px]">
          <span className="font-mono text-[22px] font-medium tracking-tight text-accent sm:text-[26px]">
            //
          </span>
        </div>
      </div>
    </div>
  );
}
