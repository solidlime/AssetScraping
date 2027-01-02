# TODO - タスクリスト

## 優先度：高
- [x] T001: hiroppy/mf-dashboard の調査（技術スタック・取得データ・頻度・認証方式）
- [x] T002: ssnb.x.moneyforward.com の調査（サービス種別・API 有無・スクレイピング方式）
- [x] T003: アーキテクチャ決定（ルアン・メェイ承認済み — SPEC.md 参照）
- [x] T004: モノレポ雛形（pnpm workspace, apps/{crawler,web,mcp}, packages/{db,shared}, compose.yml, Dockerfile 群）
- [x] T005: packages/db 実装（drizzle スキーマ・リポジトリ）
- [x] T006: crawler 実装（ログイン CLI / storageState 管理 / スクレイパー / cron / :8766 手動更新 API。加えて OTP(2FA) 対応・/otp/status）
- [x] T007: web 実装（Next.js standalone, ダッシュボード画面, 手動更新ボタン。6ページ + /accounts/[mfId] 詳細 + /settings）
- [x] T008: mcp 実装（stdio に加え Streamable HTTP transport も実装し NAS に配布）
- [x] T009: 検証（ビルド・型チェック・コンテナ起動確認。NAS 実データ検証と独立監査まで完了）

## 優先度：高（F6: 配当・分配シミュレータ）
- [x] T011: crawler — `銘柄コード` をパースし `holdings.code` に格納（`resolveHoldingsColumns` + `parseHoldings`、テスト追加）　※`7ad25fc` + 東証英数字コード解決 `1f51f00`。NAS 再スクレイプで 66件中 code 充足を実測確認
- [x] T012: db — テーブル追加 `dividend_events` / `dividend_symbols` / `fx_rates` / `holding_dividend_settings`（drizzle + マイグレーション + クエリ + テスト）　※コミット `2567314`
- [x] T013: crawler — `dividends.ts`: Yahoo chart API から1株配当イベントと為替を取得し保存（直列・間隔・1日1回。テストは HTTP モック）　※`86d4f1e` + `1f51f00`。NAS から egress 成立を実測（Yahoo chart API 200・プロキシ不要）
- [x] T014: db — 推定ロジック（TTM・年間見込み・月別割付・去年/今年比較、未解決の除外）＋テスト　※`4840538`（季節性）+ `b046e33` + 当月季節性 `0f318a7`
- [x] T015: web — `/dividends` ページ（今月の見込み／12ヶ月カレンダー／去年vs今年／銘柄別内訳／未解決一覧＋手動設定）　※`9be147a` + `eaca06f`
- [x] T016: 検証 — typecheck・build・テスト・NAS 反映後の実データ確認とスクショ　※NAS 実データで判定6項目すべて合格（今月見込み 66,136円＝実績59,136+推定7,000／`563A`=26,400円・`408A`=6,600円・`314A`=0円 が「自動（Yahoo）」／四半期払いの KO/VYM/SPYD は当月不加算／react418=0）
- [x] T028: web/db — `/dividends` カレンダー改善（ユーザー選択2/3/4）— (a) `payoutMonths`（入金日推定: `.T`=配当落ち+3ヶ月 / 米国=+1ヶ月 / 手動設定=0）を追加し「配当落ち / 入金（推定）」トグル、(b) `DividendMonthBucket.byHolding` で月クリック時の銘柄内訳（上位5件＋他N件）、(c) 銘柄別テーブルの配当対象外（預金・現金9行）を `<details>` に折りたたみ。月×銘柄マップ（`addMonthHoldingAmount` / `toMonthBuckets` / `shiftToPayout`）から両ビューを導出し、bucket 合計は `Σ round(slice)` で内訳と常に一致させる。月別内訳テーブルは月クリック内訳と重複するため削除。db 202 passed（+3）

