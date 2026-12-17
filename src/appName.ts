// The app's name on the home screen and in the title bar. Set APP_NAME (and
// optionally APP_SHORT_NAME) when building, e.g. APP_NAME="Ava’s Tracker";
// vite.config.ts passes them in. It's in the HTML anyone can load, so leave
// it generic if you'd rather the baby's name stayed behind pairing.
export const APP_NAME: string = import.meta.env.VITE_APP_NAME || 'Baby Tracker';
export const APP_SHORT_NAME: string = import.meta.env.VITE_APP_SHORT_NAME || APP_NAME;
