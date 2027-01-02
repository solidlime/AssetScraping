"use client";

import { useMemo, useRef, useState } from "react";
import { getCategoryColor, semanticColors } from "../../lib/colors";
import { formatCurrency } from "../../lib/format";
import { buildSankeyGraph, spreadLabelYs, type SankeyDatum } from "./sankey-flow-utils";

export interface SankeyFlowProps {
  income: SankeyDatum[];
  expense: SankeyDatum[];
}

const W = 1000;
const H = 520;
const GAP = 12;
const PADY = 10;
const LX = 146;
const LW = 18;
const L_TEXT_X = 132;
const CX0 = 392;
const CW = 140;
const CENTER_H = 170;
const RX = 738;
const RW = 18;
const R_TEXT_X = 800;
const LABEL_GAP = 34;

const rd = (n: number) => Math.round(n * 100) / 100;

function ribbon(x0: number, a0: number, a1: number, x1: number, b0: number, b1: number) {
  const mx = (x0 + x1) / 2;
  return (
    `M${rd(x0)},${rd(a0)} C${rd(mx)},${rd(a0)} ${rd(mx)},${rd(b0)} ${rd(x1)},${rd(b0)} ` +
    `L${rd(x1)},${rd(b1)} C${rd(mx)},${rd(b1)} ${rd(mx)},${rd(a1)} ${rd(x0)},${rd(a1)} Z`
  );
}

function nodeColor(name: string, side: "income" | "expense"): string {
  if (name === "残り（貯蓄）") return semanticColors.balancePositive;
  if (name === "貯蓄取り崩し") return semanticColors.balanceNegative;
  if (name === "内訳なし" || name === "未分類") return getCategoryColor("未分類");
  if (side === "income") return getCategoryColor("収入");
  return getCategoryColor(name);
}

const pct = (v: number, total: number) => `${(total ? (v / total) * 100 : 0).toFixed(1)}%`;
const fmt = (v: number) => formatCurrency(Math.round(v));

interface Tip {
  x: number;
  y: number;
  flip: boolean;
  title: string;
  value: string;
  sub: string;
}

