export interface SankeyDatum {
  name: string;
  amount: number;
}

export interface SankeyFlowGraph {
  incomeNodes: SankeyDatum[];
  expenseNodes: SankeyDatum[];
  totalIncome: number;
  totalExpense: number;
  flow: number;
}

export const SANKEY_TOP_N = 5;

export function buildSankeyGraph(income: SankeyDatum[], expense: SankeyDatum[]): SankeyFlowGraph {
  const validIncome = income.filter((d) => d.amount > 0).map((d) => ({ ...d }));
  const validExpense = expense.filter((d) => d.amount > 0).map((d) => ({ ...d }));

  const totalIncome = validIncome.reduce((s, d) => s + d.amount, 0);
  const totalExpense = validExpense.reduce((s, d) => s + d.amount, 0);
  const net = totalIncome - totalExpense;
  const flow = Math.max(totalIncome, totalExpense);

  const incomeNodes = validIncome.sort((a, b) => b.amount - a.amount);
  if (net < 0) incomeNodes.push({ name: "貯蓄取り崩し", amount: -net });

  const sortedExpense = validExpense.sort((a, b) => b.amount - a.amount);
  const top = sortedExpense.slice(0, SANKEY_TOP_N);
  const restSum = sortedExpense.slice(SANKEY_TOP_N).reduce((s, d) => s + d.amount, 0);
  const expenseNodes = top.slice();
  if (restSum > 0) expenseNodes.push({ name: "その他", amount: restSum });
  if (net > 0) expenseNodes.push({ name: "残り（貯蓄）", amount: net });

  return { incomeNodes, expenseNodes, totalIncome, totalExpense, flow };
}

/**
 * 内訳合計を累計 total に合わせる。
 * 足りない分（明細の無い月など）は「内訳なし」を足し、超過分は比例縮小する。
 */
export function reconcileBreakdown(items: SankeyDatum[], total: number): SankeyDatum[] {
  if (total <= 0) return [];
  const valid = items.filter((d) => d.amount > 0);
  const sum = valid.reduce((s, d) => s + d.amount, 0);
  const diff = total - sum;
  if (diff >= 1) return [...valid, { name: "内訳なし", amount: diff }];
  if (diff <= -1) {
    const scale = total / sum;
    return valid.map((d) => ({ ...d, amount: d.amount * scale }));
  }
  return valid;
}

export function spreadLabelYs(targets: number[], minGap: number, top: number, bottom: number): number[] {
  const ys = targets.slice();
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + minGap);
  if (ys.length && ys[ys.length - 1] > bottom) {
    const shift = ys[ys.length - 1] - bottom;
    for (let i = 0; i < ys.length; i++) ys[i] -= shift;
  }
  for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - minGap);
  if (ys.length && ys[0] < top) {
    const shift = top - ys[0];
    for (let i = 0; i < ys.length; i++) ys[i] += shift;
  }
  return ys;
}
