# Library 個別ページ方針

## 関連SSOT

- 登録手順（SSOT）: `packages/docs/docs/library/workflow.md`
- `_meta.json` フィールド辞書（SSOT）: `packages/docs/docs/library/meta-fields.md`
- 改訂・履歴・訂正の運用（SSOT）: [作品の改訂・訂正の運用](/docs/library/revision-policy/)
- HTMLの共通操作・凡例・代表画像・説明: [HTML表示規範](/docs/library/html-presentation-standard/)
- サイト・ライブラリ・アトラス・構造図の命名: [HTML表示規範 第8.11節](/docs/library/html-presentation-standard/)
- 規範と実装の対応・移行状況: [作品間の表示整合性](/docs/library/presentation-consistency/)

このページは **Library 詳細ページの表示方針**（SEO/UX/ページ構造）を固定する。
データ定義や運用手順のSSOTは上のドキュメントに集約する。


## サイトで最初に体験するもの

3DSLの作品を主な入口にする。トップを開いた人はその場でひとつのモデルを回し、興味を持った部分に近づける。一覧から各作品へ進むと、何と何がどう結ばれるかを確かめ、図を操作できる。設例から始まる読解ガイドは内容を表示した上で読者が開く。例を直接指定した入口や保存状態は保つ。3DSLの思想と記法、制作手順は、知りたくなった時点で開けるようにする。

## URL とデータ配置

* 一覧: `/library/`
* 個別ページ: `/library/<id>/`（`<id>` は `packages/3dss-content/library/<id>` のフォルダ名）
* 個別データ: `/_data/library/<id>/...`

個別ページは **HTML（Astro）**で構成し、モデル本体・テキスト・画像等は `/_data/library/<id>/` から参照する。


### 表示メタのSSOT（重要）

- **表示に使うタイトル/要約/タグ/version/created/revised は `model.3dss.json` の `document_meta` がSSOT**。
- `_meta.json` は「公開台帳（published/published_at/republished_at）」と「出典/権利/制作情報/添付等」を扱う。
- `_meta.json` に表示メタ（title/summary/tags/created_at/updated_at 等）を重複させるのは **コンタミ** として禁止（チェックで弾く）。

## トップ、一覧、作品ページの役割

| 場所 | 最初にできること | そこから進める先 |
| --- | --- | --- |
| トップ `/` | 代表作をその場で操作する | 代表作のページ、ほかの作品、折りたたんだ「3DSLについて・使い方」 |
| 一覧 `/library/` | 題名と構造を比べて選ぶ | カードの主リンクで作品ページへ、直接大きく見たい人はViewerへ |
| 作品 `/library/<id>/` | 題名と構造を見て、モデルを回す・選ぶ・寄る | 全景に戻る、大きく開く、解説、出典、JSON |
| Viewer `/app/viewer/` | 図を大きく表示し、要素を検索して選ぶ | フレーム・表示条件を変える、作品の入口へ戻る |

## HTMLで共通にする範囲

| 扱い | 約束 |
| --- | --- |
| 全作品で共通 | 正規の作品URL、題名と短い要約、最初の画面で触れる図または設例ガイドを開く明示操作、対象に寄る操作と全景に戻る操作。縦長のスマホとPCで使えること。共通Viewerに同じモデルを渡す。 |
| 標準 | 解説は初期HTMLの折りたたみに置く。出典・権利・添付は作品に応じて掲載する。モデルの選択やドラッグとリンクのタップを同じ場所に重ねない。 |
| テーマが決める | 軸が何を表すか、作者が指定する文字の正面と向き、対象間の関係、専門用の操作。圧力を変える、二つの状態を比較するといった操作は必要な作品だけに設ける。 |

標準の作品ページは、共通テンプレートにViewerを組み込んで配信する。テーマが固まり、条件を動かした結果を見比べるなど専用HTMLに価値がある作品は、同じ作品URLのモデル表示部分にそのHTMLを採用できる設計とする。作品名、解説、出典、共有URLはページ側が持ち、「Viewerで大きく開く」から同じ版の3DSSも開ける。専用HTMLを最初に載せる際は、その作品で縦画面の選択・拡大・全景復帰を確認する。

