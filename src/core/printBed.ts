import type { BuildResult } from './types';
import { bounds, printMatrix } from '../export/transform';

/** Each object has its own plate. Its volumes must fit together, allowing a quarter turn. */
export function oversizedPart(r: BuildResult, [width, depth]: [number, number]): { x: number; y: number } | null {
  const groups = new Map<string, typeof r.parts>();
  for (const p of r.parts.filter((x) => !x.preview && x.mesh.indices.length > 0)) {
    const key = p.object ?? p.id;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  for (const group of groups.values()) {
    const m = printMatrix(group[0].printRotation, [0, 0, 0]);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of group) {
      const b = bounds(p.mesh.positions);
      for (const x of [b.min[0], b.max[0]])
        for (const y of [b.min[1], b.max[1]])
          for (const z of [b.min[2], b.max[2]]) {
            const px = m[0] * x + m[4] * y + m[8] * z;
            const py = m[1] * x + m[5] * y + m[9] * z;
            minX = Math.min(minX, px);
            maxX = Math.max(maxX, px);
            minY = Math.min(minY, py);
            maxY = Math.max(maxY, py);
          }
    }
    if (!Number.isFinite(minX)) continue;
    const x = maxX - minX, y = maxY - minY;
    if ((x <= width && y <= depth) || (x <= depth && y <= width)) continue;
    return { x, y };
  }
  return null;
}
