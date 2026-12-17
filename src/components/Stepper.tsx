import { Icon } from '../icons';

/** − 3 + control for small counts (servings, how many dinners). */
export function Stepper({ id, value, min = 0, max = 99, step = 1, onChange, label }: { id: string; value: number; min?: number; max?: number; step?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div class="stepper" role="group" aria-labelledby={`${id}-label`}>
      <button type="button" class="icon-btn" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`Fewer ${label}`}>
        <Icon name="actions/minus" />
      </button>
      <output id={id} aria-live="polite">{value}</output>
      <button type="button" class="icon-btn" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`More ${label}`}>
        <Icon name="actions/plus" />
      </button>
    </div>
  );
}