単体HTMLの配布は作品ごとに選べる。同じ版の3DSSと必要なテーマ固有情報から生成し、二つの形式を手で同期する負担を避ける。「オフラインで開ける」という配布表示は、通信を切り、ダウンロードした一つのファイルを開いて確認できた作品に付ける。

### 作品の版・更新履歴・訂正の表示

作品情報から、作品の版と改訂日、公開日・更新日を確認できるようにする。作品の版と改訂日は `document_meta.version` / `revised_at`、公開日・更新日は `_meta.json.published_at` / `republished_at` に対応する。保存形式やViewerの版を、作品の版として表示しない。

主要な変更は `content.md` の「更新履歴」から読めるようにし、[作品の更新・訂正について](/docs/usage/updates-and-corrections/)へ案内する。重要な訂正は、作品情報や解説の冒頭など、気づける場所に短く示して詳細な訂正記録へつなぐ。解説が折りたたまれている場合は、その外からも訂正の存在が分かる掲載箇所を用意し、公開前に確認する。操作面に重ねたり、閲覧のたびに確認を要求したりしない。

単体HTMLの作品情報にも、作品名・作品の版・改訂日・正規作品URLを残す。保存版への入口には対象版と最新版への案内を示し、固定した旧版本文を同じ版のまま書き換えない。運用の適用時期、履歴の記入内容と保存の範囲は[改訂・訂正の運用](/docs/library/revision-policy/)に従う。

## 作品間を行き来するとき

トップと作品ページの「Viewerで大きく開く」は、操作中の図と同じ対象・向き・注視点・距離・表示フレームで開く。一覧から直接Viewerに入ると、その作品の初期表示になる。

一覧から作品を開いて戻ると、検索語・並び順・ページ・スクロール位置を復元する。作品ページを経由した場合も、一覧から直接Viewerを開いた場合も、続きの作品を探せるようにする。

## 代表作と個別HTMLの公開時期

トップの「3DSLの全体構造」と主題別作品は、それぞれの対象が分かる題名で案内する。テーマが固まってから、固有操作を一つ持つ作品でサイト版と単体HTMLの表示・操作を比較する。共通化する操作は、実作品で繰り返し必要になったものから選ぶ。

## コンテンツの書き方

### ファイル配置（SSOT）

`packages/3dss-content/library/<id>/` に置く。

* `model.3dss.json`（必須）
* `_meta.json`（推奨/実質必須）
* `content.md`（任意…テキスト）
* `assets/`（任意…テキスト用の画像など）
* `attachments/`（任意…PDF などの添付）

### メタ情報の SSOT（決定）

#### 背景

`model.3dss.json`（`document_meta`）と `_meta.json` の両方に、タイトル・要約・タグ等の「表示用メタ情報」を持たせると、
どちらが正（SSOT）かが分からなくなり、更新漏れや不整合が発生しやすい。

このため、Library の **表示用メタ情報（カード/詳細ページの見出しに出るもの）** の SSOT を
`model.3dss.json`（`document_meta`）に一本化する。

`_meta.json` は **台帳**として、公開状態・SEO・権利・参考文献・導線・添付の表示設定のみを持つ。

#### ルール（SSOT）

* `model.3dss.json` の `document_meta` は **表示メタ + タイムライン** の SSOT。
  * **フィールド名は固定**（fallback しない）。
  * 公開アイテム（`_meta.json.published:true`）では下記が必須。

必須（published:true のとき）

* `document_title`（string, non-empty）
* `document_summary`（string）
* `tags`（string[]）
* `created_at`（timestamp_utc）
* `revised_at`（timestamp_utc）
* `version`（作品データの版。使用する3DSSスキーマの形式に従う）

