# Modeler 実装状況レポート（Spec/Manifest 差分 + From-now プラン）

## 2027-01-01　表示規範1.13.0 標準Viewer・Modeler適用候補

標準経路の描画層に共通の表示専用群レイヤーを追加する。明示された直接所属の同色矩形面が角点一つで接合し、共通軸の隣接辺が反対向きの場合だけ、第三面の代表接合三角形Aを生成する。親子の閉包から接合を推論しない。同一面ペアの接合は一枚にまとめ、同じ領域の別色接合は同時描画を避ける。群名は既存代表点（未指定時は実構成員）近傍に世界座標固定し、面色が一意でない場合の群名は中立色とする。点群から外接面を生成しない。補助レイヤーはUUID選択・保存・カメラの境界計算から分離する。

短線の矢頭は端点・向き・形状の比率を保持して長さに応じ縮小する。Modelerの選択は意味色の置換から表示専用の印と背景減衰へ変更し、Viewerも選択による線本体の色変更を避ける。実体のGLB配置・姿勢・尺度、既存の演出・世界軸・IDによる選択・群の開閉・編集・保存・Dirty・Undo/Redo・Pick責務は継承する。任意の文字のみ表示、追加演出、独立指矩の新しい機能は今回追加しない。規範と接合の根拠は[公開表示規範](/docs/library/html-presentation-standard/)および[制作ガイド](/docs/usage/author-3dss/)を参照する。

検査は `group-presentation.mjs` と `group-presentation-browser.mjs`（標準両アプリ・1280/390 CSS px・実WebGL・視点と原図の保持）、既存の群編集・文字姿勢・GLB・保存回帰を用いる。実機と人による読図確認は自動回帰とは別。PRでの受入までを対象とし、既存作品の一括改訂・固定旧版・本番反映は対象外。

## G2 標準公開経路

`/app/viewer/` は既存の群対応 Reader を使用し、`/app/modeler/` は同じ再構築系Modelerを標準とする。旧 `/modeler_app/index.html` は固定旧形式の比較用。任意の検証済み群は構成・外部接続という限定された問いについて原記録付きで折り畳める。承認済みの意味・数量要約がある場合だけその要約を表示し、無い場合には推論しない。新規3DSS図は現行v2.1.0、作品一式の固定意味契約0.1は別形式として保持（群の全体述語を暗黙に変換しない）。群の構成・代表・入れ子に加え、関係線の実端点と群全体への述語を根拠付きで編集する。点・面・対応するXY補助板を世界座標で移動できる。HUD等、同じ世界座標移動を証明できない形状は停止する。既存の保存・履歴と参照検査を利用する。

## 3DSS v2.1.0  群

単体図の群作成・所属変更・代表指定・入れ子・解除・移動の試算を既存の文書更新・履歴に結合。旧固定版は保持し、群追加時のみ明示的に移行できる。述語と比較根拠を持つ群の所属範囲を変える編集は停止する。固定意味契約0.1への新形式の暗黙変換は行わない。

## 2026-11-21　3DSS v2.0.0

両Modelerの形式判定に `document_meta.schema_uri` を使う。作品自身の改訂番号 `document_meta.version` は独立したSemVer。再構築版は面の選択・位置の編集と、図から面内の取付位置を指定する端点参照を扱う。面への参照は面のUUIDと正規化したUVを保存し、面の移動後に再計算する。

再構築版は横組み・縦組みを図内の文字面に固定する。局所座標、量、条件比較、凡例をファイルから保持し、保存時に適用範囲の参照を確認する。形や関係を作るときの規範は[制作ガイド](/docs/usage/author-3dss/)に記載した。配布資産の進捗は[移行記録](/docs/ops/3dss_v2_migration/)を参照。

## 2026-11-17: GLB部品の表示

従来版と再構築版のModelerが `point.appearance.marker.gltf` を読み、点の位置にGLBを表示する。Viewerと同じyaw/pitch/roll（ラジアン）で向き・拡縮・オフセットを適用する。向きは固定。GLB内部メッシュの選択は元の点UUIDへ戻し、移動・表示切替も点に追従する。primitiveがnoneの場合だけ基礎球を隠す。

