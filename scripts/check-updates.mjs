import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const origin = "https://marvelsnap.com";
const months = "january february march april may june july august september october november december".split(
  " ",
);
const maxBytes = 2 * 1024 * 1024;

// Accept only dated announcement paths. Never fetch arbitrary hrefs or interpolate titles into Markdown.
export function announcements(html) {
  const links = new Map();
  const anchors = html.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["']/gi);
  for (const [, href] of anchors) {
    const path = href.startsWith(origin) ? href.slice(origin.length) : href;
    const match = /^\/(balance-updates?|patch-notes)-([a-z]+)-(\d{1,2})(?:st|nd|rd|th)?-(20\d\d)\/?$/.exec(
      path,
    );
    if (!match) continue;
    const [, category, month, day, year] = match;
    const date = new Date(Date.UTC(Number(year), months.indexOf(month), Number(day)));
    if (date.getUTCMonth() !== months.indexOf(month) || date.getUTCDate() !== Number(day)) continue;
    const url = origin + path.replace(/\/?$/, "/");
    links.set(url, {
      url,
      kind: category === "patch-notes" ? "patch" : "ota",
      date: date.toISOString().slice(0, 10),
    });
  }
  if (!links.size) throw Error("No dated announcements found. Review the official news page structure.");
  return [...links.values()].sort((a, b) => b.date.localeCompare(a.date) || a.url.localeCompare(b.url));
}

async function fetchPage(url) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!response.ok || !/^text\/html\b/i.test(response.headers.get("content-type") ?? "") || !response.body)
    throw Error(`Expected official HTML at ${url}, got HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw Error("Official page exceeded the download limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Hash the article text only. Changing images, layout or related links should not invalidate a review.
export function articleDigest(html) {
  const article = /<article\b[^>]*\bclass=["']c-article(?:\s[^"']*)?["'][^>]*>([\s\S]*?)<\/article>/i.exec(
    html,
  );
  const text = article?.[1]
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) throw Error("Official article body missing");
  return createHash("sha256").update(text).digest("hex");
}

export async function checkUpdates(patches, download = fetchPage) {
  const known = new Map(patches.map((patch) => [patch.notesUrl, patch]));
  const latest = patches
    .map((patch) => patch.releasedAt)
    .sort()
    .at(-1);
  if (!latest || !/^\d{4}-\d{2}-\d{2}$/.test(latest)) throw Error("Missing catalog date");
  const posts = announcements(await download(`${origin}/news/`));
  if (posts.length > 64) throw Error("Unexpected number of announcements");
  const changes = [];
  let checked = 0;
  for (const { date, kind, url } of posts) {
    const patch = known.get(url);
    if (!patch && date < latest) continue;
    if (patch && !patch.notesSha256) continue;
    const digest = articleDigest(await download(url));
    checked++;
    if (patch?.notesSha256 === digest) continue;
    changes.push(
      `- [ ] ${patch ? "Revised" : "New"} ${kind === "ota" ? "balance update" : "patch"} [${date}](${url}) · SHA-256 \`${digest}\``,
    );
  }
  return { discovered: posts.length, checked, changes };
}

async function main(args) {
  if (args.length && (args.length !== 2 || args[0] !== "--output" || !args[1].endsWith(".md")))
    throw Error("Usage: node scripts/check-updates.mjs [--output .catalog/official.md]");
  const output = resolve(args[1] ?? ".catalog/official.md");
  const patches = JSON.parse(
    await readFile(new URL("../packages/cards/src/patches.json", import.meta.url), "utf8"),
  );
  const { discovered, checked, changes } = await checkUpdates(patches);
  const markdown = changes.length ? ["# Official updates to review", "", ...changes, ""].join("\n") : "";
  await mkdir(dirname(output), { recursive: true });
  const temp = `${output}.${process.pid}.tmp`;
  await writeFile(temp, markdown, { flag: "wx" });
  await rename(temp, output);
  console.log(JSON.stringify({ discovered, checked, changes: changes.length, output }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await main(process.argv.slice(2));
