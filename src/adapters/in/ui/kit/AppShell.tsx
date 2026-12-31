import { Slot } from 'radix-ui';
import { useState, type ReactElement, type ReactNode } from 'react';
import { IconButton } from './components';
import { Icon, type IconName } from './Icon';
import { cn } from './lib/utils';

/**
 * The frame around every page: a sidebar on wide screens (1024px and up), a top
 * bar with a menu below that. The page itself scrolls, not a box inside it.
 */
export const AppShell = ({
  brand,
  nav,
  footer,
  menuLabels,
  children,
}: {
  brand: ReactNode;
  /** <NavItem>s. */
  nav: ReactNode;
  /** Account and other app-wide actions. */
  footer: ReactNode;
  /** For the button that opens and closes the menu on small screens. */
  menuLabels: { open: string; close: string };
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const inMenu = !open && 'max-lg:hidden';
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <header className="sticky top-0 z-10 flex max-h-dvh flex-wrap items-center justify-between overflow-y-auto border-b bg-topbar px-4 py-2 backdrop-blur-md lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-start lg:self-start lg:border-r lg:border-b-0 lg:bg-sidebar lg:px-3.5 lg:py-6">
        <div className="lg:px-3 lg:pb-7">{brand}</div>
        <div className="text-xl lg:hidden">
          <IconButton
            icon={open ? 'close' : 'menu'}
            label={open ? menuLabels.close : menuLabels.open}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          />
        </div>
        {/* Choosing a page closes the menu. */}
        <nav className={cn('grid basis-full gap-1 pt-3 lg:basis-auto lg:pt-0', inMenu)} onClick={() => setOpen(false)}>
          {nav}
        </nav>
        <div className={cn('mt-3 grid basis-full gap-2 border-t py-3 lg:mt-auto lg:basis-auto lg:pb-0', inMenu)}>{footer}</div>
      </header>
      <main className="mx-auto w-full max-w-[80rem] min-w-0 px-4 pt-6 pb-12 lg:px-8 lg:pt-8">{children}</main>
    </div>
  );
};

/** Styles its single child, a link. The router marks the current page with aria-current. */
export const NavItem = ({ icon, children }: { icon: IconName; children: ReactElement }) => (
  <Slot.Root className="flex items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-[0.95rem] font-medium text-foreground no-underline outline-none hover:bg-hover focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=page]:border-border aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:shadow-xs aria-[current=page]:[&_svg]:text-primary">
    <Icon name={icon} />
    <Slot.Slottable>{children}</Slot.Slottable>
  </Slot.Root>
);

export const Brand = ({ mark, name }: { mark: string; name: string }) => (
  <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
    <span aria-hidden className="grid size-8 place-items-center rounded-full bg-primary text-base text-primary-foreground">{mark}</span>
    {name}
  </div>
);

export const Avatar = ({ src }: { src: string }) => (
  <img src={src} alt="" referrerPolicy="no-referrer" className="size-8 shrink-0 rounded-full" />
);