モデル再読込み・Undo/Redo等によるsetDocument後は古い非同期読み込みを捨てる。読込み済み部品と、後から到着した破棄済み結果の形状・マテリアル・テクスチャを解放する。GLBの失敗はModeler全体を止めず、再構築版は描画診断にも記録する。保存・Dirty・Undo/Redoの責務は変えない。

`node apps/modeler/ssot/scripts/check-gltf-markers.mjs` で両配布元の向き・拡縮・移動・UUID・切替競合・資源解放・読込み失敗を検査する。7点の実GLBと、両Coreのimport→JSON保存でも内容保持を検査済み。`check:modeler:ssot`、`check:reconstruction-preview`、Astro単体ビルドは通過。全体のnpm buildは既存のcontent-readability検査がChromiumのsocket権限制限で止まるため未完了。クラウドブラウザーも確認ファイル接続を拒否したため、画面上の最終受入は残る。


## 2026-11-09　保存の取消・権限拒否・再試行

再構築版と従来版で、書込み後は選択したファイルを読み返し、バイト数と本文を照合する。読み返す権限を失った場合は再書込みを止める。実際に0バイトだった場合だけ文字列で一度再試行する。取消はダウンロードを開始しない。保存先を検証できなかった場合は別のコピーをダウンロードし、現在の作品、未保存の編集、従来の保存先を保持する。

従来版のファイル入力をModelerのルート内に戻し、ダウンロードした作品を「開く」から再読込できるようにした。線の端点が再読込みで空になる原因だった破壊的なスキーマ検査を外し、再構築版と同じ規則で既知の参照・座標を保持する。厳密検証の準備状態をUIへ渡し、通常の保存も検証済みの内容だけを保存済みにする。別のファイルを開くと以前の上書き先を解除する。保存の途中に編集や作品切替があった場合は、新しい内容を保存済みにしない。

`apps/site` でビルド後に `node scripts/check/save-recovery.mjs` を実行すると、両Modelerの保存ボタン、取り消した画面離脱、代替ダウンロードの再Open、上書き再試行をChromiumで検査できる。保存先はブラウザ専用の一時領域を使い、権限拒否や内容不一致をテスト時に注入する。

## 2026-11-08: 比較画面のメッセージ受付

従来Modelerと再構築版の `debugPose=1` の診断返信は、同一オリジンの親フレームからの要求だけを受け付ける。
比較画面も要求先フレームと送信元・オリジンが一致した返信だけを採用し、送信先を固定する。
本番で残った旧起動モジュールのキャッシュを避けるため、生成HTMLは内容のSHA-256を含む起動URLを使い、HTML入口にno-storeを付ける。
編集・保存・Undo/Redoの責務は変更しない。実際のリスナーを動かす回帰検査は
`apps/site/scripts/check/public-input.mjs`。入力全体の検査範囲と残件は
[公開入力の点検](/docs/ops/public-input) に記録する。

## 2026-10-11: 再構築版のローカルファイル容量ガード

再構築版ModelerとViewerで、32 MiBを超えるファイルを本文読込み前に拒否する。
Modelerはファイル選択後、容量を確認してから既存の未適用編集・破棄確認へ進む。
容量超過と選択取消では、現在の作品・未適用編集・Undo/Redo・保存先を保持する。
容量内の既存確認、スキーマ、保存責任、編集セマンティクスは維持する。
実エントリーの検査は `apps/site/scripts/check/local-file-size.mjs`、
対象・制限と公開時の記録方法は `packages/docs/repo/site-use-w5.md` を参照。

## 2026-10-10: 再構築 r0.5 の独立 Preview

本人受入済みの通常制作・閲覧を継承し、`apps/reconstruction/ssot` を
`/preview-reconstruction/` に配信する。本番既定経路への置換は未実施。
2026-10-10、公開Previewでの描画・Viewer新タブ受渡し・別名保存後の開き直しを本人がすべて問題なしと確認。
この配布内容を維持し、サイトのトップ・共通メニュー・フッターに「作品を開く」を追加する公開候補を準備した。
Git 除外設定で配布から漏れていたブラウザ AJV を収録し、CSS の参照先を隔離領域内へ修正。
Modeler のローカル専用自動検査は、静的配信では理由と実行場所の案内を表示する。
保存・Undo・Pick 等の編集セマンティクスは今回変更していない。
検証範囲・残件・戻し先は [Preview 公開準備](/docs/ops/reconstruction_preview_release) を参照。

