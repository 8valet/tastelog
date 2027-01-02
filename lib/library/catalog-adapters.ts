import { workSchema, type Work } from './model.ts';

type Definition = {
  type: Work['type'];
  provider: Work['provider'];
  prefix: string;
  accepts: (id: string) => boolean;
  available: () => boolean;
  search: (query: string) => Promise<Work[]>;
  details: (id: string) => Promise<Work>;
};

export const numericCatalogId = (id: string) => /^[0-9]{1,12}$/.test(id);

// The selected adapter owns both its external ID grammar and its stable
// internal namespace. Never route a malformed result to another catalog.
export function defineCatalog(definition: Definition) {
  const accepts = (id: string) => typeof id === 'string' && id.length > 0 && id.length <= 100 && definition.accepts(id);
  function checked(value: Work, expected?: string) {
    const work = workSchema.parse(value);
    if (work.provider !== definition.provider || work.type !== definition.type ||
        !accepts(work.providerId) || work.id !== definition.prefix + work.providerId ||
        (expected !== undefined && work.providerId !== expected)) {
      throw new Error('Catalog identity mismatch.');
    }
    return work;
  }
  return {
    available: definition.available,
    accepts,
    async search(query: string) {
      const results = await definition.search(query);
      const unique = new Map<string, Work>();
      for (const value of results) {
        const work = checked(value);
        if (!unique.has(work.id)) unique.set(work.id, work);
        if (unique.size === 20) break;
      }
      return [...unique.values()];
    },
    async details(id: string) {
      if (!accepts(id)) throw new Error('Invalid catalog ID.');
      return checked(await definition.details(id), id);
    },
  };
}