export function SankeyFlow({ income, expense }: SankeyFlowProps) {
  const [hovered, setHovered] = useState<{ kind: "node"; id: string } | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const layout = useMemo(() => {
    const g = buildSankeyGraph(income, expense);
    if (g.flow <= 0) return null;

    const maxN = Math.max(g.incomeNodes.length, g.expenseNodes.length);
    const usable = H - PADY * 2 - GAP * (maxN - 1);
    const scale = usable / g.flow;

    const place = (nodes: SankeyDatum[], side: "income" | "expense") => {
      const colH = nodes.reduce((s, n) => s + n.amount, 0) * scale + GAP * (nodes.length - 1);
      let y = (H - colH) / 2;
      return nodes.map((n) => {
        const h = n.amount * scale;
        const placed = {
          ...n,
          color: nodeColor(n.name, side),
          y0: y,
          y1: y + h,
          cy: y + h / 2,
          h,
        };
        y += h + GAP;
        return placed;
      });
    };
    const left = place(g.incomeNodes, "income");
    const right = place(g.expenseNodes, "expense");

    const cy0 = (H - CENTER_H) / 2;
    const slice = (nodes: typeof left) => {
      let acc = cy0;
      return nodes.map((n) => {
        const h = (n.amount / g.flow) * CENTER_H;
        const s = { y0: acc, y1: acc + h };
        acc += h;
        return s;
      });
    };
    const cLeft = slice(left);
    const cRight = slice(right);
    const labelYs = spreadLabelYs(
      right.map((n) => n.cy),
      LABEL_GAP,
      22,
      H - 22,
    );
    const leftLabelYs = spreadLabelYs(
      left.map((n) => n.cy),
      LABEL_GAP,
      22,
      H - 22,
    );

    return { g, left, right, cLeft, cRight, cy0, labelYs, leftLabelYs };
  }, [income, expense]);

  if (!layout) return null;
  const { g, left, right, cLeft, cRight, cy0, labelYs, leftLabelYs } = layout;

  const activeId = hovered?.kind === "node" ? hovered.id : null;
  // 収支マイナス時は左列に「貯蓄取り崩し」が入り中央は総支出になる
  const flowLabel = g.totalIncome >= g.totalExpense ? "総収入" : "総支出";
  const linkOpacity = (src: string, dst: string) =>
    activeId === null ? 0.22 : src === activeId || dst === activeId ? 0.5 : 0.06;
  const nodeOpacity = (id: string) =>
    activeId === null ? 1 : id === activeId ? 1 : 0.35;

  const pos = (e: React.MouseEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0, flip: false };
    const raw = e.clientX - rect.left;
    // 右半分では左側に出す（カード外へのはみ出しを避ける）
    const flip = raw > rect.width * 0.6;
    return {
      x: Math.max(0, raw + (flip ? -14 : 14)),
      y: Math.max(0, e.clientY - rect.top - 18),
      flip,
    };
  };
  const nodeTip = (name: string, amount: number) => ({
    title: name,
    value: fmt(amount),
    sub: `${flowLabel}の ${pct(amount, g.flow)}`,
  });
  const enterNode = (id: string, t: { title: string; value: string; sub: string }) => (e: React.MouseEvent) => {
    setHovered({ kind: "node", id });
    setTip({ ...t, ...pos(e) });
  };
  const moveTip = (e: React.MouseEvent) => {
    setTip((prev) => (prev ? { ...prev, ...pos(e) } : prev));
  };
  const leave = () => {
    setHovered(null);
    setTip(null);
  };

  return (
    <div ref={wrapRef} className="relative mt-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="資金の流れ"
        className="block h-auto w-full overflow-visible"
      >
        {left.map((n, i) => (
          <path
            key={`lrl-${i}`}
            d={ribbon(LX + LW, n.y0, n.y1, CX0, cLeft[i].y0, cLeft[i].y1)}
            fill={n.color}
            style={{ fillOpacity: linkOpacity(`L${i}`, "C"), transition: "fill-opacity .12s ease" }}
            onMouseEnter={(e) => {
              setHovered(null);
              const t = nodeTip(n.name, n.amount);
              setTip({ ...t, title: `${n.name} → ${flowLabel}`, ...pos(e) });
            }}
            onMouseMove={moveTip}
            onMouseLeave={leave}
          />
        ))}
        {right.map((n, i) => (
          <path
            key={`rlr-${i}`}
            d={ribbon(CX0 + CW, cRight[i].y0, cRight[i].y1, RX, n.y0, n.y1)}
            fill={n.color}
            style={{ fillOpacity: linkOpacity("C", `R${i}`), transition: "fill-opacity .12s ease" }}
            onMouseEnter={(e) => {
              setHovered(null);
              const t = nodeTip(n.name, n.amount);
              setTip({ ...t, title: `${flowLabel} → ${n.name}`, ...pos(e) });
            }}
            onMouseMove={moveTip}
            onMouseLeave={leave}
          />
        ))}

        {left.map((n, i) => {
          const ly = leftLabelYs[i];
          return (
          <g
            key={`ln-${i}`}
            style={{ opacity: nodeOpacity(`L${i}`), transition: "opacity .12s ease" }}
            onMouseEnter={enterNode(`L${i}`, nodeTip(n.name, n.amount))}
            onMouseMove={moveTip}
            onMouseLeave={leave}
          >
            <rect x={LX} y={rd(n.y0)} width={LW} height={rd(Math.max(n.h, 2))} rx={3} fill={n.color} />
            <rect
              x={LX - 6}
              y={rd(n.y0 - 5)}
              width={LW + 12}
              height={rd(Math.max(n.h + 10, 16))}
              fill="transparent"
            />
            <path
              d={`M ${LX - 2},${rd(n.cy)} L ${L_TEXT_X + 2},${rd(ly)}`}
              fill="none"
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text x={L_TEXT_X} y={rd(ly - 3)} textAnchor="end" className="fill-foreground text-xs font-semibold">
              {n.name}
            </text>
            <text
              x={L_TEXT_X}
              y={rd(ly + 11)}
              textAnchor="end"
              className="fill-muted-foreground text-[11px] tabular-nums"
            >
              {fmt(n.amount)} · {pct(n.amount, g.flow)}
            </text>
          </g>
          );
        })}

        <g
          style={{ opacity: nodeOpacity("C"), transition: "opacity .12s ease" }}
          onMouseEnter={enterNode("C", {
            title: flowLabel,
            value: fmt(g.flow),
            sub: flowLabel === "総収入" ? "左の収入源の合計" : "収入＋貯蓄取り崩しの合計",
          })}
          onMouseMove={moveTip}
          onMouseLeave={leave}
        >
          <rect x={CX0} y={cy0} width={CW} height={CENTER_H} rx={10} fill="var(--color-income)" />
          <text
            x={CX0 + CW / 2}
            y={cy0 + CENTER_H / 2 - 6}
            textAnchor="middle"
            fill="#fff"
            opacity={0.85}
            className="text-xs"
            style={{ letterSpacing: "0.04em" }}
          >
            {flowLabel}
          </text>
          <text
            x={CX0 + CW / 2}
            y={cy0 + CENTER_H / 2 + 20}
            textAnchor="middle"
            fill="#fff"
            className="text-[17px] font-bold tabular-nums"
          >
            {fmt(g.flow)}
          </text>
        </g>

        {right.map((n, i) => {
          const ly = labelYs[i];
          return (
            <g
              key={`rn-${i}`}
              style={{ opacity: nodeOpacity(`R${i}`), transition: "opacity .12s ease" }}
              onMouseEnter={enterNode(`R${i}`, nodeTip(n.name, n.amount))}
              onMouseMove={moveTip}
              onMouseLeave={leave}
            >
              <rect x={RX} y={rd(n.y0)} width={RW} height={rd(Math.max(n.h, 2))} rx={3} fill={n.color} />
              <rect
                x={RX - 6}
                y={rd(n.y0 - 5)}
                width={RW + 12}
                height={rd(Math.max(n.h + 10, 16))}
                fill="transparent"
              />
              <path
                d={`M ${RX + RW + 2},${rd(n.cy)} H ${RX + RW + 10} L ${R_TEXT_X - 12},${rd(ly)} H ${R_TEXT_X - 4}`}
                fill="none"
                stroke="var(--border)"
                strokeWidth={1}
              />
              <text x={R_TEXT_X} y={rd(ly - 4)} className="fill-foreground text-xs font-semibold">
                {n.name}
              </text>
              <text x={R_TEXT_X} y={rd(ly + 11)} className="fill-muted-foreground text-[11px] tabular-nums">
                {fmt(n.amount)} · {pct(n.amount, g.flow)}
              </text>
            </g>
          );
        })}
      </svg>

      {tip && (
        <div
          className="pointer-events-none absolute z-10 min-w-[120px] whitespace-nowrap rounded-lg border bg-card px-3 py-2 text-xs leading-relaxed shadow-lg"
          style={{
            left: tip.x,
            top: tip.y,
            transform: tip.flip ? "translateX(-100%)" : undefined,
          }}
        >
          <div className="font-bold">{tip.title}</div>
          <div className="mt-0.5 text-sm font-bold tabular-nums">{tip.value}</div>
          <div className="text-muted-foreground">{tip.sub}</div>
        </div>
      )}
    </div>
  );
}
