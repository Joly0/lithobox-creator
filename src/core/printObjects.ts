import type { PartOutput } from './types';

/** Print-only volumes such as support fins belong on the bed too. */
export function isPrintablePart(part: PartOutput): boolean {
  return !part.preview && part.mesh.indices.length > 0;
}

/** The first printable volume sets each object's place in the list and its print rotation. */
export function groupPrintableParts(parts: readonly PartOutput[]): Map<string, PartOutput[]> {
  const groups = new Map<string, PartOutput[]>();
  for (const part of parts) {
    if (!isPrintablePart(part)) continue;
    const key = part.object ?? part.id;
    const group = groups.get(key);
    if (group) group.push(part);
    else groups.set(key, [part]);
  }
  return groups;
}
