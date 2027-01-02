# KNOWLEDGE - ドメイン知識・調査結果

## 業務・ドメイン知識
- ssnb.x.moneyforward.com = 「マネーフォワード for ドコモＳＭＴＢネット銀行」（feeder 型 MF ME カスタマイズ版、運営: Money Forward X, Inc.）。マネーフォワード ME とは別サービスでアカウント分離・データ移行不可
- ログイン: Rails 製 /users/sign_in。二段階認証は設定可能・**メール確認型**（異常アクセス時のみ確認メール送信）。OTP/TOTP 自動化は不可
- 公式 API: 個人向けには無し（developers.biz.moneyforward.com はクラウド事業者向け）。→ スクレイピング一択
- ページ種別: **SSR（Rails）**。原理上ヘッドレスブラウザ不要、認証済み Cookie での HTTP GET + HTML パースの可能性が高い（要実測）
- MF ME 利用規約 13条(41)(43): 過剰リロード・非正規操作方法の禁止 → 低頻度アクセス（1日2回程度）が事実上必須
- MF 本体のデータ保存は直近24ヶ月のみ → 長期履歴は自前 DB で永続化する設計が必須

## 調査・リサーチ結果
### hiroppy/mf-dashboard（実コード確認済み）
- 構成: pnpm+Turborepo monorepo / TS ESM / Node 24 / crawler(Playwright chromium + drizzle-orm + SQLite WAL) / web(Next.js 16 + React 19 + Tailwind 4 + recharts, :8765) / mcp(@modelcontextprotocol/sdk, stdio, read-only SQLite 照会, readOnlyHint) / crawler が :8766 で手動更新 HTTP API 兼務
- 定期更新: crawler プロセス内スケジューラ（`startScheduler`）。cron/supercronic は 2026-11-26 に廃止
- 認証: Playwright で MFID ログイン → storageState(Cookie) を auth-state.json に保存・再利用、失効時のみフルログイン。OTP は 1Password SDK で自動入力
- 取得データ: 口座一覧・残高/保有資産(銘柄・数量・評価額・平均単価・含み損益)/資産推移(日次+カテゴリ別)/取引履歴(月次, 通常直近2ヶ月, SCRAPE_MODE=history で遡行)/予算/月次サマリー/予定引落
- スキーマ: accounts / account_statuses / holdings / holding_values / daily_snapshots / transactions / cash_flow_periods / asset_history / spending_targets / groups / group_accounts / institution_categories 等
- MCP: サーバー名 moneyforward-dashboard, read-only で口座・残高/取引/保有/月次収支/カテゴリ集計/資産推移/財務メトリクス/支出比較/ポートフォリオリスク/貯蓄推移等を公開

## 技術的な知見
- （決定後に追記）

## 技術的な知見（ルアン・メェイ承認済み決定）
- pnpm workspace 採用・Turborepo 不使用: 依存ツリー分離が Docker イメージサイズに直結。Turborepo はビルド遅くなってから足す
- DB 共有: 外部名前付き volume mfb-data に SQLite 1 ファイル。crawler のみ書き込み、web/MCP は read-only（?mode=ro）。volume を external: true 固定名にするのは、stdio MCP が compose 外から docker run で起動されるため
- スクレイパーは Playwright 採用（SSR でも fetch+cheerio は未実測の賭け。mf-dashboard のログイン実装が移植可能資産）。fetchPage 抽象化で出口だけ残す
- MCP を read-only に保ち、更新トリガーは web UI に一元化（単発 docker run を crawler ネットワークに参加させるのは脆い）
- 2FA 失効時は「明示エラーで停止」。IMAP 自動読み取りは失効頻度を測定するまで実装しない
- web は Next.js standalone 維持（mf-dashboard 移植性最優先）。外すもの: Cloudflare Access / cloudflared / Storybook / E2E / AI チャット（フェーズ1の機能ではない）
- better-sqlite3 のため Debian bookworm-slim ベース（Alpine の native ビルド問題回避）

## 決定事項と理由
- MCP 配布形態: stdio MCP + Docker（ユーザー確定事項）
- ログイン: docker 側コンテナの CLI 内で完結（ユーザー確定事項。ホストに認証情報を出さない）
- 取得頻度: mf-dashboard 同等の 1日2回（6:30/15:30）+ web からの手動更新 API
- ⚠️未確認: ssnb 独自規約のスクレイピング条項 / feeder 版での MFID 可否 / 取得件数上限の明示値

