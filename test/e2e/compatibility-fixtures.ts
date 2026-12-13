import { zip } from '../../src/export/zip';

const encode = (text: string) => new TextEncoder().encode(text);

// An 8 x 8 grayscale PNG. Row y has eight pixels of value y * 32.
// To regenerate it, encode those rows as an 8-bit grayscale PNG with no metadata.
export const gradientPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAAAAADhZOFXAAAAI0lEQVR4nGNggAEFKGBwgAKGBChgaIAChgVQwHAAChgeQAEAdmYcAePIQSMAAAAASUVORK5CYII=',
  'base64',
);
export const photoName = 'gradient.png';
const photo = { id: 'gradient', name: photoName, type: 'image/png', file: 'photos/1.png' };
const missingPhoto = { id: 'gone', name: 'gone.png', type: 'image/png', file: 'photos/2.png' };

// Literal v1 values from the project and browser schemas. Keep them independent of
// the app's current writer, defaults and storage keys so changes there cannot update the inputs.
export const savedEdit = {
  fill: true, zoom: 1.25, offsetX: 0.1, offsetY: 0, rotation: 90, flipH: false, flipV: false,
  exposure: 0.25, contrast: 0, highlights: 0, shadows: 0, sharpness: 0.5,
};
const placement = { photo: photo.id, edit: savedEdit };
const oldHeart = { panelWidth: 105, lighting: 'plain', heartFlat: 12 };

export async function versionOneProject(kind: 'no photos' | 'one photo' | 'missing photo'): Promise<Buffer> {
  const withPhoto = kind !== 'no photos';
  const photos = !withPhoto ? [] : kind === 'missing photo' ? [photo, missingPhoto] : [photo];
  const slots = !withPhoto ? {} : kind === 'missing photo'
    ? { front: placement, right: { photo: missingPhoto.id, edit: savedEdit } }
    : { front: placement };
  const manifest = {
    format: 'lithobox', version: 1, created: '2026-01-01T00:00:00.000Z',
    shape: withPhoto ? 'box' : 'heart', params: withPhoto ? { panelWidth: 105, panelHeight: 115 } : oldHeart,
    photos, slots,
  };
  const archive = await zip([
    { name: 'project.json', data: encode(JSON.stringify(manifest)) },
    ...(withPhoto ? [{ name: photo.file, data: gradientPng, store: true }] : []),
  ]);
  return Buffer.from(await archive.arrayBuffer());
}

// The classic tag writes these same v1 key paths. The current app still writes
// the box under "settings", and other shapes use "settings.<shape>".
export const browserState = {
  classic: { shape: 'box', settings: '{"panelWidth":105,"panelHeight":115}' },
  current: { shape: 'panel', 'settings.panel': '{"panelWidth":105,"lighting":"plain"}' },
};
export const browserPhoto = { id: photo.id, name: photo.name, type: photo.type, bytes: [...gradientPng] };
export const browserPictures = { order: [photo.id], slots: { front: placement }, parked: {} };

// The classic app wrote ordinary base64 inside the URLSearchParams-encoded p value.
export const classicHeartLink = '/#s=heart&p=' + encodeURIComponent(Buffer.from(JSON.stringify(oldHeart)).toString('base64'));

// A minimal Orca project profile. Offset coordinates exercise the rectangular
// bed extents. Keep two filament names and an extra setting to check raw passthrough.
export const slicerApplication = 'OrcaSlicer-2.4.2';
export const slicerSettings = JSON.stringify({
  printer_settings_id: 'Fixture printer 0.4',
  print_settings_id: '0.20 mm Standard',
  filament_settings_id: ['Fixture PLA White', 'Fixture PLA Black'],
  printable_area: ['-10x-5', '210x-5', '210x95', '-10x95'],
  layer_height: '0.2',
});

export async function slicerProfile(): Promise<Buffer> {
  const archive = await zip([
    { name: '3D/3dmodel.model', data: encode(`<model><metadata name="Application">${slicerApplication}</metadata></model>`) },
    { name: 'Metadata/project_settings.config', data: encode(slicerSettings) },
  ]);
  return Buffer.from(await archive.arrayBuffer());
}
