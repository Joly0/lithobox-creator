import { spawnSync } from 'node:child_process';

// Both checks use this list. Add files after reviewing their formatter and lint output.
const files = [
  'src/export/bambu3mf.ts',
  'src/export/meshxml.ts',
  'src/export/profile.ts',
  'src/export/project.ts',
  'src/export/stl.ts',
  'src/export/threemf.ts',
  'src/export/transform.ts',
  'src/export/unzip.ts',
  'src/export/zip.ts',
  'src/ui/breakpoints.ts',
  'src/ui/browser.ts',
  'src/ui/changes.ts',
  'src/ui/chunks.ts',
  'src/ui/design.ts',
  'src/ui/downloads.ts',
  'src/ui/editor.ts',
  'src/ui/export.ts',
  'src/ui/feedback.ts',
  'src/ui/hash.ts',
  'src/ui/headerMenus.ts',
  'src/ui/hidden.ts',
  'src/ui/lamplight.ts',
  'src/ui/lampmaterial.ts',
  'src/ui/layout.ts',
  'src/ui/notices.ts',
  'src/ui/noviewer.ts',
  'src/ui/paint.ts',
  'src/ui/panel.ts',
  'src/ui/photoAutosave.ts',
  'src/ui/printlayout.ts',
  'src/ui/project.ts',
  'src/ui/rating.ts',
  'src/ui/reliefview.ts',
  'src/ui/restore.ts',
  'src/ui/storage.ts',
  'src/ui/viewControls.ts',
  'src/ui/viewer.ts',
  'src/ui/viewerSetup.ts',
];

const [tool, ...args] = process.argv.slice(2);
const commands = new Map([
  ['prettier', ['node_modules/prettier/bin/prettier.cjs', '--config', 'scripts/prettier.mjs']],
  ['oxlint', ['node_modules/oxlint/bin/oxlint', '--config', 'scripts/oxlint.jsonc', '--type-aware']],
]);
const command = commands.get(tool);
if (!command) throw new Error('Choose prettier or oxlint.');

const result = spawnSync(process.execPath, [...command, ...args, ...files], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
