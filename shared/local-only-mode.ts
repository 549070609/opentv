// Frontend local-only switch. Replaced at build time via Vite `define` (__OPENTV_LOCAL_ONLY__).
declare const __OPENTV_LOCAL_ONLY__: boolean | undefined;
export const LOCAL_ONLY: boolean = typeof __OPENTV_LOCAL_ONLY__ !== 'undefined' ? __OPENTV_LOCAL_ONLY__ === true : false;