以下は既存本番 Modeler の履歴。

- Last updated: 2026-01-29
- Repo snapshot: `3DSL_repo_20260129_075158.zip`
- 対象 SSOT
  - 実装: `apps/modeler/ssot/**`
  - 仕様書（human spec）: `apps/modeler/ssot/3DSD-modeler.md`
  - 境界/依存ルール（manifest）: `apps/modeler/ssot/manifest.yaml`

---

## 0. 結論（要点）

- **境界/ports 準拠**：manifest の依存方向と ports はチェック済みで OK。
  - `node apps/modeler/ssot/scripts/check-forbidden-imports.mjs` → OK
  - `node apps/modeler/ssot/scripts/check-ports-conformance.mjs` → OK
  - `node apps/modeler/ssot/scripts/check-single-writer.mjs` → OK
  - `node apps/modeler/ssot/scripts/check-generated-clean.mjs` → OK

- **仕様との差分**：実装が先行している主要点は次。
  - Preview Out（二面表示/外部表示）まわり（独立ビュー、フォーカスモード、外部ウィンドウからの Pick 等）
  - Dirty state と Save/SaveAs/Export の扱い（Export 成功で clean、未適用編集＝別 dirty など）

- **今回の方針**：実装先行分は spec に取り込み（この snapshot では spec を改訂）、以後このレポートを更新し続ける。

---

## 1. 現状実装の構成（SSOT 実体）

### 1.1 レイヤー配置（manifest に対応）

- host: `apps/modeler/ssot/index.html`, `modelerHost*.js`, `modeler.css`
- entry: `apps/modeler/ssot/runtime/bootstrapModeler.js`
- hub: `apps/modeler/ssot/runtime/modelerHub.js`
- core: `apps/modeler/ssot/runtime/core/coreControllers.js`（`coreFacade.js` は互換 alias）
- renderer: `apps/modeler/ssot/runtime/renderer/modelerRenderer.js`
- ui: `apps/modeler/ssot/ui/**`（shell + controllers）

Ports は `apps/modeler/ssot/_generated/PORTS.md` が SSOT（manifest から生成）。

### 1.2 Preview Out（二面表示）

- 外部ウィンドウ: `apps/modeler/ssot/preview_out.html` + `previewOutBoot.js`
- メイン側の制御: `apps/modeler/ssot/ui/controllers/uiToolbarController.js`
- メイン canvas の外部表示サイズ追従: `apps/modeler/ssot/ui/controllers/uiCanvasController.js`

---

## 2. Spec / Manifest 差分（実装先行 → spec 追従が必要）

> ここは「仕様が遅れている」項目。差分が見えるように、実装根拠（ファイル）と spec 反映先を併記。

### 2.1 Preview Out（二面表示/外部表示）

**実装で入っていること（根拠）**
- 既定は **Independent view**（外部ウィンドウ独立カメラ + fallback renderer）
  - `previewOutBoot.js` が常に fallback renderer を起動し、外部ウィンドウが真っ黒にならないようにしている
- 外部ウィンドウには overlay（タイトル/選択ラベル）と操作（Follow / Frame / Pick）がある
- 外部ウィンドウからの Pick は、Pick を ON にした場合のみ main window に selection を返す
- （実装は存在）mirror モード: `preview_out.html?mirror=1` で captureStream によるミラーを試みる
  - autoplay ブロック時は fallback のまま運用し、ユーザー操作で retry する
- 追加の UI：focus-mode（preview out 有効時に、メイン内の preview pane を折りたたむ）
  - `uiToolbarController.js`（localStorage `modeler.previewOut.focusMode`）
- 追加のレンダリング：preview out 側のウィンドウサイズ要求をメイン側へ伝播し、
  メイン側は「埋め込み preview が小さくても、外部表示をシャープに保つ」ため **大きい方**に合わせて描画サイズを確保する
  - `uiCanvasController.js`（`__modelerPreviewOutWantedSize`）

