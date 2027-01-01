import { syncViewerLoad } from './viewer-load.mjs';
import { versionModules } from '../lib/revisioned-modules.mjs';
import { viewerFallbackLinks } from '../../config/viewer-fallback.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

// Keep the accepted reconstruction snapshot isolated from the production
// Viewer/Modeler SSOT while it is reviewed in a Pages preview deployment.
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '../..');
const source = path.resolve(siteRoot, '../../apps/reconstruction/ssot');
const target = path.join(siteRoot, 'public/preview-reconstruction');
const routes = /(?<![\p{L}\p{N}_.-])\/(viewer|modeler_app|contract_viewer|shared|models|schemas|vendor|viewer_tuning\.css|RECONSTRUCTION\.html|OPEN_MODELS\.html)(?=\/|["'`?&#]|$)/gu;

await rm(target, { recursive: true, force: true });
await mkdir(path.dirname(target), { recursive: true });
await cp(source, target, { recursive: true });

async function rewrite(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, item.name);
    if (item.isDirectory()) {
      await rewrite(file);
    } else if (item.isFile() && /\.(?:html|js|css)$/.test(item.name)) {
      const original = await readFile(file, 'utf8');
      const updated = original.replace(routes, '/preview-reconstruction/$1');
      if (updated !== original) await writeFile(file, updated);
    }
  }
}

await rewrite(target);
// Keep the standalone reader's local entry, while the hosted copy can offer
// text/table guides both after a read failure and with JavaScript disabled.
const readerIndex = path.join(target, 'contract_viewer/index.html');
const readerHtml = await readFile(readerIndex, 'utf8');
const alternatives = /<span data-reading-alternative>[\s\S]*?<\/span>/g;
if ([...readerHtml.matchAll(alternatives)].length !== 2) throw new Error('Reader fallback placeholders changed');
const hostedAlternatives = viewerFallbackLinks.map(link => `<a href="${link.href}" target="_top">${link.label}</a>`).join(' ');
await writeFile(readerIndex, readerHtml.replace(alternatives, `<span data-reading-alternative>${hostedAlternatives}</span>`));
const hostedRoot = path.dirname(target);
await versionModules(hostedRoot, 'preview-reconstruction/modeler_app/index.html', [
  '/preview-reconstruction/modeler_app/ui/controllers/uiFileController.js',
  '/preview-reconstruction/modeler_app/ui/groupAuthoringPanel.js',
  '/preview-reconstruction/modeler_app/ui/groupPanel.js',
  '/preview-reconstruction/modeler_app/runtime/groupAuthoring.js',
  '/preview-reconstruction/modeler_app/runtime/groupMove.js',
  '/preview-reconstruction/modeler_app/runtime/core/coreControllers.js',
  '/preview-reconstruction/shared/groupValidation.js',
  '/preview-reconstruction/shared/groups.js',
  '/preview-reconstruction/shared/groupAuthoring.js',
  '/preview-reconstruction/modeler_app/runtime/renderer/modelerRenderer.js',
  '/preview-reconstruction/modeler_app/runtime/renderer/gltfMarkers.js',
  '/preview-reconstruction/shared/renderConventions.js',
  '/preview-reconstruction/shared/groupPresentation.js',
]);
await versionModules(hostedRoot, 'preview-reconstruction/contract_viewer/index.html', [
  '/preview-reconstruction/viewer/runtime/core/cameraEngine.js',
  '/preview-reconstruction/viewer/runtime/core/cameraFraming.js',
  '/preview-reconstruction/viewer/runtime/initialView.js',
  '/preview-reconstruction/contract_viewer/viewerBridge.js',
  '/preview-reconstruction/contract_viewer/atlasView.js',
  '/preview-reconstruction/contract_viewer/browsingController.js',
  '/preview-reconstruction/contract_viewer/readingIndex.js',
  '/preview-reconstruction/contract_viewer/readModel.js',
  '/preview-reconstruction/contract_viewer/browsingInfo.js',
  '/preview-reconstruction/shared/fold.js',
  '/preview-reconstruction/shared/foldEvidence.js',
  '/preview-reconstruction/shared/groupValidation.js',
  '/preview-reconstruction/shared/groups.js',
  '/preview-reconstruction/viewer/runtime/renderer/context.js',
  '/preview-reconstruction/viewer/runtime/renderer/effects/lineEffects.js',
  '/preview-reconstruction/viewer/runtime/renderer/env.js',
  '/preview-reconstruction/viewer/runtime/renderer/labels/labelConfig.js',
  '/preview-reconstruction/viewer/runtime/renderer/labels/textSprite.js',
  '/preview-reconstruction/viewer/runtime/renderer/labels/labelRuntime.js',
  '/preview-reconstruction/shared/renderConventions.js',
  '/preview-reconstruction/shared/groupPresentation.js',
  '/preview-reconstruction/viewer/runtime/viewerHub.js',
  '/preview-reconstruction/viewer/runtime/bootstrapViewer.js',
  '/preview-reconstruction/contract_viewer/boot.js',
]);
// Site documentation is available only in the hosted package. Preserve the
// standalone ZIP's self-contained navigation and add these links while syncing.
const siteGuidance = '<p><a href="/docs/usage/create-save-read">作る・保存する・開き直す — 形式と未適用入力の扱い</a></p>'
  + '<p><a href="/docs/usage/first-work">最初の小作品を作る — 一つの問い・二つの回答から</a></p>'
  + '<p>図の読み方：<a href="/docs/usage/read-a-work">図を読むための短い案内</a> ／ <a href="/docs/works/knowledge-questions/">「知識と問い」の解説</a></p>'
  + '<p>指定の練習用サンプルは、自分の端末内で複製・編集・保存できます。<a href="/policy/content-usage#practice-samples">対象ファイルと利用条件</a>をご確認ください。</p>';
