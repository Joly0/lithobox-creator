// Step 1's visual pickers (redesign step 3.4): one card per shape with its
// rendered image, name and one line of purpose, and one chip per size preset
// plus "Custom". Both are radio groups: each card and chip carries role=radio,
// the checked one is the group's tab stop, and the arrow keys move and pick.
import type { ShapeDefinition } from '../core/shape';
import { t } from '../i18n';
import { CARD_SIZES, cardSrcset } from './cardimage';
import { shapes } from '../shapes';
import { christmasSeason } from './season';

/** The square card image of each shape, checked in by scripts/render-shapes.ts. */
const CARD_IMAGE: Record<string, string> = {
  box: 'box',
  panel: 'frame',
  cylinder: 'cylinder-lamp',
  arc: 'arc',
  polygon: 'polygon-lamp',
  shade: 'lampshade',
  sphere: 'ball-lamp',
  ornament: 'ornament',
};

/** The shapes with a card, in card order; the 3D tree is a Christmas design, offered in the Christmas row only. */
export const pickerShapes = (): ShapeDefinition[] => shapes.filter((x) => x.id !== 'tree3d');

/** A shape card's picture. index.html preloads them all (see CARD PICTURES there). */
export const shapeCardImage = (id: string): string => `/img/lithophane-${CARD_IMAGE[id] ?? id}-card.jpg`;

const RADIO_KEYS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];

/** The radio an arrow, Home or End key moves to, following the radio group pattern. */
function radioTarget(group: HTMLElement, key: string): HTMLButtonElement | null {
  const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]:not([aria-disabled="true"])')];
  if (!radios.length) return null;
  // "Custom" cannot be picked, so it never takes the arrow keys; it stays the
  // tab stop while it is checked, and an arrow moves away from it to a preset
  const current = radios.indexOf(document.activeElement as HTMLButtonElement);
  let next = 0;
  if (key === 'End') next = radios.length - 1;
  else if (key !== 'Home') {
    const dir = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    next = current < 0 ? 0 : (current + dir + radios.length) % radios.length;
  }
  return radios[next] ?? radios[0];
}

export class ShapePicker {
  private cards = new Map<string, HTMLButtonElement>();

  constructor(
    private host: HTMLElement,
    private selected: string,
    private onPick: (id: string) => void,
  ) {
    this.host.addEventListener('keydown', (e) => {
      if (!RADIO_KEYS.includes(e.key)) return;
      const card = radioTarget(this.host, e.key);
      if (!card) return;
      e.preventDefault();
      this.onPick(card.dataset.shape!);
      card.focus();
    });
    this.render();
  }

  /** Show which shape is chosen: one card checked, and it is the group's tab stop. */
  setSelected(id: string): void {
    this.selected = id;
    for (const [sid, card] of this.cards) {
      const checked = sid === id;
      card.setAttribute('aria-checked', String(checked));
      card.tabIndex = checked ? 0 : -1;
    }
  }

  /** Rebuild the cards; a new language, say, changes every name and purpose line. */
  render(): void {
    this.host.replaceChildren();
    this.cards.clear();
    pickerShapes().forEach((s, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'shape';
      card.dataset.shape = s.id;
      card.setAttribute('role', 'radio');
      const img = document.createElement('img');
      img.src = shapeCardImage(s.id);
      img.srcset = cardSrcset(img.src);
      img.sizes = CARD_SIZES;
      // the name next to the picture says what it shows, so the image itself is decorative
      img.alt = '';
      img.width = 320;
      img.height = 320;
      img.decoding = 'async';
      // not lazy: the cards are on the first screen, and out of season this row is on top, where
      // one of its pictures is the LCP (index.html preloads them)
      if (i < 3 && !christmasSeason()) img.fetchPriority = 'high';
      const name = document.createElement('span');
      name.className = 'shape-name';
      name.textContent = t(`shape.${s.id}.name`);
      const why = document.createElement('small');
      why.textContent = t(`shape.${s.id}.purpose`);
      card.append(img, name, why);
      card.addEventListener('click', () => this.onPick(s.id));
      this.cards.set(s.id, card);
      this.host.append(card);
    });
    this.setSelected(this.selected);
  }
}

export class PresetChips {
  private chips = new Map<string, HTMLButtonElement>();
  private custom: HTMLButtonElement | null = null;
  private selected: string | null = null;

  constructor(
    private host: HTMLElement,
    private onPick: (id: string) => void,
  ) {
    this.host.addEventListener('keydown', (e) => {
      if (!RADIO_KEYS.includes(e.key)) return;
      const chip = radioTarget(this.host, e.key);
      if (!chip) return;
      e.preventDefault();
      this.onPick(chip.dataset.preset!);
      chip.focus();
    });
  }

  /** One chip per preset of the shape, plus "Custom" for the values no preset matches. */
  setShape(shape: ShapeDefinition): void {
    this.host.replaceChildren();
    this.chips.clear();
    for (const pr of shape.presets ?? []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.preset = pr.id;
      chip.setAttribute('role', 'radio');
      // the chip keeps it short; the preset's full name stays on it as a tooltip
      chip.textContent = t(`shape.${shape.id}.preset.${pr.id}.chip`);
      chip.title = t(`shape.${shape.id}.preset.${pr.id}`);
      chip.addEventListener('click', () => this.onPick(pr.id));
      this.chips.set(pr.id, chip);
      this.host.append(chip);
    }
    this.custom = document.createElement('button');
    this.custom.type = 'button';
    this.custom.className = 'chip';
    this.custom.dataset.preset = 'custom';
    this.custom.setAttribute('role', 'radio');
    // not a size anyone can go to: it just says the values match no preset
    this.custom.setAttribute('aria-disabled', 'true');
    this.custom.textContent = t('ui.chipCustom');
    this.host.append(this.custom);
    this.sync(this.selected);
  }

  /** Check the chip of the matched preset, "Custom" when none matches. */
  sync(matched: string | null): void {
    this.selected = matched;
    for (const [id, chip] of this.chips) {
      const checked = id === matched;
      chip.setAttribute('aria-checked', String(checked));
      chip.tabIndex = checked ? 0 : -1;
    }
    const checked = this.custom ? !matched : false;
    this.custom?.setAttribute('aria-checked', String(checked));
    if (this.custom) this.custom.tabIndex = checked ? 0 : -1;
  }
}
