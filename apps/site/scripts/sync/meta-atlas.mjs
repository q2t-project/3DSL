// The published viewer and the edition its annotations cite must travel together.
import { copyFile, cp, readFile, rm, writeFile } from 'node:fs/promises';
import { productionCredit, siteOrigin, sourceText } from '../../config/credit.mjs';

const source = new URL('../../src/works/meta-atlas/', import.meta.url);
const target = new URL('../../public/meta-atlas/', import.meta.url);
await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true });

const person = new URL('../../../../packages/3dss-content/parts/outline/v1/person_circle-head_halfellipse-body75_overlap-body-trim_u8_v1.glb', import.meta.url);
await copyFile(person, new URL('person.glb', target));

// Derive the edition from the current page. Old tour files stay byte-for-byte unchanged.
const page = await readFile(new URL('index.html', source), 'utf8');
const href = page.match(/href="(\/meta-atlas\/versions\/[^"/]+\/3DSL_WholeStructure\.3dss\.json)"/)?.[1];
if (!href) throw new Error('Current atlas model link is missing');
const model = await readFile(new URL(href.slice('/meta-atlas/'.length), source));
const current = JSON.parse(model).document_meta;
if (href.split('/')[3] !== current.version || !page.includes('<!-- current-credit -->')) {
  throw new Error('Current model version or credit slot does not match the page');
}
const canonical = '/meta-atlas/';
const credit = '制作 ' + productionCredit + '　' + siteOrigin + canonical;
await writeFile(new URL('index.html', target), page.replace('<!-- current-credit -->', credit));
await writeFile(new URL('source.txt', target), sourceText(model, {}, canonical)
  + '対象原本　' + siteOrigin + href + '\n');

const tourPath = 'legacy-1.1.6.html';
const legacy = await readFile(new URL(tourPath, source), 'utf8');
const raw = legacy.match(/<script type="application\/json" id="model-data">([\s\S]*?)<\/script>/)?.[1];
const tour = JSON.parse(raw).document_meta;
const exportPath = '3DSL_MetaAtlas_Viewer.3dss.json';
const exported = await readFile(new URL(exportPath, source));
const viewer = JSON.parse(exported).document_meta;
if (tour.document_uuid !== viewer.document_uuid || viewer.document_uuid !== current.document_uuid) {
  throw new Error('Atlas work identity mismatch');
}
await writeFile(new URL('legacy-source.txt', target), [
  '旧版の参照案内　' + siteOrigin + canonical + tourPath,
  '専用HTMLの内蔵モデル　' + tour.version + '　改訂 ' + tour.revised_at,
  '以下の版と指紋は旧版の公開Viewer用JSONに対応します。',
  '対象原本　' + siteOrigin + canonical + exportPath,
  sourceText(exported, {}, canonical),
].join('\n'));