* `_meta.json` は **公開台帳・SEO・権利・参照・添付/導線設定** の SSOT。
  * **禁止キー**：`title` / `summary` / `tags` / `created_at` / `updated_at`
  * **許可キー（トップレベル）**：
    `published`, `published_at`, `republished_at`, `description`, `seo`, `rights`, `references`,
    `entry_points`, `pairs`, `related`, `page`, `recommended`, `hidden`, `provenance`, `links`, `authors`
  * 上記以外の未知キーは drift 防止のため **エラー**とする（チェックで弾く）。

#### 公開/更新の運用ルール（published / published_at / republished_at）

Library の公開状態は `_meta.json` 側でのみ管理する。

* `published`（boolean）
  * 現在の公開状態。
* `published_at`（timestamp_utc）
  * **初回公開日（固定）**。`published:false -> true` の初回遷移でセットし、それ以降は変更しない。
* `republished_at`（timestamp_utc）
  * **更新日**。公開後の更新を表す。
  * 公開中（`published:true`）に、`document_title/document_summary/tags/テキスト/SEO/権利/添付` 等の掲載要素を変更した場合に更新する。

表示上の扱い（/library 一覧など）

* 「初回公開日」は公開台帳の `published_at` を表示する。
* 「掲載更新日」は公開台帳の `republished_at` を表示する。日時を訂正する場合は、該当する作品の公開履歴を照合してから台帳を直す。
* 一覧の標準順と逆順の基準は `republished_at ?? published_at`。両方を持たない従来作品ではモデル作成日時を並べ替えの補助に使う。
* 「初回公開が新しい順」は `published_at` の降順。初回公開日が未登録の作品は末尾に置く。
* 一覧と詳細の日付は日本時間で表示する。初回公開と掲載更新が同じ日時の作品は初回公開日だけを表示する。

キー名は JSON の扱いやすさのため **`republished_at`（ハイフン無し）に統一**する。

#### dist（生成物）

dist 生成（`packages/3dss-content/scripts/build-3dss-content-dist.mjs`）では、SSOT の `model.3dss.json` をそのまま配布/サイト用へコピーする。
表示メタは SSOT が `model.document_meta` なので、`_meta.json` から `model` へ注入（merge）しない。

* Library HTML（SEO/UX）: `model.3dss.json`（表示メタ）+ `_meta.json`（台帳）
* Viewer での単体モデル表示: `model.3dss.json` の `document_meta` を利用

### Markdown に画像を混ぜる

テキストは通常の Markdown を使う。

```md
テキスト…

![説明文](./assets/figure-01.png)

テキスト…
```

画像は同じ作品の `assets/` に置き、上記の相対参照を標準とする。生成時に作品の配信先へ解決する。`/_data/library/<id>/assets/...` で同じ実ファイルを指す既存参照も、実装の検査に従って扱う。別作品や外部の画像はリンクとして案内する。登録手順と異なるパス規則を重ねない。

## 広告の方針

トップとモデルの操作面には広告を置かない。作品ページで広告を表示できる場合も、本文側かPCの右レールを使う。スマホの図の手前に広告は置かない。

`_meta.json` の `page.ads` で作品ごとに表示枠を選べる。`[]` は広告なし。既存の `mobile_top` 指定は解説の後に表示し、`inline_1` との両方が選ばれても同じ場所に二枠を並べない。配信の可否はサイト全体の広告設定に従う。

## 実装とビルド手順

### dist 生成（packages/3dss-content）

`packages/3dss-content/scripts/build-3dss-content-dist.mjs` が以下を生成する。

* `packages/3dss-content/dist/library/<id>/...`（サイト用: _meta/content/assets/attachments/model）
* `packages/3dss-content/dist/3dss/library/<id>/model.3dss.json`（互換用: 既存の viewer リンク維持）
* `packages/3dss-content/dist/library/library_index.json`

### サイトへ同期（apps/site）

`apps/site/scripts/sync/3dss-content.mjs` が以下を行う。

* `apps/site/public/_data/library/...` にコピー
* `apps/site/src/content/library_items/<id>.md` を生成（`content.md` がある場合のみ）

作品ページはビルド時に `content.md` を HTML 化し、解説として埋め込む。
