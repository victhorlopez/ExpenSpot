import type { Category } from './category';

export const OTHER_PRODUCT_ID = 'other';

/**
 * What a supermarket ticket line can be. Kept at 8 so every category has its own
 * chart colour. Keywords are lowercase German/English fragments of ticket text.
 */
export const DEFAULT_PRODUCT_CATEGORIES: readonly Category[] = [
  {
    id: 'produce',
    name: 'Fruit & veg',
    keywords: ['banane', 'apfel', 'äpfel', 'tomate', 'gurke', 'paprika', 'kartoffel', 'zwiebel', 'salat', 'möhre', 'karotte', 'zitrone', 'orange', 'birne', 'traube', 'beere', 'avocado', 'brokkoli', 'pilz', 'champignon', 'obst', 'gemüse', 'knoblauch', 'kiwi', 'mango', 'spinat', 'zucchini'],
  },
  {
    id: 'dairy',
    name: 'Dairy & eggs',
    keywords: ['milch', 'joghurt', 'jogh', 'käse', 'kaese', 'butter', 'sahne', 'quark', 'eier', ' ei ', 'mozzarella', 'gouda', 'skyr', 'frischkäse', 'schmand', 'feta', 'h-milch'],
  },
  {
    id: 'meat-fish',
    name: 'Meat & fish',
    keywords: ['hähnchen', 'haehnchen', 'huhn', 'pute', 'rind', 'schwein', 'hack', 'wurst', 'salami', 'schinken', 'lachs', 'thunfisch', 'fisch', 'garnele', 'steak', 'filet', 'bacon', 'speck', 'würstchen'],
  },
  {
    id: 'bakery',
    name: 'Bread & bakery',
    keywords: ['brot', 'brötchen', 'broetchen', 'toast', 'baguette', 'croissant', 'brezel', 'laugen', 'semmel', 'kuchen', 'bäcker'],
  },
  {
    id: 'drinks',
    name: 'Drinks',
    keywords: ['wasser', 'saft', 'cola', 'bier', 'wein', 'kaffee', 'tee ', 'limo', 'sprudel', 'mate', 'schorle', 'pfand', 'leergut', 'energy', 'sekt', 'mineral'],
  },
  {
    id: 'snacks',
    name: 'Snacks & sweets',
    keywords: ['schoko', 'chips', 'keks', 'gummi', 'bonbon', 'riegel', 'eis ', 'nuss', 'nüsse', 'praline', 'waffel', 'popcorn', 'cracker', 'haribo', 'milka', 'ritter'],
  },
  {
    id: 'household',
    name: 'Household & care',
    keywords: ['spül', 'spuel', 'wasch', 'reiniger', 'toilettenpapier', 'klopapier', 'küchenrolle', 'tücher', 'shampoo', 'duschgel', 'seife', 'zahnpasta', 'zahnbürste', 'deo', 'müllbeutel', 'schwamm', 'windel', 'creme', 'tampon', 'binde'],
  },
  { id: OTHER_PRODUCT_ID, name: 'Other', keywords: [] },
];
