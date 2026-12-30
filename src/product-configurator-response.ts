import type { Configuration, DemoQuote, ProductCatalog } from './product-configurator-contract';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasFields(record: Record<string, unknown>, fields: string[]) {
  return Object.keys(record).length === fields.length && fields.every(field => Object.hasOwn(record, field));
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value) && value === value.trim();
}

export function isCatalogVersion(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9-]{1,24}\/\d{1,8}$/.test(value) && value === value.trim();
}

function isLabel(value: unknown) {
  return isRecord(value) && hasFields(value, ['pl', 'en']) && Object.values(value).every(label =>
    typeof label === 'string' && label.trim().length > 0 && label.length <= 80,
  );
}

function isRule(value: unknown, priorGroups: Map<string, Set<string>>) {
  return isRecord(value) && hasFields(value, ['group', 'option']) &&
    isId(value.group) && isId(value.option) && priorGroups.get(value.group)?.has(value.option) === true;
}

function isCatalogProduct(product: unknown) {
  if (!isRecord(product) || !hasFields(product, ['id', 'label', 'groups']) ||
      !isId(product.id) || !isLabel(product.label) || !Array.isArray(product.groups) ||
      product.groups.length < 1 || product.groups.length > 3) return false;

  const priorGroups = new Map<string, Set<string>>();
  for (const group of product.groups) {
    if (!isRecord(group) || !hasFields(group, ['id', 'label', 'options']) || !isId(group.id) ||
        priorGroups.has(group.id) || !isLabel(group.label) || !Array.isArray(group.options) ||
        group.options.length < 1 || group.options.length > 8) return false;

    const ids = new Set<string>();
    let hasFallback = false;
    for (const option of group.options) {
      if (!isRecord(option) || !isId(option.id) || ids.has(option.id) || !isLabel(option.label) ||
          Object.keys(option).some(field => !['id', 'label', 'requires', 'excludes'].includes(field))) return false;
      const requires = Object.hasOwn(option, 'requires');
      const excludes = Object.hasOwn(option, 'excludes');
      if ((requires && !isRule(option.requires, priorGroups)) ||
          (excludes && !isRule(option.excludes, priorGroups))) return false;
      if (!requires && !excludes) hasFallback = true;
      ids.add(option.id);
    }
    // A group must always permit at least one choice, even if its parent changes.
    if (!hasFallback) return false;
    priorGroups.set(group.id, ids);
  }
  return true;
}

export function isCatalog(value: unknown): value is ProductCatalog {
  return isRecord(value) && hasFields(value, ['demo', 'catalogVersion', 'products']) &&
    value.demo === true && isCatalogVersion(value.catalogVersion) && Array.isArray(value.products) &&
    value.products.length === 2 && value.products.every(isCatalogProduct) &&
    new Set(value.products.map(product => product.id)).size === value.products.length;
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isQuote(value: unknown, selection: Configuration): value is DemoQuote {
  if (!isRecord(value) ||
      !hasFields(value, ['demo', 'currency', 'totalCents', 'leadTimeDays', 'catalogVersion', 'productId', 'options']) ||
      !isRecord(value.options)) return false;
  const { options } = value;
  return value.demo === true && value.currency === 'PLN' &&
    isNonnegativeInteger(value.totalCents) && isNonnegativeInteger(value.leadTimeDays) &&
    value.catalogVersion === selection.catalogVersion && value.productId === selection.productId &&
    hasFields(options, Object.keys(selection.options)) &&
    Object.entries(selection.options).every(([group, option]) => options[group] === option);
}

const requestTimeoutMs = 8_000;

export async function fetchConfigurator(path: string, controller: AbortController, init?: RequestInit) {
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    const response = await fetch(path, { ...init, signal: controller.signal });
    const data = await response.json().catch(error => {
      if (controller.signal.aborted) throw error;
      return null;
    });
    return { status: response.status, data };
  } finally {
    clearTimeout(timeout);
  }
}