for (const name of ['RECONSTRUCTION.html', 'OPEN_MODELS.html']) {
  const file = path.join(target, name);
  const html = await readFile(file, 'utf8');
  await writeFile(file, html.replace('</h1>', `</h1>\n${siteGuidance}`));
}
// Disk-backed diagnostics depend on the Python launcher and cannot run on
// static hosting. Keep the local source intact; ship an explicit notice here.
await cp(path.resolve(source, '../hosting/modeler-diagnostics.html'),
  path.join(target, 'modeler_app/ui/diagnostics/index.html'));
// Hosted app and diagnostic screens are tools, not search landing pages.
// Apply only metadata to these known HTML files; retain the standalone sources,
// runtime and all access paths. Crawlers may still fetch pages and their links.
for (const name of [
  'modeler_app/index.html',
  'modeler_app/preview_out.html',
  'modeler_app/ui/diagnostics/index.html',
  'contract_viewer/index.html',
  'contract_viewer/diagnostics/index.html',
  'viewer/index.html',
]) {
  const file = path.join(target, name);
  const html = await readFile(file, 'utf8');
  if (!/<head\b[^>]*>/i.test(html)) throw new Error(`Missing head for hosted noindex: ${name}`);
  const withoutRobots = html.replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>\s*/gi, '');
  await writeFile(file, withoutRobots.replace(/<head\b[^>]*>/i,
    '$&\n<meta name="robots" content="noindex,follow">'));
}
// The public site uses one reader. The standalone distribution still opens the
// original relative entries when served on its own.
const compatibilityPage = path.resolve(source, '../hosting/viewer-entry.html');
await cp(path.join(target, 'contract_viewer/index.html'), path.join(target, 'contract_viewer/reader.html'));
for (const name of ['contract_viewer/index.html', 'viewer/index.html']) {
  await cp(compatibilityPage, path.join(target, name));
}
for (const name of ['RECONSTRUCTION.html', 'OPEN_MODELS.html', 'shared/viewerHandoff.js', 'contract_viewer/diagnostics/index.html']) {
  const file = path.join(target, name);
  const contents = await readFile(file, 'utf8');
  await writeFile(file, contents.replaceAll('/preview-reconstruction/contract_viewer/index.html', '/app/viewer/'));
}
// The embedded test harness inspects the live inner reader in its own frame.
const diagnostic = path.join(target, 'contract_viewer/diagnostics/check.js');
await writeFile(diagnostic, (await readFile(diagnostic, 'utf8'))
  .replaceAll('/preview-reconstruction/contract_viewer/index.html', '/preview-reconstruction/contract_viewer/reader.html'));
await cp(path.join(target, 'RECONSTRUCTION.html'), path.join(target, 'index.html'));
await syncViewerLoad(siteRoot);
console.log('[sync] reconstruction preview -> site/public/preview-reconstruction');
