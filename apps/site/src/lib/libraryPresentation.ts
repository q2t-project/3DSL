// Editorial entry points and preview ranges; model titles and summaries remain
// in document_meta. A frame is selected explicitly when the work's guide
// identifies a different overview from the default opening frame.
export const entryQuestions: Record<string, string> = {
  "26010501": "3DSLでは何を図として表せるか",
  "26012301": "三つの座標軸は構造をどう表すか",
  "26111901": "観察した結果と介入の効果はどう違うか",
  "26112101": "蒸留と吸収にはどんな共通点があるか",
  "26112201": "物理学と工学は互いに何を渡しているか",
  "26120301": "測定した間隔と感じた長さはどう違うか",
  "26120302": "会社が変わると、誰に請求できるか",
};
export const subjectEntries = [
  { id: "26111901", name: "因果" },
  { id: "26112101", name: "化学工学" },
  { id: "26112201", name: "学問体系" },
  { id: "26120301", name: "時間" },
  { id: "26120302", name: "会社法" },
];
export const previewFrames: Record<string, number> = {
  // content.md documents frame 135 as the overview of the 17 groups.
  "26112201": 135,
};
export function workCategory(id: string) {
  return ["26010501", "26012301"].includes(id) ? "理念・構想" : "主題";
}
export function previewCaption(id: string) {
  if (id === "26112201") return "17学問群の全景（表示135）の概観";
  if (id === "26120302") return "会社法の全景の紹介画像";
  return "初期表示の概観";
}