## 技術的な知見（F6: 配当・分配シミュレータ）
- **ssnb に `/bs` ルートは存在しない（HTTP 500）**。保有資産テーブルの実体は `/accounts/show/{id}`（`apps/crawler/src/scrape.ts`）。`/bs/history` は資産推移の取得に使える別物
- **保有資産テーブルの列構成は口座種別ごとに全く違う**（株式・投信・年金で別実装が必要）。株式系: 銘柄コード/銘柄名/保有数/平均取得単価/現在値/評価額/前日比/評価損益/評価損益率。年金系: 名称/取得価額/現在価値/評価損益/評価損益率
- `平均取得単価` は**外貨建ての1株単価**（例 AMD 19.65 = USD）。評価額は `保有数 × 現在値 × 為替` で円建て。したがって `保有数 × 平均取得単価` を円として足すと桁が壊れる（過去に「取得価額合計が評価額の142倍」を観測）
- **評価損益率は ssnb 自身が正しく算出している**（AMD 3186.82% は ssnb の表示値そのもの。外貨建て取得単価と現在値の関係で正当）。再計算せず ssnb の値を使うのが正解
- **東証の英数字コード**（`563A`/`408A`/`314A`）は `^\d{3}[A-Z]$` にマッチさせる必要がある。`^\d{4}$` だけでは 4桁数字のみ拾って取りこぼす。Yahoo シンボルは `<code>.T` / 通貨 JPY
- **ssnb は配当・分配の実績を保持していない**（`/cf` の収入行は `税引前利息` のみ）→ 外部（Yahoo chart API `events=div`）が唯一の実績源
- **Yahoo `events=div` の `date` は配当落ち日（ex-date）であり入金日ではない**。日本株の支払いは権利確定後1〜2ヶ月、米国株は約2週間後。UI では「配当落ち日ベース」と明示しないと予算管理で誤読される
- **カバードコール ETF（JEPQ / GXNDXカバコ 2865 / GXナスDカバコ 563A 等）は月次で分配額が変動する**。TTM を 12 で割るだけでは当月額を当てられない → 暦月ごとの季節性（過去の同月実績の平均）で当月・将来月を推定する
- **Yahoo 上の名称は ssnb の名称と一致しないことがある**（`2866.T` は Yahoo 上 "U.S. PREF" で ssnb の「GXナスDカバコ」と食い違う）→ 名称ベースの解決は失敗しうる。`銘柄コード` を取るのが本筋
- **NAS の crawler コンテナから Yahoo への egress は成立する**（プロキシ不要）。ただしコンテナ内に `curl`/`wget`/`python3` は無く **node のみ**
- **Portainer の `stack_update`（pull_image:true）は1回で pull のみで終わり、コンテナが再作成されないことがある**。ImageID を必ず突き合わせ、変わっていなければ2回目を実行する
- 検証の罠: `cmd | tail -3; echo $?` は **`tail` の終了コード**を拾う。終了コードを見たいときはパイプを使わない
- vitest は `--no-file-parallelism` を付けると安定する（過去に並列実行でフレーク）

## 技術的な知見（F7: クレカ引き落とし警告）
- **カード口座の判定は `scheduledWithdrawalAmount !== null` が唯一の防波堤**。`accounts.category` は再スクレイプまで `"other"`/未更新のことがあり、`category === "card"` 単独では機能しない。`packages/db/src/repositories/alerts.ts` の `isCardRow` は両方の OR を保つこと
- **不変条件（未証明）**: 「引き落とし予定額を持つ行＝カード」。ssnb が予定額列をカード詳細ページにしか出さないという実測前提に依存する。銀行のローン引落に同列が出ると、その銀行が判定口座から外れ `status: "none"` の誤案内または無意味な比較警告になる（倒れる方向は無警告側）
- **引き落とし日が全明細で過去日なら最新の過去日を採用**する設計（フェイルセーフ）。`remaining >= 0` で無警告に倒れる。代償として、次月以降の明細がカードページに出るまで警告が出ない
- `Account.category`（`packages/shared`）は `StoredAccountCategory = AccountCategory | "card"`。DB の `accounts.category` は text 列で enum 制約なし、`ACCOUNT_CATEGORIES` は DB スキーマ語彙なので `"card"` は含めない
- `todayJst()` は `@asset-scraping/db` の実装を一本化して使う（crawler にローカル実装を置かない。`Intl` 依存を crawler の本経路から消すため）
- **drizzle-kit 0.30 は自己参照 FK の `ON DELETE` 節を `ALTER TABLE ... ADD COLUMN` DDL に出力しない（実測）**。`meta/0007_snapshot.json` は `onDelete: "set null"` を宣言しているのに、生成された `0007_overjoyed_bloodstorm.sql` は `REFERENCES accounts(id)` 止まりだった。SQLite 自体は ADD COLUMN の `ON DELETE SET NULL` を実効化する（SQLite 3.53.4 で `PRAGMA foreign_key_list` = `SET NULL`、親 DELETE で子が NULL になることを実測）ので、必要なら migration SQL を手で補う

