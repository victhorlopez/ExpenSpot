import { DropdownMenu } from 'radix-ui';
import { Icon } from './Icon';

export interface SwitcherApp {
  readonly id: string;
  readonly name: string;
  /** One character, shown in a circle. */
  readonly mark: string;
}

const Mark = ({ children }: { children: string }) => (
  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-base font-bold text-primary-foreground">{children}</span>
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