**spec 反映先（今回反映）**
- `3DSD-modeler.md` に Preview Out セクションを追加
- Preview Out を前提にした resize（外部サイズ要求をメインレンダラに反映）を仕様化

### 2.2 Dirty state（core dirty / 未適用 dirty）と Save/Export ポリシー

**実装で入っていること（根拠）**
- core の “適用済み変更” と、property panel の “未適用編集（unapplied）” を分離している
  - toolbar は `propDirty` がある間は Save/Export を無効化（誤保存防止）
- `beforeunload` は「core dirty + 未適用 dirty」をまとめてガードする（破棄防止）
- Save/SaveAs/Export は **strict validate 成功が必須**。失敗時は QuickCheck に schema エラーを出してブロックする
- Export 成功は **clean に戻す**（policy）
  - ※ただし Save の保存先（handle/label）とは独立で、Export は save destination を更新しない

**spec 反映先（今回反映）**
- `3DSD-modeler.md` に Dirty state ポリシーを追加
- Save/SaveAs/Export の clean ルール（Export も clean）を明記


### 2.3 Import 寛容化（raw → strictDoc + extras）

**実装で入っていること（根拠）**
- Open 時に `core.import.normalize(raw)`（`importNormalize`）を通し、schema が拒否する additional fields を **strictDoc から除去**して extras に退避する
  - `runtime/core/coreControllers.js`（Ajv `removeAdditional:"all"` で prune）
- extras は **QuickCheck に info として表示**する（出力 JSON には混ぜない）
  - `runtime/core/coreControllers.js`（QuickCheck に `/__import_extras` を追加）

**spec / manifest 反映先（今回反映）**
- `3DSD-modeler.md` の起動フロー / I/O を `importNormalize` 前提に更新
- `manifest.yaml` の hub.core.controllers surface に `import` を追加

**extras の扱い（運用ポリシー：固定）**

- Open 時点で発生した `extras` は **「警告/可視化のためだけに保持」**する。
- Save/SaveAs/Export の出力は **strictDoc のみ**（extras は出力に混ぜない）。
- 現時点では **extras を別ファイル（sidecar）として永続化しない**。
  - 理由：仕様が固まる前に保存形式を増やすと、I/O と UX の手戻りが大きい。
  - 代替：ユーザーが必要なら、QuickCheck の `/__import_extras` 表示から手で確認して修正する。
- 将来案（未決）：
  - A) `.extras.json` として保存
  - B) sidecar に統合（document本体には混ぜない）
  - C) 現状維持（警告のみ）

---

### 2.4 Transform（Move：planeZ 固定ドラッグ）

**実装で入っていること（根拠）**
- Move ツール（M キー/ボタン）で、単一選択の point/aux をドラッグ移動できる
  - `ui/controllers/uiTransformController.js`（gesture: begin/end group, lock/selection guard）
  - `ui/controllers/uiShortcutController.js`（M トグル）
  - `ui/controllers/uiToolbarController.js`（tool state）
- 変換の基準は「3DSS Z 固定平面（planeZ）」で、NDC→Ray→Plane 交点を world point として扱う
  - `runtime/renderer/modelerRenderer.js`（`worldPointOnPlaneZ`）
- ドラッグ中は preview 更新、pointerup で core document を更新し、Undo/Redo は 1 ステップにまとめる
  - `runtime/renderer/modelerRenderer.js`（`previewSetPosition` + line endpoint 追従）
  - `runtime/core/*`（command/history 経由）

**spec 反映方針**
- まずは Move（Translate）のみを “編集体験の芯” として先行し、Rotate/Scale は後段（Phase2→Phase3）で追加する。

## 3. Spec 先行（未実装/部分実装 → タスク化が必要）

> ここは「仕様はあるが実装が追いついていない」項目。今回の spec 改訂対象ではない（実装側を進める）。

- sidecar の永続化（UI 状態/lock 等の保存と復元）
- issue からの “focusByIssue” の UI ジャンプを、要素/パス単位で安定化（現状は基盤あり）
- frames（表示フィルタ）/animation の網羅（framesの最小表示は実装済み。アニメ/再生UIは未）
- outliner / property / preview の完全同期（Phase2 の残タスク）

---

## 4. From-now アクションプラン（優先度つき）

