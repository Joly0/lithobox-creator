// The viewer stand-ins that must not pull in three.js: the no-WebGL fallback, and the one
// that keeps the latest state while the real viewer's chunk is still loading. viewerSetup.ts
// imports only these, so three.js stays out of the main bundle (see startViewer there).
import type { PartOutput } from '../core/types';
import type { LampMap } from './lampmaterial';
import type { Plate } from './printlayout';

/** Whether this browser can give us a WebGL 2 context at all. */
export function webglAvailable(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** What the rest of the app needs from a viewer; a stand-in exists for browsers without WebGL. */
export interface ModelViewer {
  setParts(parts: PartOutput[]): void;
  setExplode(f: number): void;
  setSection(on: boolean): void;
  setHidden(ids: Iterable<string>): void;
  setEdges(on: boolean): void;
  setLamp(on: boolean): void;
  /** Finer pictures for the lamp view, by part id. */
  setLampMaps(maps: Record<string, LampMap>): void;
  /** Build plates under the print view's objects; null shows the plain floor grid again. */
  setPlates(plates: Plate[] | null): void;
  frame(): void;
}

export interface NoViewerTexts {
  title: string;
  body: string;
  howTitle: string;
  steps: string[];
  retry: string;
}

/** Stand-in when there is no WebGL: explains why, shows how to fix it, can retry. */
export class NoViewer implements ModelViewer {
  private box = document.createElement('div');

  constructor(host: HTMLElement, x: NoViewerTexts, onRetry: () => void) {
    this.box.className = 'no-webgl';
    const h = document.createElement('strong');
    h.textContent = x.title;
    const p = document.createElement('p');
    p.textContent = x.body;
    const how = document.createElement('details');
    const sum = document.createElement('summary');
    sum.textContent = x.howTitle;
    const ol = document.createElement('ol');
    for (const step of x.steps) {
      const li = document.createElement('li');
      li.textContent = step;
      ol.append(li);
    }
    how.append(sum, ol);
    const retry = document.createElement('button');
    retry.className = 'btn small';
    retry.textContent = x.retry;
    retry.addEventListener('click', onRetry);
    this.box.append(h, p, how, retry);
    host.append(this.box);
  }
  remove(): void {
    this.box.remove();
  }
  setParts(): void {}
  setExplode(): void {}
  setSection(): void {}
  setHidden(): void {}
  setEdges(): void {}
  setLamp(): void {}
  setLampMaps(): void {}
  setPlates(): void {}
  frame(): void {}
}

/**
 * Stand-in while the three.js chunk is loading. The worker can return the first build
 * before the chunk arrives, and the toggles restored from the last visit apply at once:
 * whatever the app sets meanwhile is kept here, the latest state winning, and replayed
 * on the real viewer once it exists, so nothing set before it is lost.
 */
export class PendingViewer implements ModelViewer {
  private parts: PartOutput[] | null = null;
  private explode: number | null = null;
  private section: boolean | null = null;
  private hidden: string[] | null = null;
  private edges: boolean | null = null;
  private lamp: boolean | null = null;
  private lampMaps: Record<string, LampMap> | null = null;
  /** undefined: never set; null: set back to no plates. */
  private plates: Plate[] | null | undefined;
  private frameWanted = false;

  setParts(parts: PartOutput[]): void {
    this.parts = parts;
  }
  setExplode(f: number): void {
    this.explode = f;
  }
  setSection(on: boolean): void {
    this.section = on;
  }
  setHidden(ids: Iterable<string>): void {
    this.hidden = [...ids];
  }
  setEdges(on: boolean): void {
    this.edges = on;
  }
  setLamp(on: boolean): void {
    this.lamp = on;
  }
  setLampMaps(maps: Record<string, LampMap>): void {
    this.lampMaps = maps;
  }
  setPlates(plates: Plate[] | null): void {
    this.plates = plates;
  }
  frame(): void {
    this.frameWanted = true;
  }

  /** Apply what was recorded, in the order the app itself sets it; unset stays at the viewer's own default. */
  replay(v: ModelViewer): void {
    if (this.parts) v.setParts(this.parts);
    if (this.explode !== null) v.setExplode(this.explode);
    if (this.section !== null) v.setSection(this.section);
    if (this.hidden !== null) v.setHidden(this.hidden);
    if (this.edges !== null) v.setEdges(this.edges);
    if (this.lampMaps !== null) v.setLampMaps(this.lampMaps);
    if (this.lamp !== null) v.setLamp(this.lamp);
    if (this.plates !== undefined) v.setPlates(this.plates);
    if (this.frameWanted) v.frame();
  }
}
