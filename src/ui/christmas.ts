// The Christmas row above the shape cards, in season: ready-made ornaments and baubles, each a
// shape, a size preset and one of our designs. Its card pictures are rendered like the shape
// cards' (scripts/render-shapes.ts christmas), with the design on.
import type { ParamValues } from '../core/types';
import { t } from '../i18n';
import { CARD_SIZES, cardSrcset } from './cardimage';

export interface ChristmasCard {
  /** i18n key `christmas.<id>` */
  id: string;
  shape: string;
  preset: string;
  /** Settings on top of the preset (a house's roof and size). */
  values?: Partial<ParamValues>;
  /** The design put on when there is no photo yet; none for a photo face. */
  design?: string;
}

export const CHRISTMAS: ChristmasCard[] = [
  { id: 'bauble', shape: 'sphere', preset: 'bauble60', design: 'village' },
  { id: 'star', shape: 'ornament', preset: 'star', design: 'comet' },
  { id: 'tree', shape: 'ornament', preset: 'tree', design: 'decorated' },
  { id: 'bell', shape: 'ornament', preset: 'bell', design: 'decorated' },
  { id: 'snowflake', shape: 'ornament', preset: 'snowflakeRound', design: 'village' },
  { id: 'gingerbread', shape: 'ornament', preset: 'gingerbreadFace' },
  { id: 'tree3d', shape: 'tree3d', preset: 'medium', design: 'garland' },
  { id: 'house', shape: 'box', preset: 'mini', values: { roof: true, lampKind: 'tealight', panelWidth: 60, panelHeight: 60 }, design: 'house' },
];

/** A Christmas card's picture. index.html preloads them all (see CARD PICTURES there). */
export const christmasCardImage = (id: string): string => `/img/christmas-${id}-card.jpg`;

/** The row's cards; a pick hands the card on. */
export class ChristmasRow {
  constructor(
    private host: HTMLElement,
    private onPick: (card: ChristmasCard) => void,
  ) {}

  /** The card picked and still matching the settings, outlined like a picked shape card. */
  private selected: string | null = null;

  sync(id: string | null): void {
    this.selected = id;
    for (const b of this.host.querySelectorAll<HTMLElement>('[data-christmas]')) b.setAttribute('aria-checked', String(b.dataset.christmas === id));
  }

  /** Rebuild the cards (a new language changes their names). */
  render(): void {
    this.host.replaceChildren();
    CHRISTMAS.forEach((card, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'shape';
      b.dataset.christmas = card.id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(card.id === this.selected));
      const img = document.createElement('img');
      img.src = christmasCardImage(card.id);
      img.srcset = cardSrcset(img.src);
      img.sizes = CARD_SIZES;
      // the name under the picture says what it shows
      img.alt = '';
      img.width = 320;
      img.height = 320;
      img.decoding = 'async';
      // not lazy: in season this row is on top, where one of its pictures is the LCP
      // (index.html preloads them)
      if (i < 3) img.fetchPriority = 'high';
      const name = document.createElement('span');
      name.className = 'shape-name';
      name.textContent = t(`christmas.${card.id}`);
      b.append(img, name);
      b.addEventListener('click', () => this.onPick(card));
      this.host.append(b);
    });
  }
}
