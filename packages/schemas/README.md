# packages/schemas (SSOT)

このフォルダを **スキーマと仕様書の正本（SSOT）** とする。

## 正本
- `packages/schemas/3DSS.schema.json` … 3DSS JSON Schema（最新版）
- `packages/schemas/3DSS_spec.md` … 仕様書（最新版）

## リリーススナップショット
- `packages/schemas/release/vX.Y.Z/` … その版の凍結コピー（編集禁止）

## 運用ルール
- 編集するのは **正本だけ**。
- `apps/*/public/**` に置くスキーマは **sync で生成**（直編集しない）。
- 構造ドキュメントは `document_meta.schema_uri` に `.../3DSS.schema.json#vX.Y.Z` を入れて準拠版を固定する。作品の改訂番号は `document_meta.version` で独立して管理する。

現行のスキーマ・仕様書と同版のreleaseは、その版の契約として一致を保持する。固定版は直接編集しない。制作規範の補足は制作ガイド等で行い、形式上の許容範囲を変える場合は候補版、互換性・移行・検査、承認を経て新規版として扱う。公開仕様の説明が実装と異なる場合、現行の挙動と修正候補を区別して記録する。

## リリース手順（例 v2.0.0）
1. 正本の `3DSS.schema.json` を更新（`$anchor` を `v2.0.0` に、必要なら仕様追記）
2. `3DSS_spec.md` を更新（同版に合わせる）
3. 既存の検証（例: `npm run check:release`）で NG=0 を確認
4. `packages/schemas/release/v2.0.0/` を作成して正本をコピー
5. リポジトリにタグを打つ（例: `schema-v2.0.0`）
6. `sync:schemas` で `apps/site/public` 等へ配布
