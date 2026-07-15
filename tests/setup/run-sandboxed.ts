import { mkdtempSync, rmSync } from "fs";
import { homedir, tmpdir } from "os";
import { join } from "path";
import { spawnSync } from "child_process";

// bun's homedir() is resolved once at process bootstrap and ignores later
// mutations to process.env within the same process (verified empirically —
// a preload script setting process.env.HOME has no effect on homedir()).
// The only way to redirect it is to set HOME before the bun process that
// runs the tests starts, so this wrapper spawns that process itself.
const sandboxHome = mkdtempSync(join(tmpdir(), "agup-test-home-"));

const result = spawnSync(process.execPath, ["test", "tests/"], {
  stdio: "inherit",
  env: {
    ...process.env,
    HOME: sandboxHome,
    AGUP_REAL_HOME_FOR_TEST_ASSERTION: homedir(),
  },
});

rmSync(sandboxHome, { recursive: true, force: true });

if (result.error) throw result.error;
process.exit(result.status ?? 1);