> 注意（次セッション開始時に必ず見るべき1行）
>
> pose ガードは現状「UI Apply 時のみ」。外部/既存 doc 由来の不正 pose を Open 時に正規化/警告するかは **将来の検討項目（範囲外）**。

### 4.1 直近（P0〜P1：破綻防止 + 仕様追従）

- [x] **spec を実装へ追従**（Preview Out / Dirty state / Export clean）  
      → 本 snapshot で反映済み
- [x] **Import 寛容化（raw → strictDoc + extras）**（Open は strictDoc だけ編集対象にする）
      - unknown fields は extras に退避し、QuickCheck に info を出す
- [ ] Preview Out の “mirror=1” を UI から有効化するかを決める  
      - A: UI で Mirror toggle（URL パラメータ付与）  
      - B: mirror はデバッグ専用（ドキュメントだけ残す）
- [ ] focus-mode（メイン preview 折りたたみ）の UX を固める  
      - 2面同時が既定で、focus-mode は任意（現状の実装を踏襲）  
      - “preview out が開いてる時だけ折りたたみ” の扱いを確定

### 4.2 近い（Phase2：編集体験の一貫性）

- [x] Transform: Move（planeZ 固定ドラッグ）を最小実装
- [x] Text: ラベル表示（point/line/aux）を最小実装（“見える化”のみ。編集UIは後段）
- [x] Frames: frameIndex（入力）+ appearance.frames による表示フィルタを最小実装
- [ ] Pick → selection → outliner → property の同期を “常時” にする（抜けを潰す）
- [ ] property “未適用編集” の挙動を統一（apply/discard/close の一貫性）
- [ ] QuickCheck issue からのフォーカス遷移（uuid/path）を確実にする

P1（入力体験・下支え）

- [x] point/aux position：Draft 入力中は `hub.previewSetPosition` でプレビューへ即時反映（Apply のみが commit）
- [x] position ステップ操作：Shift=10倍、Alt/Ctrl=0.1倍（Windows の Alt 衝突を回避するため Ctrl も許容）
- [x] position step UI：step（0.01/0.1/1/10）を UI で切替でき、wheel/arrow の基準値に反映
- [x] line endpoints：Draft 中に end_a/end_b 変更をプレビューへ即時反映（Apply のみが commit）
- [x] line caption_text：Draft 中に content/size/pose/align をプレビューへ即時反映（pose(front/up) がある場合は plane ラベルへ切替して pose/align を反映。pose 無しでも align は sprite.center に反映）
- [x] Outliner：tabs/actions を固定し、スクロールは table 領域のみ（ヘッダが消えない）
- [x] Property：pose(front/up) 入力欄を折りたたみ（details）にしてノイズを低減
- [x] Property：row を縦積み（ラベル→入力）に統一し、狭い幅でも隠れにくいレイアウトへ
- [x] Property：pose の有無で (sprite)/(plane) を薄く表示（pose=plane label に切替の説明）

#### P1 QuickCheck（Draft preview を含む）

- position: 入力中（Apply 前）にプレビューが追従する → Discard で戻る → Apply で確定 → Undo/Redo で崩れない
- line endpoints: Pick/入力で Apply 前に線が追従する → Discard で戻る → Apply で確定 → Undo/Redo
- caption_text: content/size/pose/align が Apply 前に反映される → Discard/Apply/Undo/Redo

### 2.5 Text（ラベル表示：見える化だけ先）

目的：編集対象がキャンバス上で識別できる状態にする（編集UIは後回し）。

現状（実装済み）：

- point: `appearance.marker.text.content` を優先し、無ければ `signification.name` を表示
- line: `signification.caption` を表示（`appearance.caption_text` のスタイル反映は未実装）
- aux: `signification.name` を表示（将来は `aux.module.extension` を考慮）

実装：

- renderer: `apps/modeler/ssot/runtime/renderer/modelerRenderer.js`
  - `makeTextSprite`（CanvasTexture のSprite、簡易背景/アウトライン付き）
  - `labelsGroup` を追加（pick対象外にするため modelGroup から分離）
  - line は midpoint、point/aux は位置＋Z方向オフセット
  - Transform（previewSetPosition / updateLineGeometry）でラベル位置も追従

