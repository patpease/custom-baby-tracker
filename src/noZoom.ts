// A home-screen app shouldn't zoom by accident. Three things stop it:
//   - CSS: `touch-action: manipulation` turns off double-tap zoom, and form
//     fields are at least 16px, so iOS doesn't zoom in when one is tapped.
//   - The viewport meta tag asks for no zooming (iOS Safari only half listens).
//   - Here: Safari's pinch gesture events are cancelled, and if the page ever
//     does end up zoomed it's put back to normal size.
// iPhone's own Zoom (Settings → Accessibility → Zoom) still works.
export function noZoom() {
  const cancel = (e: Event) => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, cancel, { passive: false });

  const vv = window.visualViewport;
  const meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  if (!vv || !meta) return;
  const content = meta.content;
  vv.addEventListener('resize', () => {
    if (vv.scale <= 1.01 || document.activeElement?.matches('input, textarea, select')) return;
    // Changing the tag (and back) makes iOS re-apply it, which resets the zoom.
    meta.content = `${content}, minimum-scale=1`;
    requestAnimationFrame(() => (meta.content = content));
  });
}
