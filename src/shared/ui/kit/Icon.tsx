import {
  Apple, ArrowDown, ArrowLeftRight, ArrowUp, Banknote, Beef, Bell, Candy, Car, ChartPie, CalendarDays, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Croissant, CupSoda, Dumbbell, Funnel, HeartPulse, House, Menu, Milk, Minus, Package, Pencil, PiggyBank, Plus, Receipt, Recycle,
  RefreshCw, Repeat, RotateCcw, RotateCw, ShoppingBag, ShoppingBasket, SprayCan, Tag, Trash2, Utensils, Wallet, WandSparkles, X,
  type LucideIcon,
} from 'lucide-react';

/** Our own icon names, so the icon library can change without touching the pages. */
const ICONS = {
  add: Plus,
  apple: Apple,
  bag: ShoppingBag,
  basket: ShoppingBasket,
  bell: Bell,
  bread: Croissant,
  calendar: CalendarDays,
  candy: Candy,
  car: Car,
  'chart-pie': ChartPie,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  close: X,
  delete: Trash2,
  down: ArrowDown,
  drink: CupSoda,
  dumbbell: Dumbbell,
  edit: Pencil,
  filter: Funnel,
  heart: HeartPulse,
  house: House,
  meat: Beef,
  menu: Menu,
  milk: Milk,
  minus: Minus,
  money: Banknote,
  package: Package,
  'piggy-bank': PiggyBank,
  question: CircleHelp,
  receipt: Receipt,
  recycle: Recycle,
  refresh: RefreshCw,
  repeat: Repeat,
  'rotate-left': RotateCcw,
  'rotate-right': RotateCw,
  spray: SprayCan,
  tag: Tag,
  transfer: ArrowLeftRight,
  up: ArrowUp,
  utensils: Utensils,
  wallet: Wallet,
  wand: WandSparkles,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Decorative: the text or label next to it carries the meaning. */
export const Icon = ({ name }: { name: IconName }) => {
  const Glyph = ICONS[name];
  return <Glyph aria-hidden className="inline-block size-[1.15em] shrink-0 align-[-0.2em]" />;
};