## 優先度：高（F7: クレカ引き落とし警告）
- [x] T017: crawler — カード詳細ページから引き落とし予定額・引き落とし日を取得（`parseScheduledWithdrawal`、期日ごとグルーピングと合計突き合わせ）　※`guessCategory` に `card` を追加（bank → card → 以降据え置き）
- [x] T018: db — `accounts.scheduled_withdrawal_amount` / `scheduled_withdrawal_date` / `scheduled_withdrawal_confirmed` 列とアラート判定（`resolveWithdrawalAccount` で `set`/`single`/`ambiguous`/`none` を解決、カード行を判定口座から除外）　※`aa509ba` + `2d45e63`
- [x] T019: web — 口座カードに引き落とし予定を表示、`/settings` に判定口座と警告しきい値の入力
- [x] T020: mcp — `get_account_alerts` に `scheduled_withdrawal` kind を追加（後方互換、判定口座名は `withdrawalAccountName`）
- [x] T021: 検証 — typecheck / db 135 / crawler 111 / web 8 passed、ルアン・メェイのレビュー PASS

## 優先度：高（F8: 詳細ページとスクレイピング元の乖離修正 — kanban #6）
- [x] T022: crawler — `/cf` 明細を「保有金融機関」列（index 4）で口座別に振り分け（`scrape.ts` の全件 `accounts[0]` 固定を解消。36件全部イオン銀行の直接原因）。前方一致（最長優先）で解決し、未解決行はスキップ＋`warn`＋`transactionsSkipped` 計上（`accounts[0]` フォールバックは廃止）
- [x] T023: crawler — 明細の「中項目」を `sub_category` へ分離、金額の `(振替)` を `is_transfer`/`transfer_target` へ（`parse.ts` / `repo.ts`）。併せて `firstLineText` でセル内改行（`<br>` と生 `\n` の両方）の1行目だけを取る
- [x] T024: crawler — カード「ご利用残高」の `liability_category` は**設定しない**方針に変更（`estimateAssetCategory` が `categoryName` を返すため Badge は `categoryName ?? liabilityCategory` で常に「その他」になり表示経路が存在しない＝死んだデータ。カード残高は web の `cardDebt` が `holdings.value` 合計で担当。`type` を `liability` にすると負債一覧と二重計上するため触らない）
- [x] T025: web/db — 詳細ページに「引き落とし予定額・予定日」「中項目」「取得エラー」を表示し、クレカは「残高」でなく「ご利用残高／引き落とし予定」を出す（`queries/account.ts` の select 補充 + `page.tsx` 表示）
- [ ] T026: 検証 — テスト・`tsc --noEmit`・`next build` は完了（crawler 137 / db 165 / web 13 tests、4パッケージ型 OK、build 成功）。**残り**: ① `packages/db/src/scripts/fix-fallback-transactions.ts` を本番 DB へ `--dry-run`（`--db /data/asset-scraping.db` 明示）→ 対象36行・`external_id IS NULL` 36行・対象口座名 `イオン銀行` を目視 → `--apply` で旧36行削除＋`liability_category` NULL 化 ② 再スクレイプ ③ SSNB 実表示と突き合わせ（36行が6口座へ振り分き、イオン銀行 0 行）
- [x] T027: F8 再レビュー指摘対応 — `parse.test.ts` を実測 name 12件に更新（SBI新生銀行/北國銀行/北陸労働金庫/SBI証券/SBIベネフィットシステムズ 等、実測セル7行＝6口座を固定）、`normalizeMinus` に U+FF0D/U+2013 追加（`Number("−345873")` が NaN になるのが真因だったため `\s` 除去も実施）、`ScrapeRun.transactionsSkipped` 追加、`UpsertAccountInput.category` を `StoredAccountCategory` 化、旧世代 transactions 移行スクリプト `packages/db/src/scripts/fix-fallback-transactions.ts`（既定 dry-run、`--apply` で削除＋`liability_category` NULL 化、存在しない account_id と混在は中断）

## 優先度：中
- [x] T029: web — C/F に「資金の流れ」サンキー図カード（sankey-flow.tsx / sankey-flow-utils.ts / cash-flow-sankey.tsx、/cf/[month] と /cf に配線、純粋関数のテスト）
- [ ] T010: README・ドキュメント整備

## 優先度：低
- （なし）

## 完了済み
- [x] 初期セットアップ（make-project: 記憶タグ project:asset-scraping 登録、ファイル生成）
- [x] git 初期化 + GitHub push（origin: https://github.com/solidlime/AssetScraping）
