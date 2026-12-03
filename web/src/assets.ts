/**
 * Files in `web/public` are served next to the bundle: `/ui/<version>/entry.js` in production
 * (behind the AddonService as `/addons/<name>/ui/...`), `/src/assets.ts` in the Vite preview.
 * Both sit two levels below the folder that holds the public files.
 */
const base = (import.meta.url.split(/[?#]/)[0] ?? '').replace(/[^/]+\/[^/]+$/, '');

export const assetUrl = (path: string): string => `${base}${path}`;
