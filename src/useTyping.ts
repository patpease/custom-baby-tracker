import { useEffect, useState } from 'preact/hooks';

const isTextField = (el: EventTarget | null) =>
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement ||
  (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes(el.type));

/** True while a text box has focus (the on-screen keyboard is up on a phone). */
export function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const on = (e: FocusEvent) => isTextField(e.target) && setTyping(true);
    // Focus can hop between fields; only drop the flag if nothing text-like is focused next.
    const off = () => setTimeout(() => setTyping(isTextField(document.activeElement)), 50);
    document.addEventListener('focusin', on);
    document.addEventListener('focusout', off);
    return () => {
      document.removeEventListener('focusin', on);
      document.removeEventListener('focusout', off);
    };
  }, []);
  return typing;
}
