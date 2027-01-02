import { describe, expect, it } from "vitest";
import { SANKEY_TOP_N, buildSankeyGraph, reconcileBreakdown, spreadLabelYs } from "./sankey-flow-utils";

describe("buildSankeyGraph", () => {
  it("支出は上位5件 + その他 + 残り（貯蓄）に集約する", () => {
    const income = [{ name: "給与", amount: 1000 }];
    const expense = [
      { name: "住宅", amount: 100 },
      { name: "食費", amount: 90 },
      { name: "通信費", amount: 80 },
      { name: "水道・光熱費", amount: 70 },
      { name: "自動車", amount: 60 },
      { name: "日用品", amount: 50 },
      { name: "交際費", amount: 40 },
    ];
    const g = buildSankeyGraph(income, expense);
    expect(g.expenseNodes.map((n) => n.name)).toEqual([
      "住宅",
      "食費",
      "通信費",
      "水道・光熱費",
      "自動車",
      "その他",
      "残り（貯蓄）",
    ]);
    expect(g.expenseNodes.find((n) => n.name === "その他")?.amount).toBe(90);
    expect(g.expenseNodes.find((n) => n.name === "残り（貯蓄）")?.amount).toBe(510);
    expect(g.flow).toBe(1000);
  });

  it("net > 0 は支出列合計が totalIncome と一致する", () => {
    const g = buildSankeyGraph(
      [{ name: "給与", amount: 1000 }],
      [{ name: "食費", amount: 400 }],
    );
    expect(g.expenseNodes.at(-1)).toEqual({ name: "残り（貯蓄）", amount: 600 });
    const sum = g.expenseNodes.reduce((s, n) => s + n.amount, 0);
    expect(sum).toBe(g.totalIncome);
  });

  it("net < 0 は左列に貯蓄取り崩しを足し、flow = totalExpense", () => {
    const g = buildSankeyGraph(
      [{ name: "給与", amount: 1000 }],
      [{ name: "住宅", amount: 1500 }],
    );
    expect(g.incomeNodes.find((n) => n.name === "貯蓄取り崩し")?.amount).toBe(500);
    const sum = g.incomeNodes.reduce((s, n) => s + n.amount, 0);
    expect(sum).toBe(g.totalExpense);
    expect(g.flow).toBe(1500);
  });

  it("amount <= 0 の要素は無視する", () => {
    const g = buildSankeyGraph(
      [{ name: "給与", amount: 0 }],
      [{ name: "食費", amount: -10 }],
    );
    expect(g.incomeNodes).toEqual([]);
    expect(g.expenseNodes).toEqual([]);
    expect(SANKEY_TOP_N).toBe(5);
  });
});

describe("reconcileBreakdown", () => {
  it("足りない分は「内訳なし」を足して累計と一致する", () => {
    const r = reconcileBreakdown(
      [
        { name: "給与", amount: 400 },
        { name: "未分類", amount: 100 },
      ],
      1000,
    );
    expect(r.at(-1)).toEqual({ name: "内訳なし", amount: 500 });
    expect(r.reduce((s, d) => s + d.amount, 0)).toBe(1000);
  });

  it("超過分は比例縮小して累計と一致する", () => {
    const r = reconcileBreakdown(
      [
        { name: "給与", amount: 600 },
        { name: "未分類", amount: 600 },
      ],
      900,
    );
    expect(r.find((d) => d.name === "内訳なし")).toBeUndefined();
    expect(r.reduce((s, d) => s + d.amount, 0)).toBeCloseTo(900, 6);
    expect(r[0]?.amount).toBeCloseTo(450, 6);
  });

  it("累計が 0 以下なら空にする", () => {
    expect(reconcileBreakdown([{ name: "給与", amount: 100 }], 0)).toEqual([]);
  });

  it("明細が皆無なら全額を「内訳なし」にする", () => {
    expect(reconcileBreakdown([], 1000)).toEqual([{ name: "内訳なし", amount: 1000 }]);
  });
});

describe("spreadLabelYs", () => {
  it("昇順・間隔 >= minGap・[top, bottom] に収まる", () => {
    const targets = [30, 40, 50, 60, 70, 80, 499];
    const snapshot = targets.slice();
    const ys = spreadLabelYs(targets, 34, 22, 498);
    expect(targets).toEqual(snapshot);
    expect(ys).toHaveLength(7);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(34);
    }
    expect(ys[0]).toBeGreaterThanOrEqual(22);
    expect(ys[ys.length - 1]).toBeLessThanOrEqual(498);
  });
});