追記（編集UI）：

- Property（point）で `appearance.marker.text` を編集可能
  - `content` / `size` / `align`
  - `content` を空にすると `marker.text` を削除し、表示は name にフォールバック

**pose(front/up) 入力ガード（UI側：固定）**

- `pose.front` / `pose.up` は、UI側で以下を保証してから Apply する。
  - ゼロベクトルは禁止（Apply をブロック）
  - `up` は `front` に直交化して正規化（Gram-Schmidt）
  - ほぼ平行（直交化後にゼロに近い）の場合は禁止（Apply をブロック）
- 成功時は **正規化済み（unit）かつ直交化済み**の値を doc に書き込む。

※注意（範囲外 / 将来検討）：この pose ガードは **UI Apply 時のみ**。Open 等で外部から入ってきた不正 pose をどう扱うか（import normalize 時に正規化/警告するか）は、将来の検討項目として残す。

### 2.6 Frames（表示フレーム：最小）

目的：`appearance.frames` に従って、現在frameでの可視/不可視を確認できる状態にする（アニメ再生UIは後段）。

現状（最小実装済み）：

- toolbar 右上に `frame` 入力（整数）を追加し、`uiState.frameIndex` として保持
- renderer 側で `appearance.visible` と `appearance.frames` を評価して可視を切り替え
  - `frames` 未指定: 常に表示
  - `frames` が整数: その frame のみ表示
  - `frames` が整数配列: 含まれる frame で表示
- UI-only visibility（hidden/solo）と frames 判定は AND で合成

実装：

- UI: `apps/modeler/ssot/index.html`（`data-role="frame-index"`）
- toolbar controller: `apps/modeler/ssot/ui/controllers/uiToolbarController.js`（frame入力 → `core.setUiState({frameIndex})`）
- hub: `apps/modeler/ssot/runtime/modelerHub.js`（`uistate` を renderer に伝搬）
- renderer: `apps/modeler/ssot/runtime/renderer/modelerRenderer.js`（`setFrameIndex` + フィルタ）



A. Libraryカード（レイアウト・情報）

 カード1枚の情報順序が固定（ブレない）

 タイトル（最優先）

 要約（小さめ、2〜3行で切る）

 タグ（最大8、超えたら +N）

 日付（published優先、無ければ created 代用だと分かる表記）

 操作（Viewer / Details）

 hover演出は最小（影/枠がうっすら変わる程度、色点滅とか禁止）

 スマホでカードが押しやすい（タップ領域・余白）

B. クリック導線（最重要）

 カード全面クリック = Viewer（ただし Details 部だけ除外）

 Details はカード内の独立リンク（Viewer遷移を阻害しない）

 Viewer unavailable のカードは：

 カード全面クリック無効（or Details のみ）

 見た目で無効が分かる（opacity落とす + “Viewer unavailable” 表示）

C. キーボード/ARIA（Viewer unavailable含む）

 フォーカス順が自然

 検索 → ソート → カード群（左上→右下）→ ページャ

 カードがリンクなら：

 a でフォーカス可能

 aria-label に「タイトル + 動作（Viewerへ）」が入ってる

 Viewer unavailable は：

 フォーカス可能にするなら aria-disabled="true" + クリック無効

 フォーカス不可にするなら、代わりに Details はフォーカス可能

 ページャ：

 Prev/Next は状態に応じて aria-disabled

 disabled時は tab で飛ばす or 押しても何も起きない（どっちかに統一）

D. 例外時（壊れたJSON / 欠損）

 index読めない時でもページは表示される（空状態UI）

 バナーで「読み込み失敗」を出す（短文）

 dev console には詳細（stack）出してOK

E. 目視スモーク（最短）

 npm --prefix apps/site run dev → /library で落ちない

 検索文字入力で表示が変わる

 ソート変更で並びが変わる

 Viewer遷移が正しい（カード全面 / Details除外）
 

### 4.3 中期（Phase3：I/O と永続化）

- [ ] sidecar を保存・復元（lock / UI 状態 / カメラ等）
- [ ] Save/SaveAs の保存先 SSOT を整理（FSA handle の取り扱い、ラベル、復旧）
- [ ] Export の出力命名規則を固定（`.export.json` 等）

