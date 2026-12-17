/** A small segmented control: one choice from a few (units, caregivers, girl / boy). */
export function Seg<T extends string>({ id, value, options, onChange, label, wide }: {
  id: string; value: T | null; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; label: string; wide?: boolean;
}) {
  return (
    <div id={id} class={`seg ${wide ? 'seg-wide' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={value === o.value} class={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
