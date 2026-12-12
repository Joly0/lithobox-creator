import { describe, expect, it } from 'vitest';
import { oversizedPart } from '../src/core/printBed';
import type { BuildResult, PartOutput } from '../src/core/types';

function part(id: string, width: number, depth: number, offset = 0): PartOutput {
  const positions = new Float32Array([offset, 0, 0, offset + width, 0, 0, offset, depth, 0]);
  return { id, color: '', mesh: { positions, indices: new Uint32Array([0, 1, 2]) }, printRotation: [0, 0, 0], explode: [0, 0, 0] };
}

function check(...parts: PartOutput[]) {
  const result: BuildResult = { parts, slots: [], warnings: [], info: [] };
  return oversizedPart(result, [220, 150]);
}

describe('rectangular print beds', () => {
  it('checks a shorter square even when the longest part fits', () => {
    const strip = part('strip', 210, 90);
    const square = part('square', 170, 170);
    expect(check(strip, square)).toEqual({ x: 170, y: 170 });
    expect(check(square, strip)).toEqual({ x: 170, y: 170 });
  });

  it('allows independent quarter turns and excludes preview and empty parts', () => {
    const empty = part('empty', 400, 400);
    empty.mesh.indices = new Uint32Array();
    expect(check(part('rotated', 150, 220), part('flat', 220, 150), { ...part('ghost', 400, 400), preview: true }, empty)).toBeNull();
  });

  it('checks all volumes of the same object together, including supports', () => {
    expect(check(part('panel', 180, 90), { ...part('fin', 50, 20, 180), object: 'panel', printOnly: true })).toEqual({ x: 230, y: 90 });
  });
});
