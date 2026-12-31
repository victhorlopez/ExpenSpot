import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Input } from './shadcn/input';
import { cn } from './lib/utils';
import { searchOptions, type SearchOption } from './search';

const MAX_SHOWN = 50;

/** A choice out of many: typing searches, and nothing is listed until then. */
export const SearchSelect = ({
  label,
  placeholder,
  value,
  selectedLabel,
  onChange,
  options,
  noMatch,
  mustChoose,
}: {
  label: string;
  placeholder?: string;
  /** '' when nothing is chosen. */
  value: string;
  /** Shown for the value; also while the options are still loading. */
  selectedLabel: string;
  onChange: (value: string) => void;
  options: readonly SearchOption[];
  /** Shown when the search finds nothing. */
  noMatch: string;
  /** Why a form cannot be sent with text typed but nothing chosen. */
  mustChoose: string;
}) => {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** What is being typed; null once something is chosen. */
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = query?.trim() ?? '';
  const shown = useMemo(() => (typed ? searchOptions(options, typed).slice(0, MAX_SHOWN) : []), [options, typed]);
  const showList = open && !!typed;

  useEffect(() => input.current?.setCustomValidity(typed ? mustChoose : ''), [typed, mustChoose]);
  useEffect(() => {
    if (showList) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, showList]);

  const choose = (o: SearchOption) => {
    setQuery(null);
    setOpen(false);
    onChange(o.value);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!showList) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (shown.length) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // choose, not send the form
      if (shown[active]) choose(shown[active]);
    } else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="relative min-w-0">
      <label className="grid gap-1 text-sm text-muted-foreground">
        {label}
        <Input
          ref={input}
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showList && shown.length ? `${id}-${active}` : undefined}
          autoComplete="off"
          className="h-10 w-full rounded-full bg-card px-4 text-foreground dark:bg-card"
          placeholder={placeholder}
          value={query ?? selectedLabel}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            if (value) onChange('');
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </label>
      {showList && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-md"
          // Keeps the focus in the field, so a click is not lost when the list closes.
          onMouseDown={(e) => e.preventDefault()}
        >
          {shown.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              className={cn('flex cursor-pointer items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm', i === active && 'bg-accent text-accent-foreground')}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(o)}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{o.label}</span>
              {o.hint && <span className="shrink-0 text-xs text-muted-foreground">{o.hint}</span>}
            </li>
          ))}
          {!shown.length && <li className="px-3 py-2 text-sm text-muted-foreground">{noMatch}</li>}
        </ul>
      )}
    </div>
  );
};
