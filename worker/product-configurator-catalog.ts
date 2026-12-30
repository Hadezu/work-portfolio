import type { CatalogProduct, ConfiguratorOption, LocalizedLabel, ProductCatalog } from '../src/product-configurator-contract';

type PricedOption = ConfiguratorOption & { priceCents: number; extraDays: number };
type PricedProduct = Omit<CatalogProduct, 'groups'> & {
  basePriceCents: number;
  baseDays: number;
  groups: { id: string; label: LocalizedLabel; options: PricedOption[] }[];
};

export const catalogVersion = 'pim-demo/1';

// Prices and preparation days belong to this Worker catalog. Change the
// version when any published option, constraint, price or lead time changes.
export const products: PricedProduct[] = [
  {
    id: 'desk', label: { pl: 'Biurko', en: 'Desk' }, basePriceCents: 90_000, baseDays: 3,
    groups: [
      { id: 'size', label: { pl: 'Rozmiar', en: 'Size' }, options: [
        { id: 'compact', label: { pl: 'Kompaktowe', en: 'Compact' }, priceCents: 0, extraDays: 0 },
        { id: 'wide', label: { pl: 'Szerokie', en: 'Wide' }, priceCents: 18_000, extraDays: 1 },
      ] },
      { id: 'finish', label: { pl: 'Wykończenie', en: 'Finish' }, options: [
        { id: 'laminate', label: { pl: 'Laminat', en: 'Laminate' }, priceCents: 0, extraDays: 0 },
        { id: 'veneer', label: { pl: 'Fornir', en: 'Veneer' }, priceCents: 29_000, extraDays: 2,
          requires: { group: 'size', option: 'wide' } },
      ] },
      { id: 'cable', label: { pl: 'Prowadzenie kabli', en: 'Cable management' }, options: [
        { id: 'none', label: { pl: 'Bez dodatków', en: 'None' }, priceCents: 0, extraDays: 0 },
        { id: 'port', label: { pl: 'Przelotka', en: 'Grommet' }, priceCents: 2_500, extraDays: 0,
          excludes: { group: 'size', option: 'compact' } },
        { id: 'tray', label: { pl: 'Listwa podblatowa', en: 'Under-desk tray' }, priceCents: 5_500, extraDays: 1,
          requires: { group: 'finish', option: 'veneer' } },
      ] },
    ],
  },
  {
    id: 'cabinet', label: { pl: 'Szafka', en: 'Cabinet' }, basePriceCents: 120_000, baseDays: 4,
    groups: [
      { id: 'height', label: { pl: 'Wysokość', en: 'Height' }, options: [
        { id: 'low', label: { pl: 'Niska', en: 'Low' }, priceCents: 0, extraDays: 0 },
        { id: 'tall', label: { pl: 'Wysoka', en: 'Tall' }, priceCents: 18_000, extraDays: 1 },
      ] },
      { id: 'doors', label: { pl: 'Drzwi', en: 'Doors' }, options: [
        { id: 'solid', label: { pl: 'Pełne', en: 'Solid' }, priceCents: 0, extraDays: 0 },
        { id: 'glass', label: { pl: 'Szklane', en: 'Glass' }, priceCents: 27_000, extraDays: 3,
          requires: { group: 'height', option: 'tall' } },
      ] },
      { id: 'lock', label: { pl: 'Zamek', en: 'Lock' }, options: [
        { id: 'none', label: { pl: 'Bez zamka', en: 'None' }, priceCents: 0, extraDays: 0 },
        { id: 'key', label: { pl: 'Na klucz', en: 'Key lock' }, priceCents: 4_800, extraDays: 1,
          requires: { group: 'doors', option: 'glass' } },
      ] },
    ],
  },
];

export const publicCatalog: ProductCatalog = {
  demo: true,
  catalogVersion,
  products: products.map(({ id, label, groups }) => ({
    id, label, groups: groups.map(group => ({
      id: group.id,
      label: group.label,
      options: group.options.map(({ id, label, requires, excludes }) => ({ id, label, requires, excludes })),
    })),
  })),
};
