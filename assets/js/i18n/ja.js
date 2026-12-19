// Japanese.
export default {
 "meta": {
  "name": "日本語",
  "short": "JA",
  "locale": "ja-JP"
 },
 "ui": {
  "classTitle": "この企業には上場している株式クラスが複数あり、主に議決権の有無が異なります。財務データと TeraScore はすべてのクラスで同じです。",
  "classNonVoting": "議決権なし",
  "classVoting": "議決権あり",
  "classLetter": "クラス {c}",
  "slogan": "投資家のためのスマートなツール。",
  "notApplicable": "該当なし",
  "bdMissing": "◐ = データ不足で評価できなかった分野：中立の {s}、または企業の他の分野の平均がそれより低い場合はその平均として扱われるため、データの欠落がスコアを押し上げることはありません。",
  "bdNote": "50 から始めて、各分野がウェイト ×（その分野のスコア − 50）を加算または減算します。その合計が TeraScore です（{s}、四捨五入）。",
  "bdMissingShort": "データなし → {s}",
  "bdLowers": "押し下げ要因",
  "bdLifts": "押し上げ要因",
  "bdTitle": "TeraScore を押し上げる要因、押し下げる要因は？",
  "basis3y": "3年ベース",
  "netCashLoss": "ネットキャッシュ・赤字：{s} 点",
  "runwayCap": "現金を消費している間は流動性に上限を設けます",
  "capLabel": "上限",
  "yearsUnit": "{n}年",
  "pfCurrency": "通貨",
  "pfAllocTitle": "配分",
  "pfByHolding": "保有銘柄別",
  "pfByCurrency": "取引通貨別",
  "pfHistTitle": "ポートフォリオの推移",
  "pfHistLoading": "株価履歴を読み込んでいます…",
  "pfHistValue": "現在の保有資産の評価額",
  "pfHistValueSub": "月次、過去2年間、{c} 建て（外国の価格は本日の為替レートで換算）。",
  "pfHistMissing": "株価履歴がないため含まれていません：{list}。",
  "pfHistScoreWeekly": "ポートフォリオの TeraScore（週次）",
  "pfHistScoreYearly": "ポートフォリオの TeraScore（会計年度別）",
  "pfHistScoreSub": "企業は本日の評価額で加重（ETF には TeraScore がありません）。",
  "etfAcc": "分配金再投資型",
  "etfDist": "分配型",
  "cmpPartialNote": "これらの企業は提出書類にデータが欠けているため、分析は部分的で、スコアの確実性は低くなります：{list}。「データなし」の分野は最大でも中立の 50 として扱われるため、データの欠落が TeraScore を押し上げることはありません。",
  "showMore": "もっと見る",
  "tagline": "ファンダメンタル株式分析を、わかりやすく。",
  "heroText": "Nasdaq、NYSE、NYSE American、Cboe に上場するすべての企業を、監査済みの SEC 提出書類に基づき、収益性、キャッシュフローの質、財務健全性、成長性、バリュエーション、リスクなど10の投資軸で評価し、同じセクターの企業と比較します。",
  "navCompanies": "企業",
  "navCompare": "比較",
  "navMethod": "評価手法",
  "language": "言語",
  "searchPlaceholder": "ティッカーまたは企業名で検索（例：AAPL、Apple）",
  "allSectors": "すべてのセクター",
  "onlyAnalyzed": "分析済みの企業",
  "allCompanies": "すべての企業",
  "watchlist": "ウォッチリスト",
  "results": "{n} 件",
  "analyzedOf": "分析済み {a} / {n} 社",
  "updated": "{d} 更新",
  "company": "企業",
  "noData": "データなし",
  "noResults": "検索条件に一致する企業はありません。",
  "prev": "前へ",
  "next": "次へ",
  "demoBadge": "デモ",
  "demoNote": "「デモ」と表示された企業は、データ更新ツールが SEC の公式データを読み込むまで、おおよそのサンプル値を表示します。",
  "back": "一覧に戻る",
  "tabAnalysis": "分析",
  "tabRaw": "財務諸表",
  "demoNotice": "デモデータ：おおよそのサンプル値です。データ更新ツールが SEC の公式提出書類で置き換えます。",
  "notFound": "ティッカー {t} の企業は見つかりません。",
  "lastFy": "直近の会計年度：{y}",
  "ttmBasis": "{d} までの直近12か月（TTM）の数値によるバリュエーション",
  "annualBasis": "直近の会計年度の数値によるバリュエーション",
  "overallScore": "TeraScore",
  "risk": "リスク",
  "distress": "財務危機リスク",
  "trend": "長期トレンド",
  "coverage": "データの充足度",
  "watchEmpty": "ウォッチリストは空です。企業の行にある ☆ をタップすると、ここに追加されます。",
  "now": "現在",
  "today": "今日",
  "yesterday": "昨日",
  "updatedLabel": "更新",
  "searchFuzzy": "「{q}」に完全一致する結果はありません。似た名前：",
  "years": "{n}年",
  "marketCap": "時価総額",
  "price": "株価",
  "sector": "セクター",
  "industry": "業種",
  "sectionScores": "スコアカード",
  "sectionFlags": "警告と強み",
  "sectionCharts": "過去の推移",
  "sectionKey": "主要指標",
  "howCalculated": "計算の詳細",
  "weight": "ウェイト",
  "points": "点",
  "notScored": "該当なし",
  "sectorRank": "{s}の {p}% より上位",
  "sectorRankShort": "セクター内上位 {p}%",
  "riskExplain": "リスク = 100 − 安全性スコア。安全性は {f}% がファンダメンタルズ（財務健全性 {bs}%、安定性 {co}%、キャッシュフロー {cf}%、収益性 {pr}%、流動性 {li}%）、{m}% が株価のボラティリティと最大下落（株価履歴がある場合）で構成されます。警告は飽和曲線に沿ってリスクを高めます（重大な警告1件につき {c} 点、その他の警告1件につき {w} 点）。各点は 100 までの残りの差の一部を埋めるため、最もリスクの高い企業同士でも差が残ります。",
  "noFlags": "目立った警告はありません。",
  "critical": "重大",
  "warningTag": "警告",
  "strength": "強み",
  "footer": "TeraStockX はすべてのスコアを SEC に提出された公開財務諸表から算出しています。スコアは過去のファンダメンタルズを示すもので、投資助言ではなく、株価を予測するものでもありません。",
  "engine": "エンジン v{v}。スコアは過去の公開データから算出しています。投資助言ではありません。",
  "currencyNote": "金額の単位：{cur}。",
  "source": "出典",
  "retrieved": "{d} 取得",
  "downloadCsv": "CSV をダウンロード",
  "downloadJson": "JSON（テンプレート）",
  "fiscalYear": "会計年度",
  "ttm": "TTM",
  "computedRatios": "算出した指標",
  "addWatch": "ウォッチリストに追加",
  "removeWatch": "ウォッチリストから削除",
  "compareWith": "比較",
  "compareTitle": "企業を比較",
  "compareHint": "最大6社を選んで並べて比較できます。",
  "addCompany": "企業を追加（企業名またはティッカー）…",
  "remove": "削除",
  "dimension": "評価軸",
  "metric": "指標",
  "chartRevenue": "売上高",
  "chartNetIncome": "純利益",
  "chartFcf": "フリーキャッシュフロー",
  "chartMargin": "営業利益率",
  "chartPrice": "株価（月次、調整後）",
  "chartRevenueSub": "年次",
  "chartNetIncomeSub": "年次（赤 = 赤字）",
  "chartFcfSub": "営業キャッシュフロー − 設備投資",
  "chartMarginSub": "営業利益 / 売上高",
  "chartPriceSub": "月末終値、過去6年", "chartPriceDaily": "株価（日次）", "chartPriceDailySub": "{d}以降の日次終値", "pfCost": "取得価格", "pfCostHint": "1株あたりの平均取得価格（取引通貨、任意）", "pfGain": "損益", "pfGainPartial": "{m}銘柄中{n}銘柄に取得価格あり", "pfGainHint": "保有銘柄の取得価格を入力してください", "pfGainNote": "損益：現在の株価と取得価格（1株あたり平均、取引通貨）の差を本日の為替レートで換算したもの。配当は含みません。", "pfBench": "同期間のS&P 500", "pfBenchBetter": "ポートフォリオは{d}ポイント上回っています", "pfBenchWorse": "ポートフォリオは{d}ポイント下回っています", "pfBenchSame": "ポートフォリオも同じ値動きでした", "pfRiskTitle": "リスクと分散", "pfVol": "ボラティリティ（年率）", "pfVolBench": "S&P 500：{v}", "pfDivers": "分散度", "pfDiversUnit": "独立銘柄相当", "pfDiversSub": "{n}銘柄中 · 平均相関：{c}", "pfTopRisk": "最大のリスク要因", "pfTopRiskSub": "リスクの{r}、評価額の{w}", "pfRiskShare": "リスク寄与", "pfRiskNote": "{d}以降の日次終値から算出：ポートフォリオの評価額がどれだけ変動し、各銘柄がどれだけ寄与しているか。リスク寄与がウェイトを大きく上回る銘柄は、値動きが大きいか他の銘柄と連動しています。分散度は、ポートフォリオが何銘柄分の独立した銘柄に相当するかを示します。", "pfRiskShort": "価格履歴が短いかないため除外：{list}。", "pfDivTitle": "配当カレンダー", "pfDivTotal": "今後12か月の予想配当：{v}", "pfDivKnown": "支払日に基づく", "pfDivEst": "推定", "pfDivNote": "Nasdaq上場銘柄：発表済みの支払いと前年の支払日（直近の金額）に基づきます。その他（*）：配当利回りから推定し、会社の四半期ごとの配当支払いに合わせて（または均等に）配分。税引前の金額、本日の為替レートで換算。", "pfDivNone": "保有銘柄に配当を支払う銘柄はありません。", "alertDividendCut": "{t}：減配（{date}）", "pfAlertsTitle": "通知", "pfAlertsNone": "{d}以降、保有銘柄に関する新しい通知はありません。", "pfAlertsFirst": "これから保有銘柄を見守ります。TeraScoreの大きな変化、リスクの上昇、減配、重大なシグナルや重要なイベントがあれば、ここに表示されます。", "pfAlertsNote": "通知はこのブラウザで機能します。メールやスマートフォンへの通知はログイン機能とともに提供予定です。",
  "notEnough": "データが不足しています。",
  "errorLoad": "問題が発生しました：{e}",
  "serveHint": "ファイルを直接開いた場合は、ローカルのウェブサーバーを起動してください（README を参照）。",
  "profileFinancial": "金融機関プロファイル：流動性、EBITDA、フリーキャッシュフローの指標は銀行・保険会社には適用されないため、除外しています。",
  "profileRealEstate": "不動産プロファイル：REIT は構造的に負債が多いため、レバレッジとバリュエーションの基準を調整しています。",
  "styles": "投資プロファイル",
  "navNews": "マーケットとイベント",
  "navData": "財務データ",
  "newsTitle": "マーケットとイベント",
  "newsIntro": "米国上場企業が過去12か月に様式 8-K で SEC に正式に報告した重要イベント：影響の大きいイベント（破産、財務諸表の訂正、上場廃止通知、支配権の異動、買収、リストラ、減損、監査人の交代、サイバーセキュリティ事案）と大企業の経営陣交代。定型的な提出書類は除外しています。",
  "newsEmpty": "現在のデータに主要イベントはありません。",
  "viewFiling": "提出書類を見る",
  "sectionEvents": "主要イベント（過去12か月）",
  "eventsNone": "過去12か月に報告された主要イベントはありません。",
  "latestEvents": "最新の主要イベント",
  "allNews": "すべての主要イベント",
  "dataTitle": "財務データ",
  "dataIntro": "TeraStockX テンプレートの財務諸表データ：最大10会計年度と直近12か月の損益計算書、キャッシュフロー計算書、貸借対照表、算出した指標付き。CSV または JSON でダウンロードできます。",
  "dataPick": "企業を選択（企業名またはティッカー）",
  "sev5": "重大",
  "sev4": "主要",
  "sev3": "重要",
  "sev2": "注目",
  "allSeverities": "すべてのイベント種別",
  "onlyCritical": "重大・主要のみ",
  "openAnalysis": "分析を開く",
  "tabCompanies": "銘柄",
  "tabNews": "イベント",
  "tabData": "データ",
  "tabCompare": "比較",
  "tabMethod": "手法",
  "newsTop": "最重要（重大イベント、時価総額 $1B 超の企業の主要イベント）",
  "filters": "スクリーナーのフィルター",
  "filtersActive": "{n} 件適用中",
  "reset": "フィルターをリセット",
  "minScore": "TeraScore の下限",
  "maxRisk": "リスクの上限",
  "anyValue": "指定なし",
  "minCap": "時価総額の下限",
  "minDividend": "配当利回りの下限",
  "exchange": "取引所",
  "allExchanges": "すべての取引所",
  "styleFilter": "投資プロファイル：",
  "noCritical": "重大な警告なし",
  "pe": "PER",
  "dividendYieldShort": "配当利回り",
  "sectorMedian": "セクター中央値",
  "insiderTitle": "インサイダー取引",
  "insiderBuys": "市場での買付",
  "insiderSells": "市場での売却",
  "insiderNone": "過去12か月に市場でのインサイダーによる買付・売却はありません。",
  "insiderForeign": "外国民間発行体は様式 4 の報告が免除されているため、インサイダーのデータはありません。",
  "insiderPlanned": "うち 10b5-1 取引計画によるもの",
  "insiderPeriod": "SEC 様式 4 の提出書類、{from} – {to}。市場での買付（コード P）と売却（コード S）のみを表示しています。株式付与、オプション行使、税金の源泉徴収は除外しています。",
  "insiderCount": "{n} 件の取引 · インサイダー {p} 人",
  "insiderDate": "日付",
  "insiderName": "インサイダー",
  "insiderType": "取引",
  "insiderShares": "株数",
  "insiderValue": "金額",
  "insiderPurchase": "買付",
  "insiderSale": "売却",
  "insiderPlanTag": "10b5-1 計画",
  "alertsTitle": "ウォッチリストの通知",
  "alertsSeen": "すべて既読にする",
  "alertScore": "{t}：TeraScore が {from} から {to} に変化",
  "alertRisk": "{t}：リスクが {from} から {to} に上昇",
  "alertDistress": "{t}：財務危機リスクが「{level}」に",
  "alertEvent": "{t}：新たな主要イベント – {event}（{date}）",
  "alertCritical": "{t}：新たな重大警告 – {flag}",
  "fxNote": "財務諸表は {cur} 建て、1 {cur} = {rate} USD で換算",
  "navTrend": "TeraScore の変化",
  "tabTrend": "変化",
  "trendIntro": "各企業の TeraScore が時間とともにどう変化したか。会計年度ビューでは、各会計年度末時点で当時わかっていた情報（年次報告書、直前12か月の 8-K イベント、その日の株価）だけを使って各企業を評価します。毎週月曜日の更新ごとに週次スナップショットが追加されるため、4週間・13週間の変化は数週間後に表示されます。",
  "trendPeriod": "期間",
  "trendPeriodFy": "前会計年度からの変化",
  "trendPeriod4w": "4週間の変化",
  "trendPeriod13w": "13週間の変化",
  "trendUp": "改善幅の大きい企業",
  "trendDown": "悪化幅の大きい企業",
  "trendChange": "変化",
  "trendFrom": "{v} から",
  "trendWeeklyEmpty": "週次スナップショットは毎週月曜日の更新ごとに記録されます。このビューは数週間後に埋まります。",
  "trendNote": "変化は TeraScore のポイントです。会計年度ごとのスコアには、過去の年度にも現在のセクター基準を適用しています。",
  "trendAnnualChart": "会計年度別の TeraScore",
  "trendAnnualSub": "各会計年度末時点のスコア",
  "trendWeeklyChart": "TeraScore（週次）",
  "trendWeeklySub": "毎週月曜日の更新時のスナップショット",
  "trendAll": "すべての変化",
  "navPortfolio": "ポートフォリオ",
  "tabPortfolio": "資産",
  "addPortfolio": "ポートフォリオに追加",
  "inPortfolio": "ポートフォリオに追加済み",
  "pdfReport": "PDF レポート",
  "minDivSafety": "配当の安全性",
  "peersTitle": "類似企業",
  "peersNone": "このセクターには比較可能な評価済み企業がありません。",
  "peerMedian": "同業他社の中央値",
  "peersSub": "{s}の中で、業種と企業規模が最も近い同業他社。",
  "peersRank": "{t} は TeraScore でこのグループ {n} 社中 #{r} 位です。",
  "peersCompare": "詳しく比較",
  "dividendTitle": "配当",
  "dividendSafety": "配当の安全性",
  "dividendYield": "配当利回り",
  "dps": "1株当たり配当",
  "dpsCagr": "配当成長率（5年 CAGR）",
  "yearsPaid": "連続配当",
  "yearsN": "{n}年",
  "yearsRaised": "連続増配",
  "dividendCuts": "減配（10年間）",
  "earningsPayout": "配当性向（利益）",
  "fcfPayout": "配当性向（フリーキャッシュフロー）",
  "payoutUncovered": "カバーされていない",
  "dividendNone": "この企業は配当を支払っていません。",
  "dividendNoneShort": "無配",
  "dividendNote": "1株当たり配当は、支払った現金配当を希薄化後株式数で割って算出しているため、特別配当は急増として表れます。配当性向は可能な場合、直近12か月の数値を使います。",
  "chartDps": "1株当たり配当",
  "chartDpsSub": "支払った現金配当 / 希薄化後株式数",
  "period": "期間",
  "periodAnnual": "年次",
  "periodQuarterly": "四半期",
  "quarterEnd": "四半期末",
  "quarterlyNote": "3か月間の数値です。四半期が年初からの累計でしか報告されていない場合は、累計値から前四半期までの値を差し引いています。第4四半期は年間の数値から最初の9か月分を差し引いた値です。",
  "quarterlyNone": "四半期の数値はありません。",
  "quarterlyForeign": "外国民間発行体は年次報告書（20-F / 40-F）のみを提出するため、四半期の数値はありません。",
  "pfIntro": "保有銘柄を入力すると、評価額で加重したポートフォリオの TeraScore、リスク、配当収入、セクター配分、集中に関する警告が表示されます。ポートフォリオはこのブラウザにのみ保存されます。",
  "pfAdd": "追加",
  "pfFromWatch": "ウォッチリストを追加（各1株）",
  "pfNeedShares": "株数を入力してください。",
  "pfEmpty": "ポートフォリオは空です。上で企業と株数を追加してください。",
  "pfValue": "ポートフォリオの評価額",
  "pfScore": "加重 TeraScore",
  "pfIncome": "年間配当収入",
  "pfPe": "ポートフォリオの PER",
  "pfHoldings": "保有銘柄",
  "pfSectors": "セクター配分",
  "pfOther": "その他",
  "pfChecks": "ポートフォリオのチェック",
  "pfOk": "集中や質に関する警告はありません。",
  "pfInfo": "注",
  "pfShares": "株数",
  "pfPrice": "株価",
  "pfValueCol": "評価額",
  "pfWeight": "比率",
  "pfNote": "株価とスコアは最新のデータ更新（{d}）時点のものです。金額は {c} 建て。欧州の ETF はそれぞれの取引通貨で価格が付けられ、本日の為替レートで換算しています。",
  "reportTitle": "企業レポート",
  "printPdf": "印刷 / PDF として保存",
  "printHint": "印刷ダイアログで「PDF に保存」を選択してください。",
  "reportFinancials": "5年間の財務サマリー",
  "profile": "投資プロファイル",
  "ratedCompanies": "TeraScore のある企業",
  "installFooter": "アプリをインストール",
  "installBanner": "TeraStockX をスマートフォン、タブレット、パソコンにアプリとしてインストールできます。",
  "installHow": "インストール方法",
  "close": "閉じる",
  "installTitle": "TeraStockX をアプリとしてインストール",
  "installIntro": "TeraStockX はこのウェブサイトから直接インストールでき、アプリストアは不要で、ダウンロードサイズもごくわずかです。インストール後は他のアプリと同様に専用アイコンから全画面で起動し、常に最新のデータを表示します。",
  "installDone": "インストール済みのアプリを使用しています。",
  "installNow": "今すぐインストール",
  "installYourDevice": "お使いのデバイス",
  "installIos": "iPhone と iPad",
  "installAndroid": "Android",
  "installDesktop": "パソコン（Chrome、Edge）",
  "installNote": "アプリの内容はウェブサイトと同じです。データの更新は自動で届き、ウォッチリストとポートフォリオはこのデバイスに保存されます。削除するには、他のアプリと同じように削除してください。",
  "pfAddPlaceholder": "企業または ETF（名前またはティッカー）…",
  "pfScoreCover": "ポートフォリオの {p} をカバー",
  "pfEtfs": "ETF",
  "etfExpense": "経費率 {v}",
  "etfNoScore": "ETF には TeraScore がありません：ファンドには独自の財務諸表がないためです。",
  "etfYieldInput": "配当利回り（%）",
  "etfNote": "ETF には TeraScore がありません。加重 TeraScore とリスクは企業のみを対象としています。",
  "etfYieldMissing": "データソースは {list} の配当利回りを公表していません。配当収入に含めるには、利回りの列に入力してください（% 単位）。",
  "screensTitle": "クイック検索",
  "colChangeFy": "変化",
  "filtersAndScreens": "フィルターとクイック検索",
  "maxPe": "PER の上限",
  "minDrop": "12か月高値を下回る",
  "dropAtLeast": "{p} 以上",
  "colFromHigh": "高値から",
  "contact": "お問い合わせ",
  "marketToday": "今日のマーケット",
  "marketMore": "マーケットとイベント",
  "eventsTitle": "企業の主要イベント（8-K）",
  "pfMax": "全期間",
  "pfSince": "{d}以降",
  "pfMoveValue": "評価額の変化",
  "pfMoveScore": "TeraScoreの変化",
  "pfMoveNoScore": "まだ十分な履歴がありません：現行手法の週次TeraScoreは{d}から記録しています。",
  "pfMoveFy": "直近の会計年度と前年度の比較（当時判明していたデータに基づく）。",
  "pfMoveFyRange": "会計年度 {a} → {b}（当時判明していたデータに基づく）。",
  "pfMoveChartSub": "{c}建て。外国の価格は本日の為替レートで換算。",
  "pfMoveTop": "ポートフォリオを動かした要因",
  "pfMoveTopSub": "各保有銘柄の期間中の価格変化、ポートフォリオ評価額への影響、TeraScoreの変化。",
  "pfMoveMonthly": "月末価格を使用（日次終値はまだありません）：{list}。", "rbTitle": "リバランス", "rbIntro": "各銘柄の目標比率を入力すると、そのために売買すべき量を計算します。", "rbEqual": "均等配分", "rbCurrent": "現在の比率", "rbCash": "追加投資額", "rbBuyOnly": "買いのみ（売らない）", "rbWhole": "株数を整数に", "rbNow": "現在", "rbTarget": "目標", "rbAction": "対応", "rbAfter": "調整後", "rbBuy": "{n}株買う（{v}）", "rbSell": "{n}株売る（{v}）", "rbNone": "対応不要", "rbSum": "目標の合計: {p}", "rbSumOver": "100%を超えています。どれかを下げてください。", "rbLeft": "残る現金: {v}", "rbNote": "計算のみで、投資助言ではありません。税金・手数料・価格変動は考慮せず、株数は切り捨てています。", "bellTitle": "通知", "bellUnread": "未読{n}件", "bellAllRead": "すべて既読にする", "bellPortfolio": "ポートフォリオ", "bellWatch": "ウォッチリスト", "bellNone": "新しい通知はありません。", "bellIntro": "ポートフォリオとウォッチリストの変化をここに表示します：大きな値動き、TeraScoreの変化、重要な出来事、減配。", "bellNote": "通知はこのブラウザに表示されます。メールやスマートフォンへの通知はログイン機能とともに提供予定です。", "bellMove": "{t}: {v}（{w}）", "bellPf": "ポートフォリオ: {v}（{w}）", "pfDefaultName": "マイポートフォリオ", "pfNew": "新しいポートフォリオ", "pfNewPrompt": "新しいポートフォリオの名前：", "pfNewName": "ポートフォリオ {n}", "pfRename": "名前を変更", "pfRenamePrompt": "ポートフォリオの新しい名前：", "pfDelete": "ポートフォリオを削除", "pfDeleteConfirm": "ポートフォリオ「{p}」（{n} 銘柄）を削除しますか？元に戻せません。", "pfTry": "試してみる", "pfTryTitle": "お試しポートフォリオ：ある組み合わせがどうだったかを確認", "pfTryName": "お試し {n}", "pfTryHint": "お試しポートフォリオ：各企業にいくら投資するかを入力すると、下にそのリターン、最大下落、リスク、TeraScore が表示されます。ほかのポートフォリオは変わりません。", "pfTryEmpty": "お試しポートフォリオは空です。上で企業を選び、投資する金額を入力してください。", "pfSelect": "選択", "pfSelectAll": "すべて", "pfDeleteSel": "削除（{n}）", "pfDeleteSelConfirm": "選択した {n} 銘柄を削除しますか？", "pfDone": "完了", "pfUnitShares": "株", "pfAmount": "金額", "pfNeedAmount": "金額を入力してください。", "pfDrawdown": "最大下落", "paButton": "価格アラート", "paNow": "現在の価格：{p}", "paLabel": "株価がこの水準に達したら通知：", "paAdd": "設定", "paBelow": "{p}を下回る", "paAbove": "{p}を上回る", "paActive": "監視中", "paHit": "{d}に到達（{p}）", "paNeed": "0より大きい価格を入力してください。", "paRemove": "アラートを削除", "paNote": "アラートは TeraStockX を開いている間、このブラウザが監視します。取引時間中は価格が5分ごとに更新されます（約15分遅れ）。到達したアラートは1週間ベルに表示されます。メールでの通知はログイン機能の提供後に利用できるようになります。", "bellPrice": "価格アラート", "bellPriceBelow": "{t}が{p}を下回りました：{now}（{d}）", "bellPriceAbove": "{t}が{p}を上回りました：{now}（{d}）", "bellPriceWaiting": "監視中：", "invTitle": "著名投資家", "invWeight": "ポートフォリオの{w}", "invNew": "新規", "invAdd": "買い増し {p}", "invCut": "一部売却 {p}", "invSold": "全売却", "invNote": "SECへの13F報告書より（{d}時点）：大口投資家は四半期ごとに、期末から45日以内に米国株の保有を報告します。変化は前四半期と比べた株数の増減です。", "invNewsTitle": "著名投資家：直近の四半期", "invBought": "買い：", "invSoldLbl": "売り：", "ibTitle": "インサイダーの買付（30日）", "ibNote": "役員・取締役が自己資金で行った市場での買付（SEC Form 4、1万ドル以上）、過去30日間に提出されたもの。企業ごとに合計し、大きい順。", "ibPeople": "インサイダー：{n}人", "ibNone": "過去30日間にこのような買付の提出はありません。", "roleCeo": "CEO", "roleCfo": "CFO", "roleOfficer": "役員", "roleDirector": "取締役", "insiderFresh": "最近の提出：市場での買付", "insiderNoneSince": "{from}～{to}：インサイダーによる市場での売買はありませんでした。"
 },
 "pulse": {
  "themes": {
   "ai": "AI 関連株",
   "bigTech": "ビッグテック",
   "semis": "半導体",
   "banks": "銀行",
   "energy": "石油・ガス",
   "crypto": "暗号資産関連株"
  },
  "hlIndex": "{n} 本日 {v}",
  "hlTheme": "{n} 本日 {v}（最高 {b}、最低 {w}）",
  "hlUp": "{n} 本日 {v} 上昇",
  "hlDown": "{n} 本日 {v} 下落",
  "hlReport": "{n} が{f}を公表（{form}）",
  "annualReport": "年次報告書",
  "quarterlyReport": "四半期報告書",
  "hlScore": "{n} の TeraScore が {v} ポイント変化（現在 {o}）",
  "hlListing": "新規上場：{n}",
  "none": "今日表示する項目はありません。",
  "notYet": "マーケットの概要は次回のデータ更新後に表示されます。",
  "bestWorst": "最高 {b} · 最低 {w}",
  "asOf": "株価：{d}（約15分遅れ）。平日は株価、TeraScore、ニュース、新しい報告書が、米国の取引時間中は5分ごと、その前後は10分ごとに更新されます。",
  "headlines": "今日の大きな値動き",
  "themesTitle": "テーマ（時価総額加重の本日の変化）",
  "sectorsTitle": "今日のセクター",
  "gainers": "値上がり率上位（$2B 以上）",
  "losers": "値下がり率上位（$2B 以上）",
  "today": "今日",
  "reports": "新しい四半期報告書・年次報告書",
  "filed": "提出日",
  "scoreMoves": "昨日からの TeraScore の大きな変化",
  "newListings": "新規上場",
  "listed": "上場日",
  "note": "前日終値からの変化。テーマとセクターは時価総額で加重しています。TeraScore の変化は前日のスコアと比較しています。取引時間中は、時価総額が約 $20億を超える企業と最大級のファンドについて当日の変化を表示し、それより小さい銘柄は日次更新後に表示します。",
  "noFilings": "SEC への財務報告書はまだありません",
  "notScoredYet": "まだ評価されていません",
  "notScoredText": "TeraScore には少なくとも1つの年次報告書（10-K または 20-F）が必要です。新規上場企業は最初の年次報告書の後に評価され、それまでは株価、時価総額、入手できる四半期の数値を表示します。",
  "lastReport": "最新の報告書",
  "storiesTitle": "トップニュース",
  "storiesNote": "大企業（時価総額 $100億超）の過去数日間の重要な発表と大きな値動き。見出しは各企業が SEC に提出した書類からのもので、原文の英語のまま表示しています。",
  "kind": {
   "leadership": "経営陣の交代",
   "deal": "合併・買収",
   "results": "決算",
   "critical": "重大イベント",
   "major": "主要イベント",
   "restructuring": "リストラ",
   "cyber": "サイバーセキュリティ事案",
   "board": "取締役会の変更",
   "other": "お知らせ",
   "move": "大きな値動き"
  },
  "when": {
   "pre": "プレマーケット",
   "post": "時間外",
   "day": "本日",
   "last": "前回の取引日"
  , "lastPost": "前回の取引終了後"},
  "preNote": "取引開始前：以下の日次変化は前営業日（{d}）のものです。大企業のプレマーケットでの値動きはトップニュースにあります。",
  "postNote": "取引終了後：以下の日次変化は本日の取引のものです。大企業の時間外の値動きはトップニュースにあります。",
  "readMore": "プレスリリース（SEC）",
  "extLabel": "{w}：{p}",
  "storiesNone": "現在、大企業の大きなニュースはありません。", "holidayNote": "本日は米国の祝日です。株式市場は休場で、SECも書類を受け付けないため、企業の新しいニュースはありません。次の提出書類は{d}以降に届く見込みです。", "weekendNote": "週末は株式市場が休場で、SECも書類を受け付けないため、企業の新しいニュースはありません。次の提出書類は{d}以降に届く見込みです。", "marketHolidayNote": "米国株式市場は本日祝日のため休場です。企業の提出書類は引き続き届いています。", "secHolidayNote": "本日SECは書類を受け付けません（連邦祝日）。そのため企業の新しいニュースはありませんが、株式市場は開いています。次の提出書類は{d}以降に届く見込みです。", "holidayShort": "本日は米国の祝日：市場は休場、企業の新しいニュースなし。", "weekendShort": "週末：市場は休場、企業の新しいニュースなし。", "checked": "最終確認：{d}", "nextFilings": "次の提出書類は{d}以降",
  "moreNews": "すべてのニュース",
  "asOfShort": "株価：{d}、約15分遅れ",
  "themesShort": {
   "ai": "AI"
  },
  "sinceNews": "発表後",
  "sinceNote": "ニュースの横の数値：発表後の株価の変化（発表前の最後の終値が基準、プレマーケットと時間外取引を含む）。大きな値動きの横の数値：当日、プレマーケットまたは時間外の値動き。", "earlyToday": "本日は短縮取引日です：米国の取引所は {t} に閉まります（ニューヨーク時間13時）。", "earlyNext": "{d}：短縮取引日。米国の取引所は {t} に閉まります（ニューヨーク時間13時）。", "staleShort": "株価は現在更新されていません（最新の株価：{d}）。", "stale": "株価データの提供元が応答していないため、株価は現在更新されていません（最新の株価：{d}）。ニュースと新しい報告書は引き続き届きます。提供元が再び応答すれば、株価とマーケットの概要は自動的に戻ります。"
 },
 "screens": {
  "top": {
   "name": "TeraScore 上位",
   "desc": "評価済みのすべての企業、TeraScore の高い順。"
  },
  "bestRiskReward": {
   "name": "高スコア・低リスク",
   "desc": "TeraScore 70 以上かつリスク 30 以下、重大な警告なし、時価総額 $300M 以上。TeraScore からリスクを引いた値の順。"
  },
  "safeLongTerm": {
   "name": "長期で最も安全",
   "desc": "TeraScore ≥ 65、リスク ≤ 25、安定性 ≥ 70、財務健全性 ≥ 60、財務危機リスクが低い、重大な警告なし、時価総額 $2B 以上。低リスク、安定性、財務健全性の順。"
  },
  "lowRisk": {
   "name": "低リスク",
   "desc": "リスク 20 以下かつ重大な警告なし。リスクの低い順。"
  },
  "improvers": {
   "name": "前年からの改善幅が大きい",
   "desc": "TeraScore が前会計年度から 10 ポイント以上上昇、時価総額 $300M 以上。上昇幅の大きい順。"
  },
  "growth": {
   "name": "高成長",
   "desc": "直近会計年度の成長性 ≥ 75 かつ長期成長性 ≥ 70、TeraScore 55 以上、時価総額 $300M 以上。"
  },
  "value": {
   "name": "割安な優良企業",
   "desc": "バリュエーションスコア ≥ 70（利益とキャッシュフローに対して割安）、TeraScore ≥ 65、収益性 ≥ 60、重大な警告なし、時価総額 $300M 以上。"
  },
  "dividend": {
   "name": "安全な配当",
   "desc": "配当の安全性 ≥ 75 かつ配当利回り 2.5% 以上、時価総額 $300M 以上。利回りの高い順。"
  },
  "largeQuality": {
   "name": "大型優良企業",
   "desc": "時価総額 $50B 以上かつ TeraScore 70 以上。"
  },
  "highRisk": {
   "name": "高リスク",
   "desc": "リスク 70 以上、または財務危機リスクが高くリスク 55 以上、時価総額 $300M 以上。リスクの高い順。投機的な銘柄のため、慎重に。"
  },
  "decliners": {
   "name": "前年からの悪化幅が大きい",
   "desc": "TeraScore が前会計年度から 10 ポイント以上低下、時価総額 $300M 以上。低下幅の大きい順。"
  },
  "dip": {
   "name": "高値から下落、今は割安",
   "desc": "優良企業（TeraScore ≥ 65、リスク ≤ 40、重大な警告なし、時価総額 $300M 以上）のうち、株価が12か月高値（月末終値）より 20–50% 低いもの。TeraScore の高い順。それ以上の下落は除外しています。割安というより問題の兆候であることが多いためです。"
  },
  "lowPe": {
   "name": "低 PER",
   "desc": "PER が 3–12 の黒字企業のうち、バリュエーションスコアも 60 以上（EV/EBIT とキャッシュフロー利回りでも割安と確認）、TeraScore ≥ 60、安定性 ≥ 50、重大な警告なし、時価総額 $300M 以上のもの。PER 3 未満は一時的な利益によることが多いため除外しています。"
  }
 },
 "install": {
  "benefit1": "ホーム画面に他のアプリと並んで専用アイコン",
  "benefit2": "ブラウザのアドレスバーなしで全画面表示",
  "benefit3": "起動が速く、最後に見た企業はオフラインでも開けます",
  "benefit4": "自動で更新：再インストールもアプリストアも不要",
  "iphone1": "このページを Safari で開いてください。",
  "iphone2": "共有ボタン（上向き矢印の付いた四角）をタップします。iPhone では下部、iPad では右上にあります。",
  "iphone3": "下にスクロールして「ホーム画面に追加」をタップします。",
  "iphone4": "右上の「追加」をタップします。ホーム画面に TeraStockX のアイコンが表示されます。",
  "android1": "このページを Chrome で開いてください。",
  "android2": "上の「今すぐインストール」をタップするか、右上のメニュー（⋮）を開きます。",
  "android3": "「アプリをインストール」（または「ホーム画面に追加」）を選択します。",
  "android4": "「インストール」で確定します。アプリ一覧とホーム画面にアプリが表示されます。",
  "desktop1": "このページを Chrome または Edge で開いてください。",
  "desktop2": "上の「今すぐインストール」をクリックするか、アドレスバー右端のインストールアイコンをクリックします。",
  "desktop3": "「インストール」で確定します。",
  "desktop4": "TeraStockX は専用のウィンドウで開き、スタートメニュー、Dock、Launchpad から起動できます。"
 },
 "dividend": {
  "safe": "安全",
  "moderate": "やや安全",
  "risky": "リスクあり",
  "unsafe": "危険",
  "na": "評価なし",
  "safeText": "利益とフリーキャッシュフローで十分にカバーされ、確かな実績があります。",
  "moderateText": "カバーされていますが余裕は限られ、景気後退で圧迫される可能性があります。",
  "riskyText": "カバーが薄いか財務に余裕がなく、減配の可能性が現実的にあります。",
  "unsafeText": "利益やキャッシュフローでカバーされていないか、最近減配しました。さらなる減配の可能性が高いです。",
  "naText": "評価に必要なデータが不足しています。",
  "parts": {
   "priceStability": "株価の安定性",
   "fcfPayout": "フリーキャッシュフローによるカバー",
   "earningsPayout": "利益によるカバー",
   "leverage": "レバレッジ",
   "trackRecord": "配当実績",
   "stability": "利益の安定性"
  },
  "partsText": {
   "priceStability": "市場リスクスコア（株価のボラティリティと最大下落）：急落は減配に先行することがよくあります。",
   "fcfPayout": "支払配当 / フリーキャッシュフロー：40% 以下で 100 点（REIT は 80%）、120% 以上（REIT は 130%）またはフリーキャッシュフローがマイナスの場合は 0 点。",
   "earningsPayout": "支払配当 / 純利益：50% 以下で 100 点、150% 以上または赤字の場合は 0 点。REIT は評価対象外。",
   "leverage": "純有利子負債 / EBITDA：1倍以下で 100 点、5倍以上で 0 点。銀行、保険会社、REIT は評価対象外。",
   "trackRecord": "連続配当年数（60%）と連続増配（40%）、最大10年。過去10年間の 10% を超える減配1回につき 35 点減点。",
   "stability": "過去5年のうち黒字だった年の割合。"
  }
 },
 "pw": {
  "position": "{t} がポートフォリオの {w} を占めています（{l} 超）。",
  "sector": "{s} がポートフォリオの {w} を占めています（{l} 超）。",
  "few": "保有銘柄が {n} 銘柄のみ：{m} 銘柄未満では、ポートフォリオが個別企業のリスクにさらされます。",
  "critical": "重大な警告：{list}。",
  "distress": "財務危機リスクが高い：{list}。",
  "weak": "TeraScore が {s} 未満：{list}。",
  "unscored": "評価なし（データ不足）：{list}。"
 },
 "ocr": {
  "button": "スクリーンショットから",
  "loading": "文字認識を読み込んでいます（初回のみ、約 9 MB）…",
  "reading": "画像を読み取っています… {p}%",
  "privacy": "画像はお使いのデバイスの外に送信されず、ブラウザ内で読み取られます。",
  "found": "認識した保有銘柄：{n}",
  "check": "ティッカーと株数を確認し、必要に応じて修正してから追加してください。",
  "inPortfolio": "現在ポートフォリオにある株数：{n}（置き換えられます）",
  "add": "ポートフォリオに追加",
  "cancel": "キャンセル",
  "close": "閉じる",
  "none": "画像から銘柄が見つかりませんでした。ティッカーまたは企業名と株数がはっきり写った、より鮮明で大きなスクリーンショットを試すか、手動で追加してください。",
  "failed": "文字認識に失敗しました：{e}",
  "needShares": "チェックしたすべての行に株数を入力してください。",
  "hint": "ヒント：証券会社アプリの保有銘柄一覧のスクリーンショットが最適です。複数枚をまとめて選択できます。",
  "readingN": "画像 {i} / {n} を読み取っています… {p}%",
  "foundImages": "認識した保有銘柄：{n}（画像 {k} 枚から）",
  "estimated": "≈ 評価額 ÷ 株価、ご確認ください"
 , "summary": "{ok}件は追加可能、{c}件は要確認", "checkIt": "株数を確認してください", "conflict": "読み取った数値が一致しません。株数を確認してください", "noShares": "画像に株数がありません。入力してください", "classPick": "どの種類の株式ですか？", "unknown": "企業を認識できませんでした", "pick": "ティッカーまたは企業名", "maybe": "候補:", "needCompany": "チェックした各行の企業を選んでください。", "valueOnly": "画像に評価額しか表示されていない場合、株数はそこから推定しています（アプリの株価は当サイトとわずかに異なることがあります）。確認するか、株数が表示された画像を追加してください。", "removeMissing": "スクリーンショットにないものをポートフォリオから削除（{n}：{list}）"},
 "dq": {
  "partial": "部分的",
  "partialTitle": "部分的な分析：TeraScore の {p}% がデータに基づいています。データ不足で評価できなかった分野（最大でも 50 として扱われます）：{d}。",
  "partialTitleParts": "部分的な分析：TeraScore の {p}% がデータに基づいています。複数の指標が欠けています。",
  "little": "データ不足",
  "littleTitle": "TeraScore を算出するにはデータが不足しています：9分野のうち少なくとも5分野が評価可能である必要があります。",
  "none": "分析なし",
  "noneTitle": "財務データを含む年次報告書はまだありません。",
  "newListing": "新規上場",
  "newTitle": "最近上場：最初の年次報告書の後に TeraScore が付きます。",
  "newBadge": "新規",
  "legend": "「部分的 · 65%」= 分析が不完全で、TeraScore のうちこの割合だけがデータに基づいていることを示します。80% 未満で表示されます。データのない分野は最大でも中立の {s} として扱われるため、欠落がスコアを押し上げることはありませんが、結果の確実性は低くなります。",
  "noticePartialTitle": "部分的な分析：TeraScore の {p}% がデータに基づいています。",
  "noticePartial": "企業の提出書類にデータがないため、次の分野は評価できませんでした：{d}。これらは中立の {s}、または企業の他の分野の平均がそれより低い場合はその平均として扱われるため、データの欠落が TeraScore を押し上げることはありません。完全に分析された企業よりスコアの確実性は低くなります。",
  "noticePartialParts": "企業の提出書類に一部の指標がありません。各分野内でそれらは除外され、他の指標のウェイトが比例して大きくなるため、TeraScore は完全に分析された企業より確実性が低くなります。",
  "noticeLittle": "TeraScore には評価可能な分野が少なくとも5つ必要ですが、この企業は {n} 分野です。評価できた分野を以下に示します。",
  "estimated": "他の報告値から推定：{list}。",
  "est": {
   "capex": "設備投資 ≈ その企業の通常の設備投資対売上高比率、または減価償却費（企業が独自の XBRL 要素でのみ報告しているため）",
   "operatingIncome": "営業利益 ≈ 税引前利益（または純利益 + 法人税等）+ 支払利息（企業が営業利益の行を報告していないため）",
   "totalDebt": "負債 = 0（過去2年間に借入も支払利息も報告されていないため）"
  },
  "partialShort": "部分的 · {p}%",
  "coverageBadge": "分析の完了度 {p}%（一部データなし）",
  "partialMobile": "データ {p}%"
 },
 "dims": {
  "profitability": {
   "name": "収益性",
   "q": "企業は売上と資本をどれだけ効率よく利益に変えているか？",
   "summary": "営業利益率 {operatingMargin}、純利益率 {netMargin}、ROIC {roic}、ROE {roe}。"
  },
  "cashFlow": {
   "name": "キャッシュフローの質",
   "q": "報告された利益は現金に裏付けられているか？",
   "summary": "FCF マージン {fcfMargin}、純利益の FCF 転換率 {fcfConversion}、発生主義比率 {accrualRatio}、株式報酬は売上高の {sbcToRevenue}。"
  },
  "balanceSheet": {
   "name": "財務健全性",
   "q": "利益と自己資本に対して、どれだけの負債を抱えているか？",
   "summary": "純有利子負債/EBITDA {netDebtToEbitda}、負債/自己資本 {debtToEquity}、インタレスト・カバレッジ {interestCoverage}、Altman Z'' {altmanZ}。"
  },
  "liquidity": {
   "name": "流動性",
   "q": "短期の債務を短期の資産で賄えるか？",
   "summary": "流動比率 {currentRatio}、当座比率 {quickRatio}、現金比率 {cashRatio}。"
  },
  "growth1y": {
   "name": "成長性（直近の会計年度）",
   "q": "売上、利益、キャッシュフローの前年比の勢い。",
   "summary": "前年比で売上高 {revenueYoY}、営業利益 {operatingIncomeYoY}、EPS {epsYoY}、フリーキャッシュフロー {fcfYoY}。"
  },
  "growthLong": {
   "name": "長期の成長性",
   "q": "最大5年間の複利成長。",
   "summary": "{windowYears}年 CAGR：売上高 {revenueCagr}、EPS {epsCagr}、FCF {fcfCagr}、1株当たり純資産 {bookValuePerShareCagr}。"
  },
  "consistency": {
   "name": "安定性",
   "q": "業績はどれだけ予測しやすく、底堅いか？",
   "summary": "黒字の年 {profitableYearsRatio}、FCF がプラスの年 {fcfPositiveRatio}。売上成長率のばらつき {revenueVolatility}。Piotroski F スコア {piotroski}。"
  },
  "capitalAllocation": {
   "name": "資本配分",
   "q": "資本は株主への還元と再投資にどれだけうまく使われているか？",
   "summary": "株式数の年間変化 {shareChangeYearly}、株主還元利回り {shareholderYield}、FCF に対する配当性向 {payoutRatio}、ROIC の変化 {roicChange}。"
  },
  "valuation": {
   "name": "バリュエーション",
   "q": "ファンダメンタルズに対して株価はどれだけ割高か？",
   "summary": "PER {peRatio}、EV/EBIT {evToEbit}、FCF 利回り {fcfYield}、PSR {psRatio}、PEG {pegRatio}。"
  },
  "risk": {
   "name": "リスク",
   "q": "投資の総合的なリスク（低いほど良い）。",
   "summary": "財務危機リスク：{distress}。年率ボラティリティ {volatility}、最大下落率（5年）{maxDrawdown}。"
  },
  "marketRisk": {
   "name": "市場リスク",
   "q": "",
   "summary": ""
  }
 },
 "grades": {
  "excellent": "非常に優秀",
  "strong": "優秀",
  "moderate": "普通",
  "weak": "弱い",
  "poor": "不良",
  "na": "データなし"
 },
 "riskGrades": {
  "excellent": "非常に低い",
  "strong": "低い",
  "moderate": "中程度",
  "weak": "高い",
  "poor": "非常に高い",
  "na": "データなし"
 },
 "distress": {
  "low": "低い",
  "medium": "やや高い",
  "high": "高い",
  "lowText": "現在のデータに財務危機の兆候はありません。",
  "mediumText": "いくつかの警告サインがあり、注視が必要です。",
  "highText": "複数の指標が深刻な財務危機を示しています。"
 },
 "outlook": {
  "up": "改善",
  "flat": "横ばい",
  "down": "悪化",
  "unknown": "履歴が不十分",
  "upText": "ファンダメンタルズはここ数年、着実に改善しています。",
  "flatText": "ファンダメンタルズはおおむね横ばいです。",
  "downText": "ファンダメンタルズはここ数年で悪化しています。",
  "unknownText": "少なくとも3会計年度分が必要です。"
 },
 "verdict": {
  "excellent": "ほとんどの評価軸で非常に強いファンダメンタルズ。",
  "strong": "堅実なファンダメンタルズを持つ財務的に健全な企業。",
  "moderate": "明確な強みと弱みが混在するファンダメンタルズ。",
  "weak": "ファンダメンタルズが弱く、一層の注意が必要です。",
  "poor": "深刻なファンダメンタルズ上の弱点。",
  "na": "総合評価に必要なデータが不足しています。"
 },
 "styles": {
  "quality": "クオリティ",
  "growth": "グロース",
  "value": "バリュー",
  "income": "インカム",
  "speculative": "投機的"
 },
 "sectors": {
  "technology": "テクノロジー",
  "healthcare": "ヘルスケア",
  "financials": "金融",
  "realEstate": "不動産",
  "consumerDiscretionary": "一般消費財",
  "consumerStaples": "生活必需品",
  "industrials": "資本財",
  "energy": "エネルギー",
  "utilities": "公益事業",
  "communication": "通信サービス",
  "materials": "素材",
  "shell": "ペーパーカンパニー / SPAC",
  "other": "その他"
 },
 "metrics": {
  "cashRunway": [
   "資金の持続期間",
   "流動性の高い資産（現金、または流動資産から棚卸資産と売掛金を除いたもの）で、現在のマイナスのフリーキャッシュフローを何年賄えるか。流動性スコアの上限になります：0.75年以下 = 0 点、3年以上 = 100 点。"
  ],
  "grossMargin": [
   "売上総利益率",
   "売上総利益 / 売上高。"
  ],
  "operatingMargin": [
   "営業利益率",
   "営業利益（EBIT）/ 売上高。"
  ],
  "netMargin": [
   "純利益率",
   "純利益 / 売上高。"
  ],
  "fcfMargin": [
   "FCF マージン",
   "フリーキャッシュフロー（営業キャッシュフロー − 設備投資）/ 売上高。"
  ],
  "roe": [
   "自己資本利益率（ROE）",
   "純利益 / 平均自己資本。自己資本がマイナスの場合は評価しません。"
  ],
  "roa": [
   "総資産利益率（ROA）",
   "純利益 / 平均総資産。"
  ],
  "roic": [
   "投下資本利益率（ROIC）",
   "NOPAT（EBIT ×（1 − 実効税率））/ 平均投下資本（自己資本 + 有利子負債 − 現金）。"
  ],
  "fcfConversion": [
   "FCF 転換率",
   "フリーキャッシュフロー / 純利益。純損失の場合、FCF がプラスなら 60 点。"
  ],
  "accrualRatio": [
   "発生主義比率",
   "（純利益 − 営業キャッシュフロー）/ 平均総資産。値が高いと、利益が現金に裏付けられていないことを示します。"
  ],
  "sbcToRevenue": [
   "株式報酬 / 売上高",
   "株主の持分を希薄化させる非現金報酬。"
  ],
  "capexToRevenue": [
   "設備投資比率",
   "設備投資 / 売上高。"
  ],
  "currentRatio": [
   "流動比率",
   "流動資産 / 流動負債。"
  ],
  "quickRatio": [
   "当座比率",
   "（流動資産 − 棚卸資産）/ 流動負債。"
  ],
  "cashRatio": [
   "現金比率",
   "現金及び現金同等物 / 流動負債。"
  ],
  "debtToEquity": [
   "負債 / 自己資本",
   "有利子負債 / 自己資本。自己資本がマイナスの場合は 0 点。"
  ],
  "equityRatio": [
   "自己資本比率",
   "自己資本 / 総資産。"
  ],
  "liabilitiesToAssets": [
   "負債 / 資産",
   "負債合計 / 総資産。"
  ],
  "netDebt": [
   "純有利子負債",
   "有利子負債 − 現金。マイナス = ネットキャッシュ。"
  ],
  "netDebtToEbitda": [
   "純有利子負債 / EBITDA",
   "純有利子負債の返済に必要な EBITDA の年数。ネットキャッシュは EBITDA がプラスなら 100 点、そうでなければ 50 点（現金が減っているため）。EBITDA がマイナスで純有利子負債がある場合は 0 点。"
  ],
  "interestCoverage": [
   "インタレスト・カバレッジ",
   "EBIT / 支払利息。支払利息がなければ 100 点。"
  ],
  "goodwillToAssets": [
   "のれん・無形資産 / 総資産",
   "買収によって生じた資産の割合。減損のリスクがあります。"
  ],
  "payoutRatio": [
   "配当性向（FCF 比）",
   "支払配当 / フリーキャッシュフロー。配当がない場合は評価しません。"
  ],
  "bookValuePerShare": [
   "1株当たり純資産",
   "自己資本 / 発行済株式数。"
  ],
  "altmanZ": [
   "Altman Z'' スコア",
   "6.56·（運転資本/資産）+ 3.26·（利益剰余金/資産）+ 6.72·（EBIT/資産）+ 1.05·（自己資本/負債）。< 1.1 は危険、> 2.6 は安全。"
  ],
  "piotroski": [
   "Piotroski F スコア",
   "収益性、レバレッジ、流動性、業務効率に関する9つの二択テスト（0–9）。"
  ],
  "revenueYoY": [
   "売上高成長率（前年比）",
   "前会計年度からの変化。"
  ],
  "operatingIncomeYoY": [
   "営業利益成長率（前年比）",
   "前会計年度からの変化。基準値がマイナスの場合は算出不能。"
  ],
  "netIncomeYoY": [
   "純利益成長率（前年比）",
   "前会計年度からの変化。基準値がマイナスの場合は算出不能。"
  ],
  "epsYoY": [
   "EPS 成長率（前年比）",
   "希薄化後1株当たり利益の前年比。直近年度が赤字なら 0 点。"
  ],
  "fcfYoY": [
   "FCF 成長率（前年比）",
   "フリーキャッシュフローの前年比。"
  ],
  "revenueCagr": [
   "売上高 CAGR",
   "最大5年間の年平均成長率。"
  ],
  "epsCagr": [
   "EPS CAGR",
   "最大5年間の希薄化後 EPS の年平均成長率。"
  ],
  "fcfCagr": [
   "FCF CAGR",
   "最大5年間のフリーキャッシュフローの年平均成長率。"
  ],
  "bookValuePerShareCagr": [
   "1株当たり純資産 CAGR",
   "1株当たり自己資本の年平均成長率。"
  ],
  "revenueGrowthYearsRatio": [
   "増収の年",
   "期間内で売上高が前年を上回った年の割合。"
  ],
  "marginTrend": [
   "営業利益率の変化",
   "期間の最初の年から最後の年までの営業利益率の変化（ポイント）。"
  ],
  "roicChange": [
   "ROIC の変化",
   "期間の最初の年から最後の年までの ROIC の変化（ポイント）。"
  ],
  "profitableYearsRatio": [
   "黒字の年",
   "期間内で純利益がプラスだった年の割合。"
  ],
  "fcfPositiveRatio": [
   "FCF がプラスの年",
   "期間内でフリーキャッシュフローがプラスだった年の割合。"
  ],
  "revenueVolatility": [
   "売上成長率のばらつき",
   "年間売上成長率の標準偏差。"
  ],
  "marginVolatility": [
   "利益率のばらつき",
   "営業利益率の標準偏差（金融機関は純利益率）。"
  ],
  "shareChangeYearly": [
   "株式数の変化（年率）",
   "プラス = 希薄化、マイナス = 自社株買い。"
  ],
  "marketCap": [
   "時価総額",
   "株価 × 発行済株式数。"
  ],
  "enterpriseValue": [
   "企業価値（EV）",
   "時価総額 + 有利子負債 − 現金。"
  ],
  "peRatio": [
   "株価収益率（PER）",
   "時価総額 / 純利益（TTM）。赤字は 0 点。"
  ],
  "psRatio": [
   "株価売上高倍率（PSR）",
   "時価総額 / 売上高（TTM）。"
  ],
  "pbRatio": [
   "株価純資産倍率（PBR）",
   "時価総額 / 自己資本。"
  ],
  "evToEbit": [
   "EV / EBIT",
   "企業価値 / 営業利益（TTM）。"
  ],
  "evToEbitda": [
   "EV / EBITDA",
   "企業価値 / EBITDA（TTM）。"
  ],
  "fcfYield": [
   "FCF 利回り",
   "フリーキャッシュフロー（TTM）/ 時価総額。"
  ],
  "pfcfRatio": [
   "株価 / FCF",
   "時価総額 / フリーキャッシュフロー（TTM）。"
  ],
  "pegRatio": [
   "PEG レシオ",
   "PER を EPS CAGR（%）で割った値。成長率がマイナスまたは赤字なら 0 点。"
  ],
  "dividendYield": [
   "配当利回り",
   "支払配当（TTM）/ 時価総額。"
  ],
  "shareholderYield": [
   "株主還元利回り",
   "（配当 + 自社株買い、TTM）/ 時価総額。"
  ],
  "priceReturn1y": [
   "株価、1年",
   "調整後株価の12か月間のトータルリターン。"
  ],
  "priceCagr5y": [
   "株価 CAGR、5年",
   "調整後株価の年率リターン。"
  ],
  "volatility": [
   "ボラティリティ（年率）",
   "36か月間の月次対数リターンの標準偏差 × √12。"
  ],
  "maxDrawdown": [
   "最大下落率（5年）",
   "株価の高値から安値までの最大の下落。"
  ]
 },
 "flags": {
  "negativeEquity": [
   "自己資本がマイナス",
   "負債が資産を上回っています。積極的な自社株買いの結果のこともありますが、財務的な逼迫を示すことが多いです。"
  ],
  "persistentLosses": [
   "赤字の継続",
   "少なくとも2会計年度連続の純損失。"
  ],
  "lossLastYear": [
   "直近年度が純損失",
   "直近の会計年度は純損失で終わりました。"
  ],
  "negativeFcf": [
   "フリーキャッシュフローがマイナス",
   "営業と投資で生み出す以上の現金を使っており、外部からの資金調達が必要です。"
  ],
  "lowCurrentRatio": [
   "流動比率が 1.0 未満",
   "流動負債が流動資産を上回っています（流動比率 {value}）。営業キャッシュフローが強ければ対応可能です。"
  ],
  "interestCoverageCritical": [
   "インタレスト・カバレッジ不足",
   "EBIT で支払利息を {value} しか賄えず、債務の返済が危ぶまれます。"
  ],
  "interestCoverageWeak": [
   "インタレスト・カバレッジが低い",
   "EBIT で支払利息を {value} しか賄えません。"
  ],
  "altmanDistress": [
   "Altman Z'' が危険ゾーン",
   "Z'' スコア {value} は危険水準 1.1 を下回っています。"
  ],
  "altmanGrey": [
   "Altman Z'' がグレーゾーン",
   "Z'' スコア {value}：危険ゾーンでも安全ゾーン（> 2.6）でもありません。"
  ],
  "debtWithoutEbitda": [
   "EBITDA がマイナスで純有利子負債あり",
   "純有利子負債があるのに、その返済に充てるプラスの EBITDA を生んでいません。"
  ],
  "highLeverage": [
   "高いレバレッジ",
   "純有利子負債は EBITDA の {value} に相当します。"
  ],
  "revenueDecline": [
   "大幅な減収",
   "売上高が前年比 {value} 変化しました。"
  ],
  "heavyDilution": [
   "株主持分の大幅な希薄化",
   "株式数が年平均 {value} 増加しています。"
  ],
  "highSbc": [
   "株式報酬が多い",
   "株式報酬は売上高の {value} に相当します。"
  ],
  "lowEarningsQuality": [
   "利益の質が低い",
   "発生主義比率 {value}：利益が営業キャッシュフローを大きく上回っています。"
  ],
  "dividendUncovered": [
   "配当が FCF でカバーされていない",
   "配当がフリーキャッシュフローを上回っています（配当性向 {value}）。"
  ],
  "goodwillHeavy": [
   "のれん・無形資産が多い",
   "総資産の {value} がのれんと無形資産で、減損のリスクがあります。"
  ],
  "staleData": [
   "古い財務データ",
   "最新の年次報告書は {value} に終わる期間を対象としています。"
  ],
  "deepDrawdown": [
   "株価の大幅下落",
   "株価は5年間の高値から {value} 下落しました。"
  ],
  "netCash": [
   "ネットキャッシュ",
   "現金が有利子負債を {value} 上回っています。"
  ],
  "highMargin": [
   "高い営業利益率",
   "営業利益率 {value}。"
  ],
  "highRoic": [
   "高い投下資本利益率",
   "ROIC {value}、一般的な資本コストを大きく上回ります。"
  ],
  "alwaysProfitable": [
   "分析対象のすべての年で黒字",
   "{years} 会計年度すべてで純利益がプラス。"
  ],
  "strongGrowth": [
   "力強い長期成長",
   "売上高 CAGR {value}。"
  ],
  "buybacks": [
   "自社株買いによる株式数の純減",
   "株式数が年平均 {value} 減少しています。"
  ],
  "altmanSafe": [
   "Altman Z'' が安全ゾーン",
   "Z'' スコア {value}。"
  ],
  "strongCashConversion": [
   "高いキャッシュ転換",
   "フリーキャッシュフローは純利益の {value} に相当します。"
  ],
  "bankruptcyFiling": [
   "破産または管財手続きの申立て",
   "様式 8-K 項目 1.03、{value} 提出。"
  ],
  "restatement": [
   "財務諸表の訂正",
   "様式 8-K 項目 4.02（過去に公表した財務諸表に依拠できない）、{value} 提出。"
  ],
  "debtAcceleration": [
   "債務の期限の利益喪失",
   "様式 8-K 項目 2.04（金融債務の期限を早める事由の発生）、{value} 提出。"
  ],
  "delistingNotice": [
   "上場廃止の通知",
   "様式 8-K 項目 3.01（上場基準の不充足）、{value} 提出。"
  ],
  "auditorChange": [
   "監査人の交代",
   "様式 8-K 項目 4.01（監査を担当する会計士の交代）、{value} 提出。"
  ],
  "insiderBuying": [
   "インサイダーによる買付",
   "過去12か月に {count} 人のインサイダーが市場で合計 {value} の株式を買い付けました。"
  ],
  "insiderSelling": [
   "インサイダーによる大量売却",
   "過去12か月にインサイダーが事前に定めた取引計画以外で {value} を売却しました（時価総額の {share}）。"
  ]
 },
 "events": {
  "1.03": "破産または管財手続き",
  "4.02": "財務諸表の訂正",
  "2.04": "金融債務の期限の利益喪失",
  "3.01": "上場廃止の通知 / 上場基準違反",
  "5.01": "支配権の異動",
  "2.01": "買収または売却の完了",
  "2.05": "リストラ / 事業撤退",
  "2.06": "重要な減損",
  "4.01": "監査人の交代",
  "1.01": "重要な契約",
  "1.02": "重要な契約の終了",
  "1.05": "重大なサイバーセキュリティ事案",
  "5.02": "経営陣の交代（CEO、CFO、取締役会議長）"
 },
 "raw": {
  "income": "損益計算書",
  "cashflow": "キャッシュフロー計算書",
  "balance": "貸借対照表",
  "revenue": "売上高",
  "costOfRevenue": "売上原価",
  "grossProfit": "売上総利益",
  "researchAndDevelopment": "研究開発費",
  "operatingIncome": "営業利益（EBIT）",
  "depreciationAndAmortization": "減価償却費",
  "interestExpense": "支払利息",
  "pretaxIncome": "税引前利益",
  "incomeTaxExpense": "法人税等",
  "netIncome": "純利益",
  "epsDiluted": "希薄化後 EPS（$）",
  "sharesDiluted": "希薄化後株式数（加重平均）",
  "operatingCashFlow": "営業キャッシュフロー",
  "capex": "設備投資",
  "freeCashFlow": "フリーキャッシュフロー",
  "shareBasedCompensation": "株式報酬",
  "dividendsPaid": "支払配当",
  "buybacks": "自社株買い",
  "totalAssets": "総資産",
  "currentAssets": "流動資産",
  "cash": "現金及び現金同等物",
  "inventory": "棚卸資産",
  "accountsReceivable": "売掛金",
  "goodwill": "のれん",
  "intangibleAssets": "無形資産",
  "totalLiabilities": "負債合計",
  "currentLiabilities": "流動負債",
  "totalDebt": "有利子負債",
  "equity": "自己資本",
  "retainedEarnings": "利益剰余金",
  "sharesOutstanding": "発行済株式数"
 },
 "method": {
  "btPending": "バックテストの結果は次回のデータ更新後に表示されます。",
  "btCaveats": "注意点：対象は現在上場している企業のみです（破綻・上場廃止した企業は含まれないため、最も低いスコアの企業の実際の成績はさらに悪かったことになります）。株価は配当を含みません。すべての年に現在のセクター基準を使っています。ウェイトは同じ期間で調整したため、実際の予測力はやや低い可能性があります。過去の結果は将来を保証するものではなく、投資助言でもありません。",
  "btDividend": "配当の安全性：翌年に減配したのは「安全」の {safe}、「やや安全」の {moderate}、「リスクあり」の {risky}、「危険」の {unsafe} でした。",
  "btRisk": "リスク：リスクが最も低い5分位では、12か月以内の最大下落率の平均は {lo}、株価が半分以下になった銘柄は {blo}。最もリスクが高い5分位では {hi} と {bhi}。",
  "btLoss": "翌年の赤字：翌年に赤字になった企業とならなかった企業を1組ずつ比べると、赤字企業の TeraScore の方が低かった確率は {p} でした（{y} 企業・年。50% = 当て推量、100% = 完全）。",
  "btIc": "検証した {k} 時点のうち {share} で、TeraScore が高いほど平均してその後12か月の成績が良好でした（平均順位相関 {ic}。0 = 関係なし、1 = 完全）。",
  "btWorst": "下位 20%",
  "btBest": "上位 20%",
  "btDrawdown": "平均最大下落率",
  "btBigLoss": "50% 超下落",
  "btExcess": "超過リターン（12か月）",
  "btAvg": "平均スコア",
  "btQuintile": "5分位",
  "btIntro": "この手法は過去のデータでも検証しました。{from} から {to} まで四半期ごとに、各企業を当時評価できたとおりに評価し（すでに公表済みの年次報告書のみ、その日の株価で）、その後12か月の結果と比較しました。観測数 {n}、企業数 {c}、時価総額 {mc} 以上。超過リターン：その企業の12か月の株価変化から、同じ日の中央値の企業の変化を引いた値。",
  "btTitle": "どれくらい信頼できるか？ バックテスト",
  "runwayText": "フリーキャッシュフローがマイナス（現金を消費している）の場合、流動性のスコアは資金の持続期間に見合う水準までに制限されます。流動性の高い資産で現在の資金流出を何年賄えるか（{bad}年以下 = 0 点、{good}年以上 = 100 点）。",
  "smoothText": "利益率と資本利益率（ROIC、ROE、ROA）は、直近年度を {a}%、その前の2年間の平均を {b}% として評価するため、例外的な1年でスコアが大きく振れることはありません。企業ページでは、この3年ベースの値を最新値の下に表示しています。",
  "title": "評価手法",
  "intro": "各企業を、監査済みの年次報告書（10-K / 20-F）と最新の四半期報告書（10-Q）から同じデータテンプレートに整理します。各指標を 0–100 のスコアに変換し、各評価軸はその指標の加重平均です。100 が最良です。ただしリスクは低いほど良好です。",
  "scaling": "スコアは 0 点となる値と 100 点となる値の間で直線的に変わり、その範囲外は上限・下限で打ち切ります。分野内で欠けている指標は除外し、残りのウェイトを再配分します。分野は、ウェイトの半分以上を占める指標が揃っている場合にのみ評価します。データの充足度は、TeraScore のうちデータに基づく割合（ウェイトベース）です。",
  "partial": "部分的な分析。企業の提出書類にある分野のデータがない場合、その分野は TeraScore では中立の {s}、または企業の他の分野の平均がそれより低い場合はその平均として扱われます。したがってデータの欠落がスコアを押し上げることはありません（バックテストでは、欠落のある企業は同じスコアの完全な企業より成績が悪化しました）。欠落ではなく算出不能な数値（ゼロやマイナスからの成長率、投下資本がマイナスの ROIC、無配企業の配当性向）は、単に分野から除外します。データの充足度は、TeraScore のうちデータに基づく割合（ウェイトベース）です。80% 未満の場合、一覧では企業名と TeraScore の間に「◐ 部分的 · 65%」と表示し、企業ページでは 100% 未満のときに割合と欠けている分野を表示します。評価可能な分野が5つ未満の場合は TeraScore を付けず（「データ不足」）、年次報告書がまだない企業は「分析なし」または「新規上場」と表示します。",
  "estimates": "推定値。営業利益の行を報告していない企業では、営業利益（EBIT）を税引前利益に支払利息を加えた値で近似します（銀行・保険会社を除く）。直近2会計年度に借入も支払利息も報告しておらず、固定負債が資産の 15% 未満の企業は無借金とみなします。企業ページにはこうした推定を一覧表示し、元データには報告されたとおりの数値を表示します。設備投資を独自の XBRL 要素でのみ報告し、SEC の標準データに含まれない企業もあります。その場合は、両方が報告されている最も近い年度におけるその企業自身の設備投資対売上高比率から推定し、それもなければ減価償却費から推定します。",
  "bands": "評価の区分：",
  "profiles": "銀行、保険会社、証券会社（金融プロファイル）と REIT（不動産プロファイル）は、調整した指標と基準で評価します。異なる点は以下に示しています。",
  "overall": "TeraScore（総合）",
  "overallText": "9つのファンダメンタル分野の加重平均（エンジン 2.1）。ウェイトは以下のバックテストに基づいて調整しました。将来の勝ち組と負け組、将来の赤字をよりよく見分けた分野（安定性、バリュエーション、キャッシュフロー）はウェイトを高く、見分けられなかった分野（流動性、財務健全性 – リスクスコアでは 30% の比重を維持）は低くしています。各企業ページの「TeraScore を押し上げる要因、押し下げる要因は？」では、各分野の寄与を表示します：50 + Σ ウェイト ×（スコア − 50）。",
  "riskTitle": "リスク",
  "distressTitle": "財務危機リスク",
  "distressText": "点数：Altman Z'' 危険ゾーン +3 / グレーゾーン +1、FCF がプラスでない状態での自己資本マイナス +2、FCF マイナス +1、純損失 +1、インタレスト・カバレッジ < 1.5倍 +2、EBITDA がマイナスで純有利子負債あり +1、自己資本比率 < 5%（金融機関）+2。2–3 点 = やや高い、4 点以上 = 高い。",
  "trendTitle": "長期トレンド",
  "trendText": "長期成長性 70% + 直近年度の成長性 30% に、営業利益率のトレンドに応じて最大 ±5 点を調整。≥ 65 は改善、40–64 は横ばい、< 40 は悪化。過去を示すもので、予測ではありません。",
  "stylesTitle": "投資プロファイル",
  "stylesText": "クオリティ：収益性 ≥ 70、安定性 ≥ 70、財務健全性 ≥ 60、重大な警告なし。グロース：長期成長性 ≥ 70。バリュー：バリュエーション ≥ 65。インカム：FCF でカバーされた配当利回り ≥ 2%。投機的：重大な警告がある、またはほとんどの年が赤字。",
  "sectorTitle": "セクター比較",
  "sectorText": "各スコアは、同じセクターの分析済み全企業の中での順位（パーセンタイル）も示します。",
  "limitsTitle": "限界",
  "limitsText": "スコアは報告された財務数値と市場価格のみに基づいています。経営の質、競争上の地位、ニュース、会社の業績見通しは反映していません。投資助言ではありません。",
  "logosText": "企業ロゴは Financial Modeling Prep の公開ロゴ画像を使用しています。ロゴは各企業の商標であり、識別のためだけに表示しています。ロゴのない企業は頭文字で表示します。",
  "profileGeneral": "一般",
  "profileFinancial": "金融",
  "profileRealEstate": "不動産",
  "eventsTitle": "企業の主要イベント（8-K）",
  "eventsText": "重要イベントは過去12か月の SEC 様式 8-K から、影響の大きい項目のみを抽出しています。破産（1.03）と財務諸表の訂正（4.02）は重大な警告、債務の期限の利益喪失（2.04）、上場廃止の通知（3.01）、監査人の交代（4.01）は警告で、いずれもリスクと財務危機のスコアを高めます。",
  "relativeTitle": "セクター内での相対評価",
  "relativeText": "利益率、資本利益率、資本構成、流動性、バリュエーション倍率は業種によって大きく異なります。これらの指標のスコアは、50% が絶対評価（上記の基準）、50% が相対評価です。相対評価では、セクター内の確立した同業他社（時価総額 ≥ $300M、売上高 ≥ $50M、20社以上）の10パーセンタイルから90パーセンタイルの間で、その企業がどこに位置するかを見ます。各指標の横にはセクターの中央値を表示します。成長性、安定性、リスクの指標は絶対基準のみを使います。",
  "insiderText": "過去12か月の SEC 様式 4 の四半期データセットに基づきます。市場での買付と売却のみを対象とします。2人以上のインサイダーによる合計 $100,000 以上の買付は強み、10b5-1 計画外での時価総額の 1% を超える売却は警告です。",
  "currencyTitle": "外国企業と通貨",
  "currencyText": "米国に上場する外国企業（様式 20-F / 40-F、IFRS）は報告通貨のまま分析し、比率は通貨の影響を受けません。バリュエーションでは、米ドル建ての時価総額を ECB の参照レートで換算します（ECB が公表しない通貨は他の情報源を使用）。外国民間発行体は四半期の XBRL 報告書を提出しないため、バリュエーションには直近の会計年度を使います。",
  "historyText": "TeraScore の変化では、各企業を各会計年度末時点で当時入手できた情報だけで評価します。その年度までの年次報告書、直前12か月の 8-K イベント、その日の株価（時価総額は現在の時価総額、株価の変化、株式数の変化から推定）です。過去の年度には TTM の数値、インサイダーのデータ、現在の市場データは使わず、すべての年度に現在のセクター基準を適用します。さらに毎週月曜日の更新ごとに現在の TeraScore のスナップショットを保存し、4週間・13週間の変化は、少なくともその期間より前の最新のスナップショットと比較します。",
  "peersText": "類似企業は同じセクターから選びます。各候補との距離は時価総額の対数の差で、業種が異なる場合は規模の差 4.5倍に相当するペナルティを加えます。そのため同じ業種で規模の近い企業が先に表示され、最大級の企業はセクター内の最大級の企業と比較されます。対象は評価済みの企業のみで、1社につき1つの株式クラスです。",
  "dividendText": "配当の安全性は、現在の配当が維持される可能性を 0 から 100 で評価します。75 以上は安全、55–74 はやや安全、35–54 はリスクあり、35 未満は危険です。データのない要素は除外し、残りのウェイトを再調整します。",
  "portfolioText": "ポートフォリオの TeraScore、リスク、配当利回りは、保有評価額で加重した平均です。PER は総評価額を保有分に帰属する利益で割った値です（赤字企業を除く）。警告：1銘柄が {p} 超、1セクターが {s} 超、保有銘柄が {n} 未満、重大な警告、高い財務危機リスク、低い TeraScore。",
  "quarterlyText": "四半期の数値は、10-Q と 10-K から直近12四半期分を表示します。フロー項目は3か月分の金額で、直接報告された値か、年初からの累計値から算出した値です。第4四半期は年間の金額から最初の9か月分を引いた値です。1株当たりの数値と株式数は、3か月分として報告されている場合のみ、その後の株式分割を調整して表示します。貸借対照表の項目は四半期末時点の値です。",
  "portfolioEtfText": "ETF（上場投資信託）も追加できます。日々の価格で評価され、TeraScore はなく、ファンドはすでに分散されているため、銘柄比率、セクター、保有銘柄数のチェックからは除外されます。配当利回りは Nasdaq が公表している場合はそこから取得し、ない場合は手動で入力できます。",
  "zero": "0 点",
  "hundred": "100 点"
 },
 "ai": {
  "button": "AIに質問",
  "title": "AIアシスタント",
  "intro": "このページの数値や評価方法について質問してください。わかりやすく説明します。",
  "placeholder": "質問を入力…",
  "send": "送信",
  "close": "閉じる",
  "note": "回答はAIが作成しており、誤りを含む場合があります。投資助言ではありません。",
  "error": "現在アシスタントを利用できません。しばらくしてから再度お試しください。",
  "rate": "このアドレスからの質問が多すぎます。1時間後に再度お試しください。",
  "thinking": "考え中…",
  "qCompany1": "流動性とは何ですか？",
  "qCompany2": "リスクスコアがこの値になる理由は？",
  "qCompany3": "TeraScoreを押し上げ・押し下げている要因は？",
  "qMethod1": "TeraScoreはどのように計算されますか？",
  "qMethod2": "リスクスコアとは何ですか？",
  "qMethod3": "部分的な分析とは何ですか？"
 }
};
