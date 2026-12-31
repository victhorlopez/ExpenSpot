import type { IconName } from '@kit';

/** Icons of the built-in categories, for spending and for supermarket products. */
const ICONS: Record<string, IconName> = {
  groceries: 'basket',
  transport: 'car',
  housing: 'house',
  'eating-out': 'utensils',
  shopping: 'bag',
  subscriptions: 'repeat',
  income: 'money',
  uncategorized: 'question',
  transfer: 'transfer',
  savings: 'piggy-bank',
  all: 'chart-pie',

  produce: 'apple',
  dairy: 'milk',
  'meat-fish': 'meat',
  bakery: 'bread',
  drinks: 'drink',
  snacks: 'candy',
  household: 'spray',
  other: 'package',
  deposit: 'recycle',
};

/** Categories people add themselves share one icon. */
export const categoryIcon = (id: string): IconName => ICONS[id] ?? 'tag';
