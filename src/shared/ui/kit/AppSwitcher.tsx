import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { IconButton } from './components';
import { Icon } from './Icon';
import { cn } from './lib/utils';

export interface SwitcherApp {
  readonly id: string;
  readonly name: string;
  /** One character, shown in a circle. */
  readonly mark: string;
}

const Mark = ({ large, children }: { large?: boolean; children: string }) => (
  <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground', large ? 'size-24 text-5xl' : 'size-8 text-base')}>{children}</span>
);

/** The landing page: a large icon for each app, with its name below. */
export const AppLauncher = <A extends SwitcherApp>({
  suite,
  apps,
  onChoose,
  footer,
}: {
  /** What the apps are called together. */
  suite: string;
  apps: readonly A[];
  onChoose: (app: A) => void;
  /** Account and language. */
  footer: ReactNode;
}) => (
  <main className="grid min-h-dvh grid-rows-[1fr_auto] justify-items-center gap-8 px-4 py-8">
    <div className="grid content-center justify-items-center gap-10">
      <h1 className="text-3xl font-bold tracking-tight">{suite}</h1>
      <div className="flex flex-wrap justify-center gap-6">
        {apps.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onChoose(a)}
            className="grid w-36 cursor-pointer justify-items-center gap-3 rounded-lg p-4 text-lg font-semibold outline-none hover:bg-hover focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Mark large>{a.mark}</Mark>
            {a.name}
          </button>
        ))}
      </div>
    </div>
    <div className="grid w-full max-w-60 gap-2">{footer}</div>
  </main>
);

/** A page of the suite itself, not of one app: narrow, without a menu. */
export const SuitePage = ({ title, back, children }: { title: string; back: { label: string; onClick: () => void }; children: ReactNode }) => (
  <main className="mx-auto grid w-full max-w-xl gap-5 px-4 py-8">
    <div className="flex items-center gap-3">
      <IconButton icon="chevron-left" label={back.label} onClick={back.onClick} />
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
    </div>
    {children}
  </main>
);

/** The name of the open app, as a button that lists the others. */
export const AppSwitcher = <A extends SwitcherApp>({
  suite,
  label,
  apps,
  current,
  onChoose,
}: {
  /** What the apps are called together. */
  suite: string;
  /** Says what the button is for, e.g. "Other apps". */
  label: string;
  apps: readonly A[];
  current: string;
  onChoose: (app: A) => void;
}) => {
  const open = apps.find((a) => a.id === current) ?? apps[0];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        title={label}
        aria-label={`${open.name}, ${label}`}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg text-left outline-none hover:bg-hover focus-visible:ring-[3px] focus-visible:ring-ring/50 pr-2"
      >
        <Mark>{open.mark}</Mark>
        <span className="grid flex-1 leading-tight">
          <span className="text-xs text-muted-foreground">{suite}</span>
          <span className="text-lg leading-tight font-bold tracking-tight">{open.name}</span>
        </span>
        <Icon name="chevron-down" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={8} className="z-50 min-w-56 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
          <DropdownMenu.Label className="px-2 py-1.5 text-xs text-muted-foreground">{label}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={current}>
            {apps.map((a) => (
              <DropdownMenu.RadioItem
                key={a.id}
                value={a.id}
                onSelect={() => onChoose(a)}
                className="flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-2 font-medium outline-none select-none focus:bg-accent focus:text-accent-foreground"
              >
                <Mark>{a.mark}</Mark>
                <span className="flex-1">{a.name}</span>
                <DropdownMenu.ItemIndicator><Icon name="check" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};
