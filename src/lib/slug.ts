export function pathToSlug(absPath: string): string {
  return absPath.replace(/[/.]/g, "-");
}
