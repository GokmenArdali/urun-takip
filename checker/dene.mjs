// Linkleri tek tek dener: ürün ve kategori linkleri, istersen --magaza ile Zara mağaza stoğu.
//   node checker/dene.mjs [--magaza] <link> [<link> ...]
// GitHub'da "Deneme" iş akışı .github/deneme.txt içindeki linkleri bununla okur.
import { createBrowser } from './browser.mjs';
import { CATALOG_SITES, countLinks, readCatalog } from './catalog.mjs';
import { readCategory } from './category.mjs';
import { adapterFor, checkProduct } from './sites/index.mjs';

const args = process.argv.slice(2);
const storeStock = args.includes('--magaza');
const isCategory = (url) => /-[nc]\d+(\.html)?$|zara\.com.*-l\d+\.html$/.test(new URL(url).origin + new URL(url).pathname);
const browser = createBrowser();

async function describeCategory(url) {
  const d = await readCategory(url, { browser });
  const top = d.items.slice(0, 3).map((i) => `${i.price}>${i.futurePrice ?? i.price} ${i.title} (${i.color}) ${i.image?.split('/').pop().split('?')[0]}`);
  const count = (key) => d.items.filter((i) => i[key]).length;
  return [
    `[${d.site}] ${d.title}: ${d.total} ürün, ${d.items.length} satır, açıklanmış indirim ${count('futurePrice')}, eski fiyat ${count('oldPrice')}, resim ${count('image')}, başlangıç ${d.saleAt ?? '-'}`,
    ...top,
  ];
}

// Mağazanın ana sayfa linki: kategori ağacı
const catalogSite = (url) => Object.keys(CATALOG_SITES).find((site) => CATALOG_SITES[site] === url);
async function describeCatalog(url) {
  const d = await readCatalog(catalogSite(url), { browser });
  return [
    `[${d.site}] kategori ağacı: ${countLinks(d.tree)} kategori, ${(JSON.stringify(d).length / 1024).toFixed(0)} KB`,
    ...d.tree.slice(0, 6).map((c) => `${c.n}: ${(c.c ?? []).slice(0, 8).map((x) => `${x.n}${x.c ? `(${x.c.length})` : ''}`).join(', ')}`),
  ];
}

async function describeProduct(url) {
  const d = await checkProduct(url, { browser, storeStock });
  const lines = [
    `[${adapterFor(url).name}] ${d.title}${d.color ? ` (${d.color})` : ''}`,
    `${d.price} TL${d.listPrice ? ` (önce ${d.listPrice})` : ''} | ${d.sizes.map((s) => `${s.name}${s.available ? '+' : '-'}`).join(' ')}`,
    `resim: ${d.image?.slice(0, 120) ?? 'YOK'}`,
  ];
  if (d.colors) lines.push(`renkler: ${d.colors.map((c) => `${c.current ? '*' : ''}${c.name}`).join(', ')}`);
  if (d.stores) lines.push(`mağazalar: ${d.stores.map((s) => `${s.name} [${s.sizes.map((z) => z.name)}]`).join(', ') || 'yok'}`);
  return lines;
}

let failed = false;
for (const url of args.filter((a) => !a.startsWith('--'))) {
  const started = Date.now();
  let lines;
  try {
    lines = await (catalogSite(url) ? describeCatalog(url) : isCategory(url) ? describeCategory(url) : describeProduct(url));
  } catch (e) {
    failed = true;
    lines = [`HATA: ${String(e.message).split('\n')[0]}`, url];
  }
  lines.push(`${((Date.now() - started) / 1000).toFixed(1)} sn`);
  // GitHub'da sonuç çalıştırma sayfasında not olarak da görünür
  console.log(process.env.CI ? `::${lines[0].startsWith('HATA') ? 'error' : 'notice'}::${lines.join('%0A')}` : lines.join('\n   '));
}
await browser.close();
if (failed) process.exitCode = 1;
