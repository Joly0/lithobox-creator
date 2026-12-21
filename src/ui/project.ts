import { defaultValues, type ShapeDefinition } from '../core/shape';
import type { ParamValues } from '../core/types';
import { PROJECT_EXT, PROJECT_LIMITS, ProjectError, readProject, writeProject } from '../export/project';
import { t } from '../i18n';
import { resolveShapeId, shapes } from '../shapes';
import { save } from './export';
import type { PicturesPanel } from './pictures';

interface ProjectControls {
  pictures: Pick<PicturesPanel, 'restore' | 'snapshot' | 'library' | 'replace'>;
  waitForPreview(): Promise<boolean>;
  currentDesign(): { shape: ShapeDefinition; values: ParamValues };
  setShape(id: string, params: Partial<ParamValues>): void;
  baseName(): string;
  hideDownloadToast(): void;
}

/** One .lithobox file with the settings and placed photos, for backup or sharing. */
export function wireProject(controls: ProjectControls): void {
  const { pictures } = controls;
  const saveButton = document.getElementById('saveProject')!;
  const input = document.getElementById('projectFile') as HTMLInputElement;

  document.getElementById('printSave')!.addEventListener('click', () => saveButton.click());
  saveButton.addEventListener('click', async () => {
    // An earlier download announcement must not stand for a project save.
    controls.hideDownloadToast();
    try {
      // Restoring photos can trigger another preview. Read the design only once it settles.
      await pictures.restore();
      if (!(await controls.waitForPreview())) return;
      const { shape, values } = controls.currentDesign();
      const name = controls.baseName();
      const { photos, slots } = pictures.snapshot();
      // Do not offer a project file that the app would refuse to reopen.
      const large = photos.find((p) => p.blob.size > PROJECT_LIMITS.photoBytes);
      if (large) {
        alert(t('project.errSavePhoto', { name: large.name, max: PROJECT_LIMITS.photoBytes / (1 << 20) }));
        return;
      }
      const file = await writeProject({ shape: shape.id, params: { ...values }, photos, slots });
      save(file, `${name}${PROJECT_EXT}`, false);
    } catch (err) {
      // Packing the photos or handing the file over failed. The design is untouched.
      console.error(err);
      alert(t('project.errSave'));
    }
  });

  document.getElementById('projectOpen')!.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let read: Awaited<ReturnType<typeof readProject>>;
    try {
      read = await readProject(file);
    } catch (err) {
      alert(t(err instanceof ProjectError ? err.message : 'project.errInvalid'));
      return;
    }
    const { project } = read;
    const resolved = resolveShapeId(project.shape, project.params);
    if (!shapes.some((s) => s.id === resolved.id)) {
      alert(t('project.errShape'));
      return;
    }

    await pictures.restore();
    const { shape, values } = controls.currentDesign();
    const defs = defaultValues(shape);
    const hasWork = pictures.library.length > 0 || Object.entries(values).some(([k, v]) => defs[k] !== v);
    if (hasWork && !confirm(t('project.replaceConfirm'))) return;

    // Keep the old design intact during decoding, then switch photos and settings together.
    const failed = await pictures.replace(project.photos, project.slots);
    controls.setShape(resolved.id, resolved.values);
    if (read.missing + failed) alert(t('project.photosMissing', { n: read.missing + failed }));
  });
}
