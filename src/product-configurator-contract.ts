import type { Locale } from './localization-contract';

const prefix = '/api/demo/product-configurator';
export const configuratorPaths = {
  catalog: prefix + '/catalog',
  quote: prefix + '/quote',
  validate: prefix + '/validate',
} as const;

export type LocalizedLabel = Record<Locale, string>;
type SelectionRule = { group: string; option: string };
export type ConfiguratorOption = {
  id: string;
  label: LocalizedLabel;
  requires?: SelectionRule;
  excludes?: SelectionRule;
};
export type ConfiguratorGroup = { id: string; label: LocalizedLabel; options: ConfiguratorOption[] };
export type CatalogProduct = { id: string; label: LocalizedLabel; groups: ConfiguratorGroup[] };
export type ProductCatalog = { demo: true; catalogVersion: string; products: CatalogProduct[] };
export type Configuration = { catalogVersion: string; productId: string; options: Record<string, string> };
export type DemoQuote = Configuration & { demo: true; currency: 'PLN'; totalCents: number; leadTimeDays: number };

export function optionIssue(option: ConfiguratorOption, selection: Configuration['options']) {
  if (option.requires && selection[option.requires.group] !== option.requires.option) return 'option_requires_selection';
  if (option.excludes && selection[option.excludes.group] === option.excludes.option) return 'option_conflict';
  return undefined;
}
