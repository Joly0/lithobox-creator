import { afterEach, expect, it, vi } from 'vitest';
import { oversizedPart } from '../src/core/printBed';
import { isPrintablePart } from '../src/core/printObjects';
import type { BuildResult, PartOutput } from '../src/core/types';
import { openZip, readZipText } from '../src/export/unzip';
import { MissingPartError, NoPrintablePartsError, printObjects, wireExports } from '../src/ui/export';
import { printLayout } from '../src/ui/printlayout';

vi.mock('../src/ui/rating', () => ({ offerRating: vi.fn() }));

function part(id: string, x = 0, options: Partial<PartOutput> = {}): PartOutput {
  const positions = new Float32Array([x, 0, 0, x + 2, 0, 0, x, 1, 0]);
  return { id, color: '', mesh: { positions, indices: new Uint32Array([0, 1, 2]) }, printRotation: [0, 0, 0], explode: [0, 0, 0], ...options };
}

const empty = part('empty', 0, { mesh: { positions: new Float32Array(), indices: new Uint32Array() } });
const lamp = part('lamp', 100, { preview: true, object: 'panel' });
const parts = [
  // Neither an empty layer nor a stand-in sets the panel's order, rotation or bounds.
  part('layer', 0, { object: 'panel', printRotation: [0, 0, 90], mesh: { positions: new Float32Array([100, 0, 0]), indices: new Uint32Array() } }),
  lamp, empty, part('lid'), part('loop', 0, { object: 'panel' }),
  part('text', 2, { object: 'panel', extruder: 2 }),
  part('fins', 4, { object: 'panel', printOnly: true }),
];

function build(parts: PartOutput[]): BuildResult {
  return { parts, slots: [], warnings: [], info: [] };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('uses the first printable volume for object order and orientation in the layout and downloads', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const layout = printLayout(parts);
  expect(parts.filter(isPrintablePart).map((p) => p.id)).toEqual(['lid', 'loop', 'text', 'fins']);
  expect(warn).toHaveBeenCalledWith(expect.any(String), 'layer, empty');
  expect(layout.plates).toHaveLength(2);
  expect(layout.parts.map((p) => p.id)).toEqual(['lid', 'loop', 'text', 'fins']);
  expect(oversizedPart(build(parts), [5, 5])).toEqual({ x: 6, y: 1 });
  const objects = printObjects(build(parts), (id) => id);
  expect(objects.map((o) => o.ids)).toEqual([['lid'], ['loop', 'text', 'fins']]);
  expect(objects[1].volumes.map((v) => v.positions[0])).toEqual([-3, -1, 1]);
});

// Exercise the real download handlers and writers, replacing only the browser handoff.
function downloads(result: BuildResult) {
  function button() {
    let click: () => Promise<void>;
    return {
      addEventListener(_: string, listener: typeof click) { click = listener; },
      click: () => click(), classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {},
    } as unknown as HTMLButtonElement & { click(): Promise<void> };
  }
  const buttons = { bambu: button(), plain: button(), stl: button() };
  const anchor = { download: '', click() {} };
  vi.stubGlobal('document', { getElementById: () => null, createElement: () => anchor, dispatchEvent() {} });
  const urls = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  const outcome = { done: vi.fn(), failed: vi.fn() };
  const single = wireExports(async () => ({
    result: Promise.resolve(result), isCurrent: () => true, partName: (id) => id.toUpperCase(),
    baseName: 'test', title: 'Test', bed: [100, 100], profile: null,
  }), buttons, outcome);
  return { buttons, single, anchor, outcome, urls };
}

it('rejects empty downloads, distinguishes a stale part and allows another attempt', async () => {
  const result = build([empty, lamp]);
  const { buttons, single, outcome, urls } = downloads(result);
  for (const button of Object.values(buttons)) {
    await button.click();
    expect(button.disabled).toBe(false);
  }
  await single('empty');
  expect(outcome.failed).toHaveBeenCalledTimes(4);
  for (const [err] of outcome.failed.mock.calls) expect(err).toBeInstanceOf(NoPrintablePartsError);
  result.parts.push(part('lid'));
  await single('empty');
  expect(outcome.failed).toHaveBeenLastCalledWith(expect.any(MissingPartError));
  expect(urls).not.toHaveBeenCalled();
  expect(outcome.done).not.toHaveBeenCalled();
  await single('lid');
  expect(outcome.done).toHaveBeenCalledOnce();
});

it('writes only real volumes and their filament assignments to Bambu 3MF', async () => {
  const { buttons, urls } = downloads(build(parts));
  await buttons.bambu.click();
  const file = urls.mock.calls[0][0] as Blob;
  const model = await readZipText(file, '3D/3dmodel.model');
  expect(model).not.toMatch(/NaN|Infinity/);
  const settings = (await readZipText(file, 'Metadata/model_settings.config'))!;
  expect([...settings.matchAll(/key="plater_name" value="([^"]+)"/g)].map((m) => m[1])).toEqual(['LID', 'PANEL']);
  const volumes = [...settings.matchAll(/<part .*?key="name" value="([^"]+)".*?key="extruder" value="(\d+)"/gs)];
  expect(volumes.map((m) => m.slice(1))).toEqual([['LID', '1'], ['LOOP', '1'], ['TEXT', '2'], ['FINS', '1']]);
});

it('merges fins and splits text in plain 3MF without an empty object shifting later items', async () => {
  const { buttons, urls } = downloads(build(parts));
  await buttons.plain.click();
  const model = (await readZipText(urls.mock.calls[0][0] as Blob, '3D/3dmodel.model'))!;
  expect(model).not.toMatch(/NaN|Infinity/);
  const objects = [...model.matchAll(/<object .*?name="([^"]+)"(.*?)<\/object>/gs)];
  expect(objects.map((m) => [m[1], m[2].match(/<triangle /g)?.length])).toEqual([['LID', 1], ['PANEL', 2], ['TEXT', 1]]);
});

it('keeps the first merged volume filename and shared coordinates in the STL zip and part links', async () => {
  const { buttons, urls, anchor, single } = downloads(build(parts));
  await buttons.stl.click();
  const zip = await openZip(urls.mock.calls[0][0] as Blob);
  expect(zip.entries.map((e) => e.name)).toEqual(['test-lid.stl', 'test-loop.stl', 'test-text.stl']);
  const files = await Promise.all(zip.entries.map(async (e) => (await zip.read(e))!));
  const views = files.map((bytes) => new DataView(bytes.buffer, bytes.byteOffset));
  expect(views.map((v) => v.getUint32(80, true))).toEqual([1, 2, 1]);
  expect(views.map((v) => v.getFloat32(96, true))).toEqual([-1, -3, -1]);
  await single('fins');
  expect(anchor.download).toBe('test-loop.stl');
  expect(new Uint8Array(await (urls.mock.calls[1][0] as Blob).arrayBuffer())).toEqual(files[1]);
});

it('uses the separate-part fins only where they stay a part of their own', () => {
  const near = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]) };
  const litho = part('litho', 0, { object: 'litho' });
  const fins = part('litho-fins', 0, { object: 'litho', printOnly: true, partMesh: near });
  const joined = printObjects(build([litho, fins]), (id) => id)[0];
  const separate = printObjects(build([litho, fins]), (id) => id, true)[0];
  expect(joined.volumes[1].indices).toBe(fins.mesh.indices);
  expect(separate.volumes[1].indices).toBe(near.indices);
  expect(separate.volumes[0].indices).toBe(litho.mesh.indices);
});
