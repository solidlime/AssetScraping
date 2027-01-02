import {
  getMfTransactions,
  getMonthlyCategoryTotals,
  getMonthlySummaries,
  getTransactionsByMonth,
} from "@asset-scraping/db";
import { ArrowRightLeft } from "lucide-react";
import { formatCurrency, formatMonth } from "../../lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { SankeyFlow } from "../charts/sankey-flow";
import { reconcileBreakdown, SANKEY_TOP_N, type SankeyDatum } from "../charts/sankey-flow-utils";

function sumAmounts(nodes: SankeyDatum[]): number {
  return nodes.reduce((s, n) => s + n.amount, 0);
}

function aggregate(items: Array<{ key: string; amount: number }>): SankeyDatum[] {
  const map = new Map<string, number>();
  for (const item of items) {
    map.set(item.key, (map.get(item.key) ?? 0) + item.amount);
  }
  return Array.from(map.entries()).map(([name, amount]) => ({ name, amount }));
}

export async function CashFlowSankeyMonth({ month }: { month: string }) {
  const [categoryTotals, transactions] = await Promise.all([
    getMonthlyCategoryTotals(month),
    getTransactionsByMonth(month),
  ]);

  const expense: SankeyDatum[] = categoryTotals
    .filter((c) => c.type === "expense")
    .map((c) => ({ name: c.category, amount: c.totalAmount }));

  const income = aggregate(
    transactions
      .filter((t) => t.type === "income" && !t.isTransfer && !t.isExcludedFromCalculation)
      .map((t) => ({ key: t.subCategory ?? "未分類", amount: t.amount })),
  );

  if (income.length === 0 && expense.length === 0) return null;

  const incomeTotal = sumAmounts(income);
  const expenseTotal = sumAmounts(expense);
  const net = incomeTotal - expenseTotal;
  const desc =
    net < 0
      ? `${formatMonth(month)} — 収入 ${formatCurrency(Math.round(incomeTotal))} ＋ 貯蓄からの補填 ${formatCurrency(Math.round(-net))} ＝ 支出 ${formatCurrency(Math.round(expenseTotal))}`
      : `${formatMonth(month)} — 収入 ${formatCurrency(Math.round(incomeTotal))} は 支出 ${formatCurrency(Math.round(expenseTotal))} と 残り ${formatCurrency(Math.round(net))} に分かれる`;

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={ArrowRightLeft}>資金の流れ</CardTitle>
        <CardDescription>{desc}</CardDescription>
      </CardHeader>
      <CardContent>
        <SankeyFlow income={income} expense={expense} />
        <p className="mt-2 text-xs text-muted-foreground">
          ※ 支出は上位{SANKEY_TOP_N}件＋「その他」に集約（構成比は中央の合計比）
        </p>
      </CardContent>
    </Card>
  );
}

export async function CashFlowSankeyYear({ year }: { year: string }) {
  const [transactions, summaries] = await Promise.all([getMfTransactions(), getMonthlySummaries()]);

  const yearTx = transactions.filter(
    (t) => t.date.startsWith(year) && !t.isExcludedFromCalculation && !t.isTransfer,
  );

  const yearSummaries = summaries.filter((s) => s.month.startsWith(year));
  const yearIncome = yearSummaries.reduce((s, m) => s + m.totalIncome, 0);
  const yearExpense = yearSummaries.reduce((s, m) => s + m.totalExpense, 0);

  const income = reconcileBreakdown(
    aggregate(
      yearTx
        .filter((t) => t.type === "income")
        .map((t) => ({ key: t.subCategory ?? "その他", amount: t.amount })),
    ),
    yearIncome,
  );
  const expense = reconcileBreakdown(
    aggregate(
      yearTx
        .filter((t) => t.type === "expense")
        .map((t) => ({ key: t.category ?? "その他", amount: t.amount })),
    ),
    yearExpense,
  );

  if (income.length === 0 && expense.length === 0) return null;

  const desc = `${year}年（累計） — 収入 ${formatCurrency(Math.round(yearIncome))} → 支出 ${formatCurrency(Math.round(yearExpense))} ・ 残り ${formatCurrency(Math.round(yearIncome - yearExpense))}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={ArrowRightLeft}>資金の流れ</CardTitle>
        <CardDescription>{desc}</CardDescription>
      </CardHeader>
      <CardContent>
        <SankeyFlow income={income} expense={expense} />
        <p className="mt-2 text-xs text-muted-foreground">
          ※ 取引明細が無い期間は「内訳なし」にまとめて表示。支出は上位{SANKEY_TOP_N}件＋「その他」に集約
        </p>
      </CardContent>
    </Card>
  );
}
