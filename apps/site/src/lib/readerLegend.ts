// Hosted presentation layer. Keep the work's original HTML and model intact.
type Legend = {
  scope: string; axes: string; points: string; relations: string;
  names: string; selection: string; reading: string; evidence: string; controls: string;
};
const legends: Record<string, Legend> = {
  "26111901": {
    scope: "点灯・人の行為・観察や介入を結び、結果の仕組みと証拠からの判断を見比べる。",
    axes: "Xは＋側に装置・行為・結果、−側に観察・推論・説明。Yは出来事の進む向き（認識側は問いや手順の順）。Zは記述・分布・判断などの層で、実測値の大小ではない。",
    points: "点は装置、出来事、判断などの対象。名前を選ぶと、その点と接続する関係を読める。",
    relations: "矢印の元から先へ、線の言葉を挟んで読む。将来→今→過去の破線は未来の言明を遡って吟味する向きで、物理的な時間逆行ではない。",
    names: "点名と関係語を区別する。文字の面や向きも配置の一部なので、回転して読む。",
    selection: "選んだ点や読み筋の関係が前に出る。薄い周囲は文脈であり、関係の確実性が低いことを意味しない。",
    reading: "入口の問い、概念一覧または図から選び、説明と接続先を読む。初期表示に戻すと選択・順路を解除して全景を表示する。",
    evidence: "点灯の配線は仕組みを比較する作例。観察・介入・反事実の区別と、参照資料・編者の配置は別に扱う。",
    controls: "ドラッグで回転、右ドラッグ・二本指で移動、ホイール・ピンチ・＋／−で拡縮。「選択を解除」は視点を保って概念・経路の強調を外す。「選択に寄る」は選んだ概念と接続先、または経路の今の段を収める。「全体を表示」は選択と回転を保って全図を収める。「初期表示に戻す」は選択・順路と視点を初期化する。図にフォーカスしたときのEscapeは解除、Homeは初期表示。"
  },
  "26112101": {
    scope: "現象、単位操作、プロセス設計を、操作の成立条件と系の境界からたどる。",
    axes: "Xは対象・扱う側面、Yは知識の用途、Zは局所・界面から全工程までの境界。量・実時間は単位を示した局所図で読む。",
    points: "点は現象・操作・設計条件など。分離では気液平衡のように複数の操作を支える概念も置く。",
    relations: "骨格の線は対象・用途・境界のいずれかを変える。細い破線は流れ・制御・依存など。線の途中の位置や角度に工程上の意味はない。",
    names: "点名・関係語は座標面に固定される。横から細く見える文字は回転して読む。",
    selection: "選んだ操作を支える関係を前景化し、周囲の図形を薄くする。分離の比較では操作固有の色と共有する濃い灰色の関係を区別する。",
    reading: "蒸留と吸収などを比べ、点名から説明へ進む。設例の前提・単位・収支の境界は局所図と合わせて読む。",
    evidence: "便覧第Ⅰ〜Ⅴ編の18章から代表する問いを選んだ。五つの操作群や章の配置は本作の整理で、設例は仮定を伴う。",
    controls: "ドラッグで回転、ホイール・ピンチで拡縮、二本指・Shift＋ドラッグで移動。「選択を解除」は視点・条件・比較の範囲を保って選択を外す。「選択に寄る」と「全体を表示」は条件と回転を保って、選んだ対象または今の範囲を収める。「前の表示に戻る」は表示履歴を戻し、「初期表示に戻す」は五つの操作群と初期条件へ戻す。比較は案内のボタンから開き、倍率を変えても表示範囲は切り替わらない。"
  },
  "26112201": {
    scope: "17学問群の全景から、分野・知見の受け渡し・受け手の新しい問いをたどる。",
    axes: "Xは対象領域、Yは探究・設計・利用の主な役割、Zは個別経路で知見から問いが立つ段差。未設定のZは表示上の基準面に置く。時代は表示を切り替える。",
    points: "関係を選ぶと○が渡す側、◆が受け取る側。研究・実践の経路には□（受けて渡す）もある。",
    relations: "渡す側から受け手へ、何が渡り、どの問いに使われるかを読む。軸に沿う関係は矢印でも示す。",
    names: "群名・分野名・役割名を区別する。近くにあるだけで知見を受け渡すとは限らない。",
    selection: "選択した群・分野・関係と、画面に示される対象範囲を確認する。Z未設定を知見の高さの比較に使わない。",
    reading: "全景の見方、学問群、群間の関係を選び、渡る知見と受け手の問いを説明欄で確認する。",
    evidence: "座標への配置は、分野の対象・役割を見比べるための整理。関係ごとの根拠と収録範囲は各説明に付く出典を読む。",
    controls: "立体・上から・横からで向きを切り替える。主読解の「選択に寄る」は選んだ分野・役割・関係を収め、「全体を表示」は選択と回転を保って今の群・全景・比較を収める。学問群、歴史、暮らしの問いは表示範囲の切り替え。分野や群間の関係は一覧から選び直し、比較からは画面に示す元の関係へ戻る。"
  },
  "26120301": {
    scope: "順序・長さ・現在・向き・時機から時間の区別を読む。全要素では生活場面・思想家・史料も現れる。",
    axes: "Xは元の比較面で経験・判断と測定対象・自然過程を区別する。Yは比較面を分け、正側の史料は年代順（距離は年数に比例しない）。Zは読図の段。主図の距離は時間量ではない。局所の実時刻は別に読む。",
    points: "立方体は生活の場面、輪は問い、丸は区別、三角は立場、板は史料や制度を表す。",
    relations: "矢印に沿い、途中の語を挟んで読む。破線は編者による比較、点線は資料への接続。批判・回答・論証などは線語で読み分ける。",
    names: "大きい名前は広い範囲から読む概念や入口。点名と関係語は座標に固定され、作用線の縦書きは向きに沿う。",
    selection: "点を選ぶと接続線が濃くなり、解説欄にも線の向きと言葉が現れる。背景化は選択に伴うもので重要度ではない。",
    reading: "五つの区別から選んで問い・立場・資料へ進む。概念の全景と全要素は異なる表示範囲。",
    evidence: "論者の応答と編者が並べた比較を区別する。史料・文献は「資料で確かめる」や収録範囲・出典から読む。",
    controls: "一本指・左ドラッグで回転、二本指・右ドラッグで移動、ピンチ・ホイール・＋／−で拡縮。図にフォーカスして矢印キー、Shift＋矢印、Homeも使える。"
  },
  "26120302": {
    scope: "全8編の代表線から、会社をめぐる帰属・効力・救済・責任を読み、個別の条件比較へ進む。",
    axes: "Xは主体と役割、Yは設例内の観測時点、Zは制度上の配置。全景の高さを金額に換算しない。数量資料は単位付きの表などで読む。",
    points: "会社・構成員・意思決定機関・代表者・債権者などを区別する。同じ役割の別人を同一主体とみなさない。",
    relations: "構成員→株式・持分を持つ→会社のように、両端・線語・方向を合わせて読む。帰属と行為、効力と責任を区別する。",
    names: "主体・役割の名と法的関係の語を区別する。図中の名称と説明・条文参照を照合する。",
    selection: "帰属・効力・救済・責任の問いを重ね、前景の関係をたどる。薄い周囲は同じ全景の文脈。",
    reading: "代表線から関係・条件・条文へ進み、元の問い・全景のどこに対応するかを確認する。",
    evidence: "法令の参照先と作例・編者の構造整理は区別する。条文・版・適用条件は作品情報と各説明から確かめる。",
    controls: "「選択を解除」は、視点・場面・設例の条件を保って選択を外す。全8編の図では問いの絞り込みも解除する。「選択に寄る」は選んだ点・線・問いの経路を今の角度で画面に収める。「全体を表示」は選択や回転を保って今の場面を画面に収める。全8編の図へは「全景へ」で移る。"
  },
  "26120901": {
    scope: "K社の設立から決算・返済までをたどり、取引の記録と資金の判断をつなぐ。ほかの会社の設例は個別に読む。",
    axes: "Xは主体と役割、Yは各設例での出来事や観測の順序、Zは活動・記録・判断の層。Yの間隔は日数や金額を表さない。",
    points: "球は活動・状態、箱は記録・測定、輪は評価・判断。期首と期末の残高は面で、期間の集計は帯で示す。",
    relations: "線に沿って活動から記録へ、記録から判断へ進む。決定を実行する線は判断の層から下へ向かう。",
    names: "名前で主体や決算の時点を確かめる。K社の資金表の金額は万円単位で読む。",
    selection: "濃い線が選んだ論点、薄い線が周囲の構造。「全体で位置を見る」で両者を見比べる。",
    reading: "「当期の決算」で利益と期末現金を確かめ、「翌期の返済」で返済額と比べる。資金表で計算を追い直せる。",
    evidence: "K社の数値は本作の設例。キャッシュフローの区分はIAS第7号の概要を参照。",
    controls: "「K社の流れ」から場面を選ぶ。「論点に寄る」で拡大し、「全体で位置を見る」で周囲の関係を確かめる。"
  },
  "26121101": {
    scope: "『論理哲学論考』の35の論点を配置し、命題が示す意味と、その真偽を確かめる手順を比べる。",
    axes: "「像と命題」ではX方向に認識側と記述対象を結び、Y方向に命題と照合を分ける。Z方向に意味と真偽をそれぞれたどる。距離は測定値を表さない。",
    points: "点は命題・像・現実などの概念。薄い面はまとまった範囲を読むための目印。",
    relations: "実線は構成・表象・照合などの関係を示す。破線は共通条件や限界への参照。線の言葉で関係を読み分ける。",
    names: "点の名前と線の言葉を組み合わせて読む。「意味（Sinn）」の括弧内は原文の用語。",
    selection: "「何を表すか」と「現実に照らして真か」を切り替える。どちらの経路でも「命題」から「像」への線が残る。",
    reading: "「命題」を起点に、一方は「可能な状況」へ、もう一方は「現実との照合」へ進む。",
    evidence: "点や関係の詳細から原文の命題番号を確認できる。座標と経路の分け方は本作の解釈。",
    controls: "Viewerで「命題」を検索し、点を選ぶ。スマホでは「探す」から検索し、「詳細」で比較欄を開く。ホイールかピンチで拡大し、「前景化を解除」で全景に戻る。"
  },
};
const fields: [keyof Legend, string][] = [
  ["scope", "この図の範囲"], ["axes", "軸と配置"], ["points", "点と形"], ["relations", "線と方向"],
  ["names", "名前と文字"], ["selection", "今の選択"], ["reading", "図と解説の対応"], ["evidence", "根拠と整理"],
  ["controls", "操作方法"],
];
// The work page also covers the offline finance reader and the Viewer-only work.
export function readingLegendSections(id: string) {
  const legend = legends[id];
  if (!legend) throw new Error("Missing reading legend: " + id);
  return fields.map(([key, title]) => ({ title, text: legend[key] }));
}