### 4.4 継続運用（毎回）

- [ ] 変更を入れたら、最低限これを CI 前に通す  
  - `node apps/modeler/ssot/scripts/check-forbidden-imports.mjs`  
  - `node apps/modeler/ssot/scripts/check-ports-conformance.mjs`  
  - `node apps/modeler/ssot/scripts/check-single-writer.mjs`  
  - `node apps/modeler/ssot/scripts/check-generated-clean.mjs`

---

## 5. 更新履歴

- 2026-01-26: 初版（repo snapshot: `3DSL_repo_20260126_221729.zip`）
- 2026-01-26: Import 寛容化（importNormalize + extras/QuickCheck）を追加
- 2026-01-27: Transform（Move：planeZ 固定ドラッグ）を最小実装（renderer: worldPointOnPlaneZ / previewSetPosition）
- 2026-01-27: Preview の既定カメラを viewer の iso-ne に合わせて修正（chirality 整合）＋ Space で再生/停止（toolbar play）
- 2026-01-27: Text（ラベル表示：point/line/aux）を最小実装（renderer: labelsGroup + makeTextSprite）
- 2026-01-27: Text（編集UI：marker.text / caption_text の編集拡張 + pose(front/up) 入力ガード）を追加
- 2026-01-27: Frames（frameIndex入力 + appearance.frames による可視フィルタ）を最小実装
- 2026-01-27: Line endpoints UI 修正（end_a/end_b が caption_text セクションに飲み込まれる DOM 崩れを修正）
- 2026-01-27: Line endpoints 設定支援（Property: end_a/end_b に Pick/Clear を追加、Preview pick を endpoint pick モードで横取り）

- 2026-01-27: Line endpoints 表示改善（end_a/end_b の uuid に対して point名 + short uuid を補助表示、datalist の候補ラベルも同形式）
- 2026-01-27: Position 入力の効率化（x/y/z: Enter=Applyして次フィールドへ進む, Shift+Enter=Apply&同フィールドに留まる, ↑↓/wheel=step, Shift/Altで粒度変更）
- 2026-01-27: Draft Preview（Apply 前プレビュー）を position / line endpoints / caption_text(content/size/pose/align) に拡張（pose(front/up)がある場合は sprite ではなく plane ラベルに切替えて pose/align を反映）
- 2026-01-27: Position step UI（見える化）：Property に step セレクタ（0.01/0.1/1/10）を追加し、↑↓/wheel の base step に適用（localStorageで保持）
- 2026-01-27: caption_text align を sprite.center にも反映（pose(front/up)が無い場合も align が効く）。Draft Preview のAPIを薄く一般化（renderer/hub に previewSetOverride(kind, uuid, payload) を追加）

## Recent changes
- P1: Draft override lifecycle centralized in uiPropertyController (capture base on open; revert on hide/selection change/discard/apply) to avoid preview state leaks.
- P1: Property layout finalized toward vertical stacking: prop rows now stack label->control (no horizontal squeeze); endpoints/caption_text/position become stable even on narrow property pane.


## 2026-01-27 (patch)
- [x] Outliner DOM row order cached and wired into selection controller for SHIFT range selection.
- [x] QuickCheck issue selection supports path-based uuid resolution when uuid is absent.
- [x] Renderer: add Z-up regression guard (console error once if camera.up deviates from (0,0,1)).
- [x] UI: document-update selection pruning discards unapplied edits if the active item was removed (prevents stale UUID/UI mismatch).
- [x] Selection guard unification: property selection revert + shortcut delete + document-prune route through uiSelectionController.setSelectionUuids (no core.setSelection bypass).

---

## UI最終DoD（合否）

|項目|合否|メモ|
|---|---|---|
|A. Libraryカード（レイアウト・情報）|[ ] OK / [ ] NG| |
|B. クリック導線（最重要）|[ ] OK / [ ] NG| |
|C. キーボード/ARIA（Viewer unavailable含む）|[ ] OK / [ ] NG| |
|D. 例外時（壊れたJSON / 欠損）|[ ] OK / [ ] NG| |
|E. 目視スモーク（最短）|[ ] OK / [ ] NG| |

