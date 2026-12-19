import { useEffect, useState } from 'preact/hooks';
import { Art } from '../icons';

/**
 * A short burst of stars, hearts, the theme's treat (Ellie's peanuts) and maple leaves when a milestone is
 * reached. Skipped entirely under Reduce Motion. Fire by changing `trigger`.
 */
const PIECES = ['celebrate/star', 'celebrate/heart', 'celebrate/treat', 'celebrate/leaf'];

export function Celebrate({ trigger }: { trigger: number }) {
  const [bits, setBits] = useState<{ id: number; e: string; x: number; d: number }[]>([]);
  useEffect(() => {
    if (!trigger) return;
    try {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    } catch {
      /* no matchMedia: still fine to celebrate */
    }
    setBits(Array.from({ length: 16 }, (_, i) => ({ id: trigger * 100 + i, e: PIECES[i % PIECES.length], x: 4 + Math.random() * 92, d: Math.random() * 0.25 })));
    const t = setTimeout(() => setBits([]), 1400);
    return () => clearTimeout(t);
  }, [trigger]);
  if (!bits.length) return null;
  return (
    <div class="celebrate" aria-hidden="true">
      {bits.map((b) => (
        <span key={b.id} style={{ left: `${b.x}%`, animationDelay: `${b.d}s` }}><Art name={b.e} /></span>
      ))}
    </div>
  );
}
