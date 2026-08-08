import type { WallEntry } from './types';

/**
 * `import.meta.env.BASE_URL` is Vite's own answer to "what does the site's
 * root URL look like right now" — "/" in dev, "/post-office/" once deployed
 * (see vite.config.ts). Building the URL from it means this code never has
 * to know or care which one it's running under.
 */
const WALL_URL = `${import.meta.env.BASE_URL}wall.json`;

/**
 * Fetches the published wall. This is plain data-fetching with no opinion
 * about dates, states, or what anything means — it hands back exactly what
 * public/wall.json contains, nothing more.
 */
export async function fetchWall(): Promise<WallEntry[]> {
  const response = await fetch(WALL_URL);
  if (!response.ok) {
    throw new Error(`Failed to load wall.json: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<WallEntry[]>;
}
