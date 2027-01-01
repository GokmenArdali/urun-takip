// Mağazaların kategori ağacı: panelde link yapıştırmadan mağaza ve kategori seçebilmek için günde bir okunur.
import { explainFailure, poll, withPage } from './browser.mjs';

export const CATALOG_SITES = {
  Zara: 'https://www.zara.com/tr/tr/',
  'Massimo Dutti': 'https://www.massimodutti.com/tr/',
  'Pull&Bear': 'https://www.pullandbear.com/tr/',
  Bershka: 'https://www.bershka.com/tr/',
  'H&M': 'https://www2.hm.com/tr_tr/kadin.html',
  Lefties: 'https://www.lefties.com/tr/',
  Stradivarius: 'https://www.stradivarius.com/tr/',
  Oysho: 'https://www.oysho.com/tr/',
};

// Mağazaların iç kullanım başlıkları ve ürün olmayan sayfalar
const SKIP_NAMES = /^(divider|seo-|.*-seo$|landing$|special categories$|universos$|colecciones$|massimo dutti world$|hediye kart)/i;
const VIEW_ALL = /^(tümünü|tümü|hepsi|view all)/i;
// Inditex: 6 ve 41 yalnızca başlık (ürün listesi boş), 2 bilgi sayfası, 38/39/59/60 ayraç
const HEADING_TYPES = new Set(['6', '41']);
const SKIP_TYPES = new Set(['2', '38', '39', '59', '60']);

// Sayfa içinde çalışır; ağacı {name, type, url, children} hâline indirir
async function readInditexTree({ byId }) {
  const { iStoreId: store } = window.inditex;
  const q = 'languageId=-43&appId=1';
  const get = async (url) => {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`Kategori servisi HTTP ${res.status}`);
    return res.json();
  };
  const catalog = window.inditex.iCatalogId ?? (await get(`/itxrest/2/catalog/store/${store}?${q}`)).catalogs?.[0]?.id;
  const tree = await get(`/itxrest/2/catalog/store/${store}/${catalog}/category?${q}&typeCatalog=1`);
  const slim = (list) =>
    (list ?? []).map((c) => {
      const children = slim(c.subcategories);
      // Lefties adres vermiyor; numarayla kurulan adresi site kendi doğru adresine yönlendiriyor
      const url = c.categoryUrl || (byId && !children.length ? `kategori-c${c.id}.html` : null);
      return { name: c.name, type: String(c.type), url, children };
    });
  return slim(tree.categories);
}

async function readZaraTree() {
  const res = await fetch('/tr/tr/categories?ajax=true', { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Kategori servisi HTTP ${res.status}`);
  const slim = (list) =>
    (list ?? [])
      .filter((c) => !c.seo?.isHiddenInMenu && !/divider/i.test(`${c.layout} ${c.name}`))
      .map((c) => ({
        name: c.name,
        // Aynı adresi paylaşan kategoriler v1 numarasıyla ayrılıyor
        url: c.layout === 'products-category-view' && c.seo?.keyword ? `${c.seo.keyword}-l${c.seo.seoCategoryId}.html?v1=${c.id}` : null,
        children: slim(c.subcategories),
      }));
  return slim((await res.json()).categories);
}

// Menü, her H&M sayfasının Next.js verisinde. Üst başlıklar vitrin sayfası olabildiği için adresleri alınmaz
function readHmTree() {
  const data = JSON.parse(document.getElementById('__NEXT_DATA__').textContent);
  const slim = (list) =>
    (list ?? [])
      .filter((c) => !c.inActive && !c.skipMenu && !c.hideWebNav)
      .map((c) => {
        const children = slim(c.children);
        const list = !children.length && /^\/tr_tr\/[^/]+\/.+\.html$/.test(c.href ?? '');
        return { name: c.nodeName, url: list ? c.href.slice('/tr_tr/'.length) : null, children };
      });
  return slim(data.props.pageProps.headerData.menuItems);
}

export function cleanName(raw) {
  let s = String(raw ?? '')
    .replace(/\u0307/g, '') // "Tri̇ko": fazladan nokta
    .replace(/\{\{[^}]*\}\}(['’]\p{L}+)?\s*(varan\s*)?/giu, '') // doldurulmamış şablon: "{{oran}}'YE VARAN İNDİRİM"
    .replace(/\s+/g, ' ')
    .trim();
  if (/ı/.test(s) && !/[a-zçğöşü]/.test(s)) s = s.replace(/ı/g, 'I'); // "KADıN"
  return s;
}

// Panelde gösterilecek ağaç: {n: ad, u: adres (ürün listesi varsa), c: alt kategoriler}
export function simplifyTree(list, { suffix = '' } = {}) {
  const walk = (nodes) => {
    const out = [];
    for (const node of nodes) {
      if (SKIP_TYPES.has(node.type)) continue;
      const name = cleanName(node.name);
      if (!/\p{L}|\d/u.test(name)) continue;
      if (SKIP_NAMES.test(name)) continue;
      let url = node.url && !HEADING_TYPES.has(node.type) ? node.url + suffix : null;
      let children = walk(node.children ?? []);
      // "Tümünü gör" satırı ayrı kategori değil, üst kategorinin kendisi
      const all = children.find((c) => VIEW_ALL.test(c.n) && c.u && !c.c);
      if (all) {
        url = all.u;
        children = children.filter((c) => c !== all);
      }
      if (url) children = children.filter((c) => c.u !== url || c.c);
      if (!url && !children.length) continue;
      // Zara'da iki "KIZ ÇOCUK" var; ikincisi küçük yaş grubu
      const label = out.some((c) => c.n === name) && /bebek/.test(url ?? '') ? `${name} (küçük yaş)` : name;
      if (out.some((c) => c.n === label && c.u === (url ?? undefined))) continue;
      // Sayfada aynı listeyi açan kardeşlerden ilki yeter
      if (url && !children.length && out.some((c) => c.u === url)) continue;
      out.push({ n: label, ...(url ? { u: url } : {}), ...(children.length ? { c: children } : {}) });
    }
    return out;
  };
  return walk(list);
}

export const countLinks = (tree) => tree.reduce((n, c) => n + (c.u ? 1 : 0) + countLinks(c.c ?? []), 0);

export async function readCatalog(site, { browser }) {
  const base = CATALOG_SITES[site];
  const kind = site === 'Zara' ? 'zara' : site === 'H&M' ? 'hm' : 'inditex';
  return withPage(browser, base, async (page) => {
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const ready = await poll(() => page.evaluate((k) => (k === 'zara' ? !!window.zara : k === 'hm' ? !!document.getElementById('__NEXT_DATA__') : !!window.inditex?.iStoreId), kind));
    if (!ready) throw new Error(await explainFailure(page, 'Kategori listesi okunamadı'));
    const raw = await page.evaluate({ zara: readZaraTree, hm: readHmTree, inditex: readInditexTree }[kind], { byId: site === 'Lefties' });
    const tree = simplifyTree(raw, { suffix: site === 'Bershka' ? '.html' : '' });
    if (countLinks(tree) < 10) throw new Error('Kategori listesi beklenenden kısa geldi');
    return { site, base: kind === 'hm' ? 'https://www2.hm.com/tr_tr/' : base, tree };
  });
}
