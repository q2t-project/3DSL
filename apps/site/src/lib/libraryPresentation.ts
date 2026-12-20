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
  "26122005": "一社ずつなら届く荷物が、二社同時だと届かないのはなぜか",
  "26122001": "同じ一言が、なぜ依頼になるのか",
};
export const subjectEntries = [
  { id: "26111901", name: "因果" },
  { id: "26112101", name: "化学工学" },
  { id: "26112201", name: "学問体系" },
  { id: "26120301", name: "時間" },
  { id: "26120302", name: "会社法" },
  { id: "26120901", name: "財務・会計" },
  { id: "26121101", name: "哲学" },
  { id: "26122001", name: "言語学" },
  { id: "26122005", name: "産業" },
];
// Representative route is defined by the live finance reader.
export const previewRoutes: Record<string, string> = { "26120901": "k-overview" };
export const previewFrames: Record<string, number> = {
  // content.md documents frame 135 as the overview of the 17 groups.
  "26112201": 135,
  // The model creator_memo identifies frame 1 as the abstract overview.
  "26120302": 1,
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
  if (id === "26120302") return "会社法の抽象全景（表示1）の概観";
  if (id === "26120901") return "初期表示でたどるK社の流れの概観";
  if (id === "26122005") return "産業全景と各設例を含む原図の概観";
  return "初期表示の概観";
}

// One bounded reading route for each published guide. These anchors return to
// instructions; the hosted readers keep their own navigation and camera state.
export const readingPaths: Record<string, {
  start: string;
  steps: string[];
  check: string;
  limit?: string;
  sources: ReadingSourceLink[];
  related: { id: string; reason: string }[];
}> = {
  "26122005": {
    start: "二社が同じ緊急便を当てにするとき、各社の計画と実際に運べる量を比べる。",
    steps: [
      "「一社の判断と産業全体」で「在庫」を選び、「２社を比較」を開く。",
      "「緊急便20個」のまま、「Ａ社だけ」と「両社実施」で納品できる合計を比べる。",
      "「両社実施」を保って「緊急便40個」に切り替え、どの不足が解消するか確かめる。"
    ],
    check: "一社ずつの計画では足りていた緊急便が、二社同時では何個足りないか。予備在庫を減らす判断と、輸送の余力を誰が維持するかを分けて説明できるか。",
    limit: "注文数、輸送枠、資金は説明用の仮定。別の試算に数量を持ち越さない。",
    sources: [
      { label: "輸送量の単位を確かめる", reference: "src-3" },
      { label: "発注の変動が上流に伝わる仕組みを読む", reference: "src-18" }
    ],
    related: [{ id: "26120901", reason: "在庫に資金が拘束される期間を、仕入れと支払いの時点から確かめる。" }]
  },
  "26122001": {
    start: "同じ発話が場面によって違う働きを持つことから、研究分野のつながりを読む。",
    steps: [
      "「全体骨格」で「確認と依頼を比べる」を選ぶ。",
      "「返事から分かる範囲を確かめる」から「全体骨格で場面と変異を見る」へ進む。",
      "「見れる」で世代差・時代差を比べ、過去の資料の読み方を経て場面と変異へ戻る。"
    ],
    check: "文の意味、受け手の解釈、実際の行為の結果を分け、話者間の違いから過去の変化を断定できない理由を説明できるか。",
    limit: "発話は説明用の作例。15分野は代表的な範囲で、すべての理論や言語を網羅しない。",
    sources: [
      { label: "Essentials of Linguistics 第2版", url: "https://ecampusontario.pressbooks.pub/essentialsoflinguistics2/" }
    ],
    related: [{ id: "26112201", reason: "共通座標で学問群と知見の受け渡しを確かめる。" }]
  },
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
      },
      {
        "id": "26122001",
        "reason": "言語学の研究分野・認知・表現・計算への接点を共通座標で詳しく読む。"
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
    "related": []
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
      }
    ]
  }
};

