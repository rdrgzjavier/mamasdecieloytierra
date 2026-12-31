import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const indexed = [
  "index.html",
  "el-programa/index.html",
  "colabora/index.html",
  "sobre-mi/index.html",
  "contacto/index.html",
];
const noindex = [
  "blog/index.html",
  "aviso-legal/index.html",
  "politica-privacidad/index.html",
];
const all = [...indexed, ...noindex];
const problems = [];
const canonicalOrigin = "https://www.mamasdecieloytierra.com";

function count(text, pattern) {
  return (text.match(pattern) || []).length;
}

for (const file of all) {
  const html = await readFile(join(root, file), "utf8");
  const checks = [
    ["title", /<title>/g],
    ["description", /<meta name="description"/g],
    ["robots", /<meta name="robots"/g],
    ["canonical", /<link rel="canonical"/g],
    ["Open Graph title", /<meta property="og:title"/g],
    ["Open Graph description", /<meta property="og:description"/g],
    ["Open Graph image", /<meta property="og:image"/g],
    ["JSON-LD", /<script type="application\/ld\+json">/g],
  ];
  for (const [label, pattern] of checks) {
    if (count(html, pattern) !== 1) problems.push(`${file}: expected one ${label}`);
  }
  const json = html.match(
    /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/,
  );
  if (json) {
    try {
      JSON.parse(json[1]);
    } catch {
      problems.push(`${file}: invalid JSON-LD`);
    }
  }
  const suffix = file === "index.html" ? "/" : `/${file.replace("index.html", "")}`;
  const expectedUrl = `${canonicalOrigin}${suffix}`;
  if (!html.includes(`<link rel="canonical" href="${expectedUrl}">`)) {
    problems.push(`${file}: canonical must match ${expectedUrl}`);
  }
  if (!html.includes(`<meta property="og:url" content="${expectedUrl}">`)) {
    problems.push(`${file}: og:url must match ${expectedUrl}`);
  }
  if (/https:\/\/www\.mamasdecieloytierra\.com\/colabora(?=["#<)\s])/.test(html)) {
    problems.push(`${file}: non-canonical Colabora URL`);
  }
  if (indexed.includes(file) && html.includes('content="noindex')) {
    problems.push(`${file}: indexable page marked noindex`);
  }
  if (noindex.includes(file) && !html.includes('content="noindex, follow"')) {
    problems.push(`${file}: noindex page must use noindex, follow`);
  }
}

const sitemap = await readFile(join(root, "sitemap.xml"), "utf8");
if (sitemap.includes(`<loc>${canonicalOrigin}/colabora</loc>`)) {
  problems.push("sitemap.xml: non-canonical Colabora URL");
}
for (const file of indexed) {
  const suffix = file === "index.html" ? "/" : `/${file.replace("index.html", "")}`;
  if (!sitemap.includes(`<loc>https://www.mamasdecieloytierra.com${suffix}</loc>`)) {
    problems.push(`sitemap.xml: missing ${suffix}`);
  }
}
for (const file of noindex) {
  const suffix = `/${file.replace("index.html", "")}`;
  if (sitemap.includes(`<loc>https://www.mamasdecieloytierra.com${suffix}</loc>`)) {
    problems.push(`sitemap.xml: noindex URL included ${suffix}`);
  }
}

const robots = await readFile(join(root, "robots.txt"), "utf8");
if (!robots.includes("Sitemap: https://www.mamasdecieloytierra.com/sitemap.xml")) {
  problems.push("robots.txt: missing sitemap URL");
}

for (const file of ["llms.txt", "llms-full.txt"]) {
  const content = await readFile(join(root, file), "utf8");
  if (!content.includes(`${canonicalOrigin}/colabora/`)) {
    problems.push(`${file}: canonical Colabora URL missing`);
  }
  if (!content.includes("# Mamás de Cielo y Tierra")) {
    problems.push(`${file}: missing project heading`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

console.log(`SEO check passed for ${all.length} pages.`);
