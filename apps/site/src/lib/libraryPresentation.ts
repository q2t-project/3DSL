import type { ReadingSourceLink } from "./readerSources";

// Editorial entry points and preview ranges; model titles and summaries remain
// in document_meta. A frame is selected explicitly when the work's guide
// identifies a different overview from the default opening frame.
export const entryQuestions: Record<string, string> = {
  "26111901": "観察した結果と介入の効果はどう違うか",
  "26112101": "蒸留と吸収にはどんな共通点があるか",
  "26112201": "物理学と工学は互いに何を渡しているか",
  "26120301": "測定した間隔と感じた長さはどう違うか",
  "26120302": "会社が変わると、誰に請求できるか",
  "26120901": "利益が出ていても、返済日に現金が足りないのはなぜか",
  "26121101": "偽の命題でも、意味は分かるか",
};
export const subjectEntries = [
  { id: "26111901", name: "因果" },
  { id: "26112101", name: "化学工学" },
  { id: "26112201", name: "学問体系" },
  { id: "26120301", name: "時間" },
  { id: "26120302", name: "会社法" },
  { id: "26120901", name: "財務・会計" },
  { id: "26121101", name: "哲学" },
];
export const overviewImages: Record<string, { name: string; caption: string }> = {
  "26120302": { name: "overview.webp", caption: "会社法の全景の紹介画像" },
  "26120901": { name: "overview.webp", caption: "初期表示でたどるK社の流れ" },
};
export const previewFrames: Record<string, number> = {
  // content.md documents frame 135 as the overview of the 17 groups.
  "26112201": 135,
};
export function formatWorkDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("ja-JP", {
        timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric",
      }).format(date)
    : value;
}

export function workCategory(id: string) {
  return id === "26010501" ? "理念・構想" : "主題";
}
export function previewCaption(id: string) {
  if (id === "26112201") return "17学問群の全景（表示135）の概観";
  if (overviewImages[id]) return overviewImages[id].caption;
  return "初期表示の概観";
}

