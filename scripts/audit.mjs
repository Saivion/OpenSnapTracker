import fs from "node:fs";
import path from "node:path";
function audit(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      [
        ".git",
        ".turbo",
        "node_modules",
        "dist",
        "coverage",
        "target",
        "gen",
        "test-results",
        ".wrangler",
      ].includes(item.name)
    )
      continue;
    const file = path.join(dir, item.name);
    if (file === "apps/desktop/src-tauri/icons") continue;
    if (item.isDirectory()) {
      audit(file);
      continue;
    }
    if (
      /\.(png|webp|jpg|avif|ico|icns|gif|jpeg|bmp|psd|tiff|heic|mp4|zip|glb|pdf)$/i.test(file) ||
      (file.endsWith(".svg") && !/^apps\/(docs|desktop)\/public\/mark.svg$/.test(file))
    )
      throw Error("Unreviewed asset " + file);
    if (file.endsWith("package.json") && fs.readFileSync(file, "utf8").includes('"@snap/'))
      throw Error("Private dependency " + file);
  }
}
audit(".");
