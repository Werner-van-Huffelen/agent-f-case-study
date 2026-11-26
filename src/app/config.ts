// The customer shown when the address names none. The demo runs on this one; `?customer=<id>` switches.
// `VITE_CUSTOMER` changes it for a build.
export const DEFAULT_CUSTOMER: string = import.meta.env?.VITE_CUSTOMER ?? 'nordlicht'; // check-allow: the demo's default customer