// One bounded reading route for each published work. These anchors return to
// instructions; the hosted readers keep their own navigation and camera state.
export const readingPaths: Record<string, {
  start: string;
  steps: string[];
  check: string;
  limit?: string;
  sources: ReadingSourceLink[];
  related: { id: string; reason: string }[];
}> = {
  "26111901": {
    "start": "観察の記録から判断する問いと、条件を操作して結果を比べる問いを、同じ図で読み分ける。",
    "steps": [
      "「点灯の原因」を開き、「何がランプを灯したか」から「同じ記録を生むもう一つの配線」へ進む。",
      "「入れた時と切った時の差」で、スイッチだけを固定した場合を二つの配線で比べる。",
      "「どこまで証拠で言えるか」まで読み、通常運転の記録と強制操作の記録から確かめられることを分ける。"
    ],
    "check": "通常運転の記録が同じでも、スイッチだけを操作した結果は違うことを、二つの配線で説明できるか。どの記録を根拠にした判断かも確かめる。",
    "limit": "二つの配線と点灯率は、この作品のために設定した思考実験。",
    "sources": [
      {
        "label": "観察・介入・反事実を読む（『因果推論の科学』第7・8章）",
        "url": "https://books.bunshun.jp/ud/book/num/9784163915968"
      }
    ],
    "related": [
      {
        "id": "26120301",
        "reason": "時間を進める読み方を、出来事の順序と測定する間隔の区別から確かめる。"
      }
    ]
  },
  "26112101": {
    "start": "操作を支える共通の知識と、操作ごとの成立条件を分けて読む。",
    "steps": [
      "「蒸留と吸収を比べる」を開く。",
      "「共通する気液平衡」で、二つの操作が共有する関係を読む。",
      "「蒸留」と「物理吸収」を切り替え、揮発性の差と溶けやすさがそれぞれどう関わるか比べる。"
    ],
    "check": "共通する気液平衡と、蒸留で使う揮発性の差・物理吸収で使う溶けやすさの違いを、分けて説明できるか。",
    "sources": [
      {
        "label": "蒸留の分離を確かめる（NPTEL）",
        "url": "https://nitsri.ac.in/Department/Chemical%20Engineering/Distillation_Notes-PartVI.pdf"
      },
      {
        "label": "吸収の分離を確かめる（NPTEL）",
        "url": "https://archive.nptel.ac.in/content/storage2/courses/103103035/module4/lec1.pdf"
      }
    ],
    "related": [
      {
        "id": "26112201",
        "reason": "操作を支える知識を読んだ後に、法則・モデルと測定値が物理と工学の間をどう行き来するか比べる。"
      }
    ]
  },
  "26112201": {
    "start": "法則・モデルが設計へ向かう関係と、測定値が研究へ戻る関係を、同じ全景で比べる。",
    "steps": [
      "「群間の関係」で「物理 → 工学」を選び、「法則・モデル」を何に使うか読む。",
      "「工学 → 物理」に替え、「測定値」を何に使うか比べる。",
      "それぞれの「分野間の事例」を開き、物理から工学へは「熱力学 → 機械工学」、工学から物理へは「測定データ　ひずみの時系列を渡す」で確かめる。",
      "「選んだ群間の関係に戻る」で、事例を全景の受け渡しに戻して読む。"
    ],
    "check": "物理から工学へ渡る法則・モデルと、工学から物理へ返る測定値を分け、それぞれ受け手が何を判断するために使うか説明できるか。",
    "sources": [
      {
        "label": "熱力学を使う設計（MIT）",
        "url": "https://ocw.mit.edu/courses/2-60j-fundamentals-of-advanced-energy-conversion-spring-2020/pages/syllabus/"
      },
      {
        "label": "検出器の較正（LIGO）",
        "url": "https://doi.org/10.1103/PhysRevD.95.062003"
      },
      {
        "label": "観測から理論を検証する（LIGO・Virgo）",
        "url": "https://arxiv.org/abs/1602.03841"
      }
    ],
    "related": [
      {
        "id": "26112101",
        "reason": "設計へ渡る知識を、蒸留と吸収が共有する気液平衡と操作ごとの成立条件で確かめる。"
      }
    ]
  },
  "26120301": {
    "start": "同じ区間でも、間隔を測る問いと、本人の感じ方を尋ねる問いを分けて読む。",
    "steps": [
      "五つの入口から「長さ」を選ぶ。",
      "同じ区間について、時計で測る間隔と、本人が感じた長さへ分かれる枝を読む。",
      "時間が速く過ぎたかという問いも別に確かめ、「資料で確かめる」から対応する研究へ進む。"
    ],
    "check": "何分だったか、どれほど長く感じたか、時間が速く過ぎたかを、測り方・尋ね方の違いとともに言い分けられるか。",
    "sources": [
      {
        "label": "感じた長さと時間の過ぎ方を別々に尋ねる研究",
        "reference": "feel"
      }
    ],
    "related": [
      {
        "id": "26111901",
        "reason": "スイッチを入れた後にランプが灯った。出来事の順序を記録すれば、点灯の原因まで分かるだろうか。"
      }
    ]
  },
  "26120302": {
    "start": "会社自体、会社が負う債務、会社が持つ債権を、効力発生の前後で別々に追う。",
    "steps": [
      "「法人の前後を比べる」を開く。",
      "「同じ会社に何が起きるか」で「吸収分割」を選ぶ。",
      "「Cへの債務」と「Dへの債権」を切り替え、Cが請求する相手と、Dに請求する会社を分けて追う。",
      "「Cの請求先」「Dへの債権者」を確かめ、「骨格に戻る」で全景へ戻る。"
    ],
    "check": "この吸収分割の設例で、Cが請求する相手とDに請求する会社を分け、A・Bが存続することとは別に説明できるか。",
    "limit": "この設例は、契約でCへの債務をBへ移し、Dへの債権をAに残す。必要な債権者保護手続を行い、Aが重ねて債務を負う事情や保証等は置かない。元の会社にも請求できるかは、個別の条件による。",
    "sources": [
      {
        "label": "吸収分割契約の定め（会社法758条・作品の参照版）",
        "url": "https://laws.e-gov.go.jp/law/417AC0000000086/20260812_508AC0000000064#Mp-At_758"
      },
      {
        "label": "承継の効力（会社法759条・作品の参照版）",
        "url": "https://laws.e-gov.go.jp/law/417AC0000000086/20260812_508AC0000000064#Mp-At_759"
      }
    ],
    "related": [
      {
        "id": "26120301",
        "reason": "同じ会社や債権者を前後で追った後に、出来事の順序と時計で測る区間の長さを分けて読む。"
      },
      {
        "id": "26120901",
        "reason": "誰に返済義務があるかを追ったら、今度はその会社が返済日にいくら支払えるかを考える。"
      }
    ]
  },
  "26120901": {
    "start": "K社の決算と翌期の返済日を行き来し、当期の利益・期末に残る現金・返済に必要な現金を読み分ける。",
    "steps": [
      "「K社の流れ」の「当期の決算」で、利益20万円と営業活動による現金の減少30万円を見比べる。",
      "「K社の資金表を数字で読む（万円）」を開き、期首現金50万円から期末現金20万円までを計算する。",
      "「翌期の返済」で、手元の20万円と返済予定の元本60万円を比べる。"
    ],
    "check": "返済に足りない40万円は、どの二つの数字の差か。利益20万円を手元の現金にもう一度加えられない理由も説明できるか。",
    "limit": "K社は本作の設例。当期の投資・財務活動による現金の増減はゼロで、期末から返済までほかの入出金がない場合を比べる。",
    "sources": [
      {
        "label": "営業・投資・財務活動によるキャッシュフローの区分（IFRS財団、IAS第7号の概要・英語）",
        "url": "https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows/"
      }
    ],
    "related": [
      {
        "id": "26120302",
        "reason": "返済前に会社が事業を分けたら、債権者はどちらの会社に請求できるか。別の設例で吸収分割契約を読む。"
      }
    ]
  },
  "26121101": {
    "start": "「赤い駒は青い駒の左にある」。この文が表す配置を思い浮かべることと、机の上で実際の配置を確かめることを、同じ図で比べる。",
    "steps": [
      "「Viewerで大きく開く」を選ぶ。スマホでは「探す」を開く。「命題」と入力して「検索」を押し、点の「命題」を選ぶ。",
      "「条件違いの比較」で「何を表すか」を前景化し、「意味（Sinn）」と「可能な状況」へ進む線を追う。スマホでは「詳細」から比較欄を開く。",
      "比較欄に戻り、「現実に照らして真か」を前景化する。「現実との照合」から「真偽」へ進む線を追い、「前景化を解除」で全景へ戻る。"
    ],
    "check": "実際には赤い駒が右にあった。文を聞いただけで分かったことと、机を見て初めて分かったことを分けて説明できるか。",
    "limit": "駒の例と図の座標は、この作品で原文を読み解くために設けたもの。",
    "sources": [
      {
        "label": "真かどうかを知らずに命題を理解できること（原文4.024）",
        "reference": "wittgenstein-original",
        "fragment": "4.024"
      }
    ],
    "related": [
      {
        "id": "26111901",
        "reason": "「スイッチが点灯の原因だ」という文を確かめるには、どんな記録が要るか。二つの配線で比べる。"
      }
    ]
  }
};
