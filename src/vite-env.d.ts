/// <reference types="vite/client" />

/**
 * The site key, substituted into the bundle at build time by the `define` block
 * in vite.config.ts. See the long note there, and BRIEF §8.2.
 *
 * Declared here rather than read through `import.meta.env` because it is not an
 * environment variable and should not look like one: `import.meta.env.VITE_*`
 * is a convention for configuration, and someone would eventually try to set
 * this in a `.env` file that git would then happily commit.
 *
 * Only src/data/siteKey.ts may read it.
 */
declare const __SITE_KEY__: string;
