import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const basePath =
  process.env.NEXT_PUBLIC_BASE_PATH ?? "/KBRA_Research_Assistant";
if (basePath && (!basePath.startsWith("/") || basePath.endsWith("/")))
  throw new Error(
    "NEXT_PUBLIC_BASE_PATH must be empty or /repository-name without a trailing slash.",
  );
const git = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" });
const build = spawnSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", "build", "--webpack"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_STATIC_DEMO: "true",
      NEXT_PUBLIC_BASE_PATH: basePath,
      NEXT_PUBLIC_CODE_VERSION:
        process.env.GITHUB_SHA || git.stdout?.trim() || "local-static-build",
    },
  },
);
if (build.status !== 0) process.exit(build.status || 1);
writeFileSync("out/.nojekyll", "");
writeFileSync(
  "out/deployment.json",
  JSON.stringify({ basePath, mode: "browser-demo" }),
);
console.log(
  `GitHub Pages export ready in frontend/out (base path: ${basePath || "/"}).`,
);