const htmlEntities: Record<string, string> = {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => htmlEntities[c] ?? c);

type Sample = [id: string, caption: string, artwork: string];
type Samples = { background: string; points: Sample[]; relations: Sample[] };

function circle(radius: number, fill: string, stroke = fill, width = 0) {
  return `<circle cx="28" cy="12" r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}

function square(radius: number, fill: string, stroke: string, width: number) {
  return `<rect x="${28 - radius}" y="${12 - radius}" width="${2 * radius}" height="${2 * radius}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}

function polygon(points: string, fill: string, stroke = fill, width = 0) {
  return `<polygon points="${points}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}

function lineSample(color: string, width: number, arrow: string, {
  dash = "none", arrowColor = color, arrowStroke = "none", cap = "butt",
} = {}) {
  return `<line x1="4" y1="12" x2="52" y2="12" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="${cap}"/>`
    + polygon(arrow, arrowColor, arrowStroke, arrowStroke === "none" ? 0 : 0.7);
}

// These are cropped, horizontal examples of the hosted renderers’ marks and
// arrows. Their captions name specific readings or the scope of a visual role.
const causalityArrow = "48,12 40,15.6 40,8.4";
const chemicalArrow = "35.2,12 28,15.4 28,8.6";
const academicArrow = "43.1,12 31.1,16.8 31.1,7.2";
const timeArrow = "52,12 45,15 45,9";
const companyArrow = "52,12 44,16 44,8";
const academicActive = "#fff4c2";
const samples: Record<string, Samples> = {
  "26111901": {
    background: "#17232c",
    points: [
      ["cause", "丸（Xが0以上）「原因」", circle(4.3, "#FFC18A", "#17232c", 1.1)],
      ["observation", "四角（Xが負）「観察」", square(3.8, "#9DD8EF", "#17232c", 1.1)],
    ],
    relations: [
      ["causal", "実線の例　原因から結果への「因果」", lineSample("#F5B783", 3.1, causalityArrow)],
      ["future-review", "破線の例　将来から今へ「今、回避できるか」", lineSample("#D7AFE9", 1.15, causalityArrow, {dash: "7 4"})],
    ],
  },
  "26112101": {
    background: "#fcfbf7",
    points: [
      ["operation-group", "四角の例　操作群「流動・混合」", square(4.3, "#176d56", "#fcfbf7", 1.2)],
      ["phenomenon", "丸の例　現象「熱移動」", circle(4.3, "#30688e", "#fcfbf7", 1.2)],
    ],
    relations: [
      ["axis", "実線の例　輸送の知識で流動・混合の成立を評価", lineSample("#30688e", 1.3, chemicalArrow)],
      ["control", "破線の例　乾燥から水分測定へ「水分を観測」", lineSample("#75448b", 2.4, chemicalArrow, {dash: "6 4"})],
    ],
  },
  "26112201": {
    background: "#102521",
    points: [
      ["source", "空心の丸　知見を渡す側", circle(7, "#102521", academicActive, 2.2)],
      ["target", "塗りつぶした菱形　知見を受け取る側", polygon("28,5 35,12 28,19 21,12", academicActive, academicActive, 2.2)],
      ["relay", "空心の四角　知見を受けて渡す側", square(7, "#102521", academicActive, 2.2)],
    ],
    relations: [
      ["observe", "破線　測定した値や観測の結果を研究へ戻す", lineSample("#91e1f1", 2, academicArrow, {dash: "7 4", arrowStroke: "#102521", cap: "round"})],
      ["method", "点線　同じ方法を別の対象へ渡す", lineSample("#dfb5ff", 2, academicArrow, {dash: "1.2 5", arrowStroke: "#102521", cap: "round"})],
    ],
  },
  "26120301": {
    background: "#fcfbf6",
    points: [
      ["scene", "立方体　生活の場面",
        polygon("19,9 28,4 37,9 28,14", "#e6b775", "#99552d", 1.3)
        + polygon("19,9 28,14 28,22 19,17", "#e6b775", "#99552d", 1.3)
        + polygon("28,14 37,9 37,17 28,22", "#e6b775", "#99552d", 1.3)],
      ["question", "輪　問い", circle(6, "#fcfbf6", "#16655c", 2.2)],
      ["concept", "丸　区別", circle(5.2, "#a9c5d4", "#46677b", 1.3)],
      ["position", "三角　立場", polygon("28,4.3 34.7,17.1 21.3,17.1", "#d4b7cf", "#73566e", 1.3)],
      ["history", "板　史料や制度", polygon("24,7 32,3 32,17 24,21", "#b9c9aa", "#4d694e", 1.3)],
    ],
    relations: [
      ["comparison", "破線　編者による比較", lineSample("#708792", 1.15, timeArrow, {dash: "6 4"})],
      ["source-link", "点線　資料への接続", lineSample("#75846c", 1.15, timeArrow, {dash: "2 4"})],
    ],
  },
  "26120302": {
    background: "#0d191b",
    points: [
      ["company", "空心の楕円の例　会社", '<ellipse cx="28" cy="12" rx="7" ry="5.2" fill="#102124" stroke="#9FE5CA" stroke-width="2"/>'],
      ["member", "丸の例　構成員", circle(5.5, "#B3DCE3")],
    ],
    relations: [
      ["ownership", "実線の例　構成員が会社の「株式・持分を持つ」", lineSample("#A6DDCF", 1.65, companyArrow, {arrowColor: "#accfc1"})],
      ["procedure", "太い実線の例　分配前から交付後へ「交付後の同じ人」", lineSample("#E9BF81", 2.6, companyArrow, {arrowColor: "#accfc1"})],
      ["reference", "破線の例　事例の債権者Cが全体図の「債権者に当たる」", lineSample("#A9A5C3", 1.65, companyArrow, {dash: "5 4", arrowColor: "#accfc1"})],
    ],
  },
};

function renderSamples(samples: Samples, key: keyof Legend) {
  if (key !== "points" && key !== "relations") return "";
  return '<ul class="atlas-legend-samples" role="list">'
    + samples[key].map(([id, caption, artwork]) =>
      `<li data-legend-sample="${id}"><svg aria-hidden="true" viewBox="0 0 56 24" width="56" height="24" style="background:${samples.background}">${artwork}</svg><span>${escapeHtml(caption)}</span></li>`
    ).join("")
    + "</ul>"
    + (key === "relations" ? '<p class="atlas-legend-line-note">線が交差するだけでは接続を表さない。両端の点を確かめる。</p>' : "");
}

function replaceOnce(html: string, old: string, value: string) {
  if (html.split(old).length !== 2) throw new Error("Reader presentation anchor changed: " + old.slice(0, 100));
  return html.replace(old, () => value);
}
const button = '<button id="atlas-common-legend" type="button" aria-haspopup="dialog">凡例</button>';
const style = `<style>
#atlas-common-legend,#atlas-common-legend-dialog button{box-sizing:border-box;min-height:36px;padding:.35rem .7rem;border:1px solid #91a8bb;border-radius:5px;background:#203348;color:#f2f6fa;font:600 13px/1.4 system-ui,sans-serif;white-space:nowrap;cursor:pointer}
#atlas-common-legend:focus-visible,#atlas-common-legend-dialog :is(button,a):focus-visible{outline:2px solid #6ac9ff;outline-offset:2px}
#atlas-common-legend-dialog:not([open]){display:none!important}
#atlas-common-legend-dialog{position:fixed;inset:0;margin:auto;padding:0;box-sizing:border-box;width:min(42rem,calc(100% - 1.25rem));max-width:none;max-height:88vh;max-height:88dvh;overflow:auto;border:1px solid #91a8bb;border-radius:.65rem;background:#142331;color:#edf3f8;font:15px/1.65 system-ui,sans-serif}
#atlas-common-legend-dialog::backdrop{background:rgba(0,0,0,.55)}
#atlas-common-legend-dialog .atlas-legend-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;position:sticky;top:0;padding:.7rem 1rem;background:#142331;border-bottom:1px solid #60778b;z-index:1}
#atlas-common-legend-dialog h2{font:700 18px/1.4 system-ui,sans-serif;margin:0}
#atlas-common-legend-dialog h3{font:700 14px/1.4 system-ui,sans-serif;color:#b5d9f5;margin:0 0 .2rem}
#atlas-common-legend-dialog .atlas-legend-section{padding:.65rem 1rem;border-bottom:1px solid #384b5c}
#atlas-common-legend-dialog p{font:inherit;margin:0;overflow-wrap:anywhere}
#atlas-common-legend-dialog .atlas-legend-samples{list-style:none;padding:0;margin:.45rem 0 0;display:grid;gap:.3rem}
#atlas-common-legend-dialog .atlas-legend-samples li{display:flex;align-items:center;gap:.55rem;min-width:0;overflow-wrap:anywhere}
#atlas-common-legend-dialog .atlas-legend-samples svg{flex:none;display:block;border:1px solid #60778b;border-radius:4px;box-sizing:content-box}
#atlas-common-legend-dialog .atlas-legend-line-note{margin-top:.45rem}
#atlas-common-legend-dialog .atlas-legend-footer{padding:.75rem 1rem;display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
#atlas-common-legend-dialog a{color:#b5d9f5;text-decoration:underline}
@media(max-width:730px){#controls:has(#atlas-common-legend){flex-wrap:wrap}#controls:has(#atlas-common-legend) select{min-width:0}}
</style>`;
const script = `<script>
(()=>{const b=document.getElementById("atlas-common-legend"),d=document.getElementById("atlas-common-legend-dialog"),c=document.getElementById("atlas-common-legend-close");if(!b||!d||!c)return;
b.addEventListener("click",()=>{if(!d.open){d.returnValue="";d.showModal();d.scrollTop=0;c.focus();}});
c.addEventListener("click",()=>d.close());
// Parent resume restores focus to its saved reading position after this close.
d.addEventListener("close",()=>{if(d.returnValue!=="reading-state-restore"&&!document.getElementById("dialog")?.open)b.focus({preventScroll:true});});
const detail=document.getElementById("atlas-common-legend-detail");if(detail)detail.addEventListener("click",()=>{d.close();document.getElementById("legend")?.click();});
})();
</script>`;
// Exact anchors make a changed upstream HTML fail the build rather than silently
// losing the control. Saved readers can point their source link to the live work.
export function withReaderLegend(html: string, id: string, options: { workUrl?: string } = {}) {
  const l = legends[id];
  const marks = samples[id];
  if (!l || !marks) throw new Error("Unknown hosted atlas: " + id);
  if (id === "26111901") {
    html = replaceOnce(html, '<button id="home" type="button">初期表示に戻す</button>', '<button id="home" type="button">初期表示に戻す</button>' + button);
  } else if (id === "26112101") {
    html = replaceOnce(html, '<h1>化学工学アトラス</h1></div></header>', '<h1>化学工学アトラス</h1></div>' + button + '</header>');
  } else if (id === "26112201") {
    html = replaceOnce(html, '<a id="export-model" href="/_data/library/26112201/model.3dss.json" download="26112201.3dss.json">3DSS JSONを保存</a>',
      '<a id="export-model" href="/library/26112201/#work-model-original">3DSS原本と利用条件</a>');
    html = replaceOnce(html, '17学問群の地図で、こうした受け渡しをたどります。</p></div></header>', '17学問群の地図で、こうした受け渡しをたどります。</p></div>' + button + '</header>');
  } else if (id === "26120301") {
    html = replaceOnce(html, '<button id="legend">凡例・操作</button>', button + '<button id="legend" hidden style="display:none" tabindex="-1">詳細凡例</button>');
    html = replaceOnce(html, '<summary>検証用の順路</summary>', '<summary>場面から読む</summary>');
  } else if (id === "26120302") {
    html = replaceOnce(html, '<span id="version"></span></header>', '<span id="version"></span>' + button + '</header>');
    html = replaceOnce(html, '>中間評価</a></nav>', '>制作・検証記録</a></nav>');
    html = replaceOnce(html, '<summary>中間レビューと次の工程　1.38.0</summary>', '<summary>制作・検証記録　1.38.0</summary>');
  }
  const detailButton = id === "26120301" ? '<button type="button" id="atlas-common-legend-detail">詳細凡例</button>' : "";
  const panel = '<dialog id="atlas-common-legend-dialog" aria-labelledby="atlas-common-legend-title"><div class="atlas-legend-head"><h2 id="atlas-common-legend-title">凡例</h2><button id="atlas-common-legend-close" type="button">閉じる</button></div>'
    + fields.map(([key, title]) => '<section class="atlas-legend-section"><h3>' + title + '</h3><p>' + escapeHtml(l[key]) + '</p>' + renderSamples(marks, key) + '</section>').join("")
    + '<div class="atlas-legend-footer">' + detailButton + '<a href="' + escapeHtml((options.workUrl ?? '/library/' + id + '/') + '#work-notes') + '" target="_blank" rel="noopener">作品の解説・出典（別タブ）</a></div></dialog>';
  const end = html.lastIndexOf("</body>") >= 0 ? html.lastIndexOf("</body>") : html.lastIndexOf("</html>");
  if (end < 0) throw new Error("Hosted reader has no document end");
  return html.slice(0, end) + style + panel + script + html.slice(end);
}