## 技術的な知見（引き落とし後残高・口座タブUI統一）
- **引き落とし後残高は口座単位の合算額で引く**（`WithdrawalShortage.balanceAfter`。定義は `summarizeWithdrawals` の `balance - amount` 1箇所だけ）。行単位で `balance - item.amount` を出すと同一口座の残高を二重に使う。`UpcomingWithdrawal.shortage` も行単位では過小評価になる（カードと固定費で別集計）ので、表示は必ず `summarizeWithdrawals` の口座単位値を使う
- **`summarizeWithdrawals` は不足なしも `shortage: 0` で返す**（`summarizeWithdrawalShortages` はその `.filter(shortage > 0)`）。MCP 2 箇所は旧関数名のままで互換
- **UI 共通部品は `summaries` 単一 prop で足りる**: `WithdrawalShortage` が `items` / `balance` / `amount` / `shortage` / `withdrawalAccountName` を全部持つため、`items` を別 prop で受けて再グループ化するのは二重実装（REVIEW で BLOCK。`apps/web/src/lib/withdrawal-groups.ts` は削除した）
- `summarizeWithdrawals` が落とすのは `withdrawalAccountId` か `balance` が undefined の行だけ。前者は /accounts の「引き落とし口座を解決できません」カードで回収され、後者（source 行が無い固定費）は旧カードも `buildScheduledPaymentAlerts` の `if (!row) continue` で黙っていた＝挙動等価
- **`/accounts` の固定費カードは不要**（グループ内に `kind="payment"` 行として出る）。カード削除で不足の出所が `getUpcomingWithdrawals` 1 経路に統一された。警告バッジ `alertCount` は `getAccountAlerts` の口座 ID 集合でカード ID も数えるため、グループ数（口座単位）とは粒度が違う（1口座2カードで +2 / 1）
- 検証は「シード DB + `next dev` で実描画」が最短。行の有無は `document.body.innerText` で機械的に確かめられる
- **MCP 側も同じ `balanceAfter` を出す**: `apps/mcp/src/tools.ts` の `withdrawalWarning` は警告行を `残高 / 引き落とし後` の2値にし（不足 = -引き落とし後 なので行から落として先頭の不足合計へ集約）、`get_upcoming_withdrawals` は `accounts`（引落元口座すべて、`balanceAfter` 付き）を返す。`shortages` は `accounts.filter(shortage > 0)` の純フィルタなので二重の真実ではない（後方互換で残置）
- **ホスト公開ポートを 2765 に統一した**（2026-11-26）: web はコンテナ 8765 → ホスト **2765**（compose.yml も `2765:8765` に揃えた。以前は本番だけ 2765 で compose.yml は 8765 というズレがあった）。デプロイ確認は `http://nas:2765/accounts`、crawler は 8766、mcp は `http://nas:26280/mcp`。`pnpm dev`（Docker 外）だけは 8765 のまま
- デプロイは CI（`docker` workflow）が終わってから `portainer_stack_update(stack_id=52, pull_image=true)`。成功判定はコンテナ `created` の更新と `com.docker.compose.image` / `org.opencontainers.image.revision` の一致（inspect で確認）。`portainer_image_inspect` は 403 で使えない
- **crawler の supercronic/crontab は削除した**（2026-11-26）。`apps/crawler/docker/crontab` の `cd /app && node_modules/.bin/tsx src/index.ts` はパスが古く毎日 `exit 127` で失敗し続けていた（実測ログ）。定期更新は `startServer()` のプロセス内 `startScheduler()`（`schedulerTick` → `execPressBatchRefresh("scheduled")` → 60分後 rescrape）が担うので cron は不要。残すと「動いていたら二重スクレイプ」になる
- **手動更新は 1〜2 分かかる**（実測 97.7 秒 / 2026-11-26）。同時実行は `running` フラグで排他され、2回目は `409 {ok:false, error:"scrape is already running"}` を返す。UI 側はこれを「失敗」ではなく「他の更新が実行中」と出す（`apps/web/src/components/RefreshButton.tsx`）
- **低残高警告（low_balance）は銀行系だけに絞った**（2026-11-29）。旧実装は `card/securities/pension` を除外する deny-list で、`other`（メルペイ・Zaif・Coincheck・モバイルSuica）が素通りして「消えない警告が8件」になっていた。allow-list に変え、判定は `isBankRow`（`!isCardRow && isBankLikeAccount`）に一本化。`isBankLikeAccount` は `institution_categories.name === "銀行"` も拾うので、`category="other"` の北陸労働金庫も対象に入る（実測: 労金は一覧で「銀行」グループに並ぶ）
- **警告バッジの数字は理由を画面に出さないと謎になる**。`/accounts` の「警告: N件」は口座数で数えるが、内訳（低残高／取得エラー／引き落とし不足）を出していなかった。低残高はしきい値付きの一覧カードを追加し、`/accounts` 上で理由が読めるようにした
- 低残高警告を絞った実測結果（2026-11-29 本番）: 8件 → **4件**（イオン銀行 35円 / 北陸労働金庫 400円 / 北國銀行 2,458円 / ドコモＳＭＴＢネット銀行 4,886円）。消えたのは メルペイ・Zaif・Coincheck・モバイルSuica（いずれも category=other かつ金融機関カテゴリが銀行でない）。**労金もドコモＳＭＴＢも金融機関カテゴリは「銀行」**なので allow-list で拾える
- `isLowBalanceTarget` は `isBankRow && category !== "pension" && category !== "securities"`。金融機関が「銀行」でも iDeCo・証券口座は評価額なので除外（銀行グループに並ぶため、bank-like だけだと新たに対象へ入る穴があった）
- 未対応: `/accounts` の「警告: N件」は `account_status`（error/updating/suspended）も数えるが、それを一覧するカードが無い。低残高カードを足したぶん残る謎はこの1種だけ（errorCount バッジで件数は見える）
- **2FA 未完了の storageState が残ると sign_in も two_step_verifications に飛ぶ**（2026-12-22 実測）。`/users/sign_in` に goto してもフォームが無いので、`fillCredentials` が「入力欄が見つかりません（セレクタを調整せよ）」と誤報していた。実際は MF が「登録されていない端末」と判定してメール認証を要求しているだけで、セレクタは正常（実測: 2FA ページは `input[name=verification_code]` と `form[action$="/two_step_verifications/verify"]` を持ち、`OTP_INPUT_SELECTOR` で拾える）
- 対処: `getSession` で `/accounts` が 2FA 画面に飛んだら `invalidateStorageState()` して**まっさらなコンテキストで入り直す**（新しい認証メールが送られる）。`fillCredentials` の入力欄ゼロ分岐も URL が 2FA なら `TwoFactorRequiredError` を投げるようにした
- **OTP フォームは常時ポーリングしない**（2026-12-22）。`OtpForm` は以前マウント中ずっと 3 秒ごとに `/api/otp` を叩いていた（認証アタックのように見える無駄な通信）。今は「今すぐ更新」押下中（`RefreshButton` が `otp-poll-start` / `otp-poll-stop` イベントを発火）だけ 3 秒ポーリングし、それ以外はマウント時・タブ復帰時（visibilitychange）の 1 回だけ
- **固定費は窓（`withdrawalAlertDays`）で切らない**（2026-12-27 修正）。ユーザー入力なので金額は確定済み＝カードの「`scheduledWithdrawalConfirmed` なら日数で切らない」と同じ扱い。切っていた頃は、引き落とし日（例: 26日）を過ぎた翌日から翌月分が窓外になり、**家賃などが引き落とし警告から丸ごと消えていた**（実例: 12/27 に「予定 39,735円（楽天カード）」だけになり、家賃 53,000 / 奨学金 15,000 / iDeCo 5,000 が消えた。真の不足は 103,438円）
- 警告行の日付は、`items` の日付が複数に渡るとき `最短〜最遅（最短N日後）` の範囲で出す（`apps/mcp/src/tools.ts` の `withdrawalWarning`）。口座単位の `date` は最も早い日なので、そのまま出すと翌月分まで「1日後」に見える
- **`scheduledWithdrawalConfirmed` は窓判定に使えない**（2026-12-27）。`repo.ts` の `saveScheduledWithdrawal` は amount/date が両方非 null なら true にする＝ssnb は金額が判明したときだけ両方返す（未定は行が「−」で null）ため本番で常に true。以前の `scheduledWithdrawalConfirmed || remaining <= alertDays` は日数設定（`withdrawal_alert_days`）が実質死んでいたので、窓判定は `remaining <= alertDays` のみに直した。振る舞いは「クレカは引き落とし日まで N 日以内の予定だけ警告、固定費は日数に関係なく次回分を常に対象」

## 資金の流れサンキー図（T029）
- 月次サンキーは getMonthlyCategoryTotals（支出カテゴリ）+ getTransactionsByMonth（収入サブカテゴリ）。年間は getMfTransactions（明細のある月のみ）+ getMonthlySummaries の累計との差分を「内訳なし」ノードで補う
- /cf の累計カードは monthly summaries 由来で明細と一致しないため、差分を「内訳なし」に束ねないとサンキーと累計が食い違う
- 描画は依存追加なしの自前 SVG（3列固定・ノード/リボン/ラベル列/ツールチップ）。右ラベルは spreadLabelYs + 引き出し線でノードが細くても重ならない
