// Puts the latest Medium articles between the two markers in README.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FEED = 'https://medium.com/feed/@shahadathhs';
const LIMIT = 4;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (text) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    name
      ? (ENTITIES[name] ?? all)
      : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)),
  );

const field = (item, tag) => {
  const found = item.match(
    new RegExp(`<${tag}>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))</${tag}>`),
  );
  return found?.[1] ?? decode(found?.[2] ?? '');
};

/** Titles come from outside, so nothing in them may act as Markdown or HTML. */
const plain = (text) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\`*_[\]<>&~|@#]/g, (c) => `&#${c.charCodeAt(0)};`);

export function articleList(xml) {
  const lines = (xml.match(/<item>[\s\S]*?<\/item>/g) ?? [])
    .map((item) => {
      const link = field(item, 'link').split('?')[0];
      const title = plain(field(item, 'title'));
      return /^https:\/\/[\w.-]+\/[\w@/.%-]+$/.test(link) && title
        ? `- [${title}](${link})`
        : '';
    })
    .filter(Boolean)
    .slice(0, LIMIT);
  // Never replace a good list with an empty one.
  if (!lines.length) throw new Error('No articles found in the feed');
  return lines.join('\n');
}

export function putInReadme(readme, list) {
  const next = /(<!-- articles:start -->)[\s\S]*(<!-- articles:end -->)/;
  if (!next.test(readme)) throw new Error('Article markers are missing');
  return readme.replace(next, (_, start, end) => `${start}\n${list}\n${end}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const response = await fetch(FEED, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Medium answered ${response.status}`);
  const file = new URL('../README.md', import.meta.url);
  const readme = readFileSync(file, 'utf8');
  writeFileSync(file, putInReadme(readme, articleList(await response.text())));
}
