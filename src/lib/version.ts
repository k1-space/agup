// Tags in this repo are "v"-prefixed (see release-it config), so an exact,
// clean release build is one where `git describe` resolves to nothing more
// than that same tag — any suffix (commits-ahead, short SHA, -dirty) means
// the binary doesn't match a released commit 1:1.
export function formatVersion(pkgVersion: string, gitDescribe: string): string {
  if (gitDescribe === `v${pkgVersion}`) return pkgVersion;
  return `${pkgVersion} (${gitDescribe})`;
}
