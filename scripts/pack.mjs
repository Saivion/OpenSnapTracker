import { readFileSync } from "node:fs";
import { execFileSync as run } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("dist", "packs");
mkdirSync(dir, { recursive: true });
for (const name of readdirSync("packages")) {
  run("pnpm", ["pack", "--pack-destination", dir], {
    cwd: "packages/" + name,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  const file = resolve(
    dir,
    "opensnaptracker-" +
      name +
      "-" +
      JSON.parse(readFileSync("packages/" + name + "/package.json", "utf8")).version +
      ".tgz",
  );
  const entries = run("tar", ["tzf", file]).toString().trim().split("\n");
  for (const required of ["dist/index.js", "dist/index.d.ts", "LICENSE", "README.md"])
    if (!entries.includes("package/" + required)) throw Error("Missing " + required);
  const pkg = run("tar", ["xOzf", file, "package/package.json"]).toString();
  if (pkg.includes("workspace:") || pkg.includes("link:")) throw Error("Local dependency in " + name);
}
