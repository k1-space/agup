import { isAbsolute, join } from "path";

// The XDG cache home of the tree a sync writes for. A redirected (--out) run
// stays self-contained: it never points owned settings at the real cache.
// Otherwise XDG_CACHE_HOME wins when valid; the XDG spec defines unset, empty
// and relative values as "use $HOME/.cache".
export function resolveCacheHome(
  homeDir: string,
  outRoot: string | undefined,
): string {
  const fallback = join(homeDir, ".cache");
  if (outRoot !== undefined) return fallback;
  const xdg = process.env["XDG_CACHE_HOME"];
  return xdg && isAbsolute(xdg) ? xdg : fallback;
}
