import assert from "node:assert/strict";
import { test } from "node:test";
import { announcements, articleDigest, checkUpdates } from "./check-updates.mjs";

const origin = "https://marvelsnap.com";
const known = { releasedAt: "2026-12-17", notesUrl: `${origin}/balance-update-december-17-2026/` };
const article = '<article id="post-1" class="c-article post-1"><p>Example 1</p></article>';
const link = (path) => `<a href="${path}">Untrusted link title</a>`;

test("announcements only follow dated official patch and balance links, deduplicated and sorted", () => {
  const valid = "/patch-notes-february-3rd-2027/";
  const paths = [
    known.notesUrl,
    valid,
    valid.slice(0, -1),
    "/patch-notes-february-29-2027/",
    "/patch-notes-unknown-9-2027/",
    "/patch-notes-january-00-2027/",
    "/patch-notes-january-39-2027/",
    `${origin}.example.com${valid}`,
    `${origin}@evil.invalid${valid}`,
    `//evil.invalid${valid}`,
    `https://evil.invalid${valid}`,
    `${valid}?redirect=evil`,
    "/news/",
  ];
  assert.deepEqual(announcements(paths.map(link).join("")), [
    { url: origin + valid, kind: "patch", date: "2027-02-03" },
    { url: known.notesUrl, kind: "ota", date: "2026-12-17" },
  ]);
});

test("a newer post and an unseen same-day patch produce a review checklist without copied text", async () => {
  const archive = [
    "/balance-update-january-01-2027/",
    "/patch-notes-december-17-2026/",
    known.notesUrl,
    "/patch-notes-october-3-2026/",
  ]
    .map(link)
    .join("");
  const calls = [];
  const results = await checkUpdates([known], async (url) => {
    calls.push(url);
    return url.endsWith("/news/") ? archive : article;
  });
  assert.equal(results.discovered, 4);
  assert.equal(results.checked, 2);
  assert.equal(calls.length, 3);
  assert.match(results.changes[0], /New balance update \[2027-01-01\]/);
  assert.match(results.changes[1], /New patch \[2026-12-17\]/);
  assert.doesNotMatch(results.changes.join(""), /Untrusted|Example/);
});

test("reviewed article hashes flag text edits and ignore navigation, artwork and whitespace", async () => {
  const posts = [{ ...known, notesSha256: articleDigest(article) }];
  const compare = (body) =>
    checkUpdates(posts, async (url) => (url.endsWith("/news/") ? link(known.notesUrl) : body));
  const unchanged = await compare(
    '<article class="c-article-sidebar-post">Sidebar</article>' +
      article.replace("Example ", "<img>Example   "),
  );
  assert.deepEqual(unchanged.changes, []);
  const edited = await compare(article.replace("Example 1", "Example 2"));
  assert.match(edited.changes[0], /Revised balance update/);
});

test("an unavailable source or missing article fails the run instead of reporting zero changes", async () => {
  await assert.rejects(
    checkUpdates([known], async () => {
      throw Error("offline");
    }),
    /offline/,
  );
  await assert.rejects(
    checkUpdates([known], async () => "<html>blocked</html>"),
    /No dated/,
  );
  await assert.rejects(
    checkUpdates([known], async () => link("/patch-notes-january-01-2027/")),
    /body missing/,
  );
  await assert.rejects(
    checkUpdates([], async () => ""),
    /Missing catalog/,
  );
});
