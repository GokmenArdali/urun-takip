// Kategori okuyucu: bir kategori linkindeki tüm ürünleri fiyat, indirimli fiyat, yaklaşan indirim fiyatı ve
// stoktaki bedenlerle listeler. Sıralama panelde yapılır. Her renk ayrı satırdır, çünkü fiyat renge göre değişebiliyor.
import { explainFailure, poll, withPage } from './browser.mjs';
import { INDITEX_BRANDS } from './sites/inditex.mjs';
import { productType } from './types.mjs';

const MAX_PRODUCTS = 2400;
// Veritabanı tek kayıtta 2 MB kabul ediyor; çok büyük kategorilerde en ucuz satırlar tutulur
const MAX_ITEMS = 4000;
// H&M sayfa başına 36 ürün veriyor
const HM_MAX_PAGES = 40;
const isZara = (host) => /(^|\.)zara\.com$/.test(host);
const isHm = (host) => /(^|\.)hm\.com$/.test(host);

export const brandOf = (host) =>
  isZara(host) ? 'Zara' : isHm(host) ? 'H&M' : Object.entries(INDITEX_BRANDS).find(([domain]) => host === domain || host.endsWith(`.${domain}`))?.[1];

// Sayfa içinde çalışır. Kategori ağacından linkin numarasını bulur, ürünleri parça parça çeker, sade satırlara çevirir.
async function readInditexInPage({ path, maxProducts }) {
  const { iStoreId: store } = window.inditex;
  const q = 'languageId=-43&appId=1';
  const get = async (url) => {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`Kategori servisi HTTP ${res.status}`);
    return res.json();
  };

  // Massimo Dutti katalog numarasını sayfaya yazmıyor, mağaza bilgisinden alınır
  const catalog = window.inditex.iCatalogId ?? (await get(`/itxrest/2/catalog/store/${store}?${q}`)).catalogs?.[0]?.id;
  const tree = await get(`/itxrest/2/catalog/store/${store}/${catalog}/category?${q}&typeCatalog=1`);
  const all = [];
  (function walk(list) {
    for (const c of list ?? []) {
      all.push(c);
      walk(c.subcategories);
    }
  })(tree.categories);
  const nodeId = path.match(/-n(\d+)(?:\.html)?$/)?.[1];
  const oldId = path.match(/-c(\d+)(?:\.html)?$/)?.[1];
  const category = nodeId
    ? all.find((c) => c.categoryUrl?.endsWith(`-n${nodeId}`))
    : all.find((c) => String(c.id) === oldId || (c.oldIds ?? []).map(String).includes(oldId));
  if (!category) return { notFound: true };

  const base = `/itxrest/3/catalog/store/${store}/${catalog}`;
  const list = await get(`${base}/category/${category.viewCategoryId || category.id}/product?${q}&showProducts=false`);
  const ids = [...new Set(list.productIds ?? [])];

  // Site de ürünleri 12'şer istiyor. _ parametresi önbelleği atlar: önbellekteki cevaplarda açıklanmış indirim
  // fiyatı (futurePrice) eksik olabiliyor, aynı istek birkaç saniye sonra doğru geliyor.
  const chunks = Array.from({ length: Math.ceil(Math.min(ids.length, maxProducts) / 12) }, (_, i) =>
    ids.slice(i * 12, Math.min((i + 1) * 12, maxProducts)),
  );
  let stamp = Date.now();
  const load = async (indexes) => {
    let next = 0;
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        while (next < indexes.length) {
          const i = indexes[next++];
          const { products = [] } = await get(`${base}/productsArray?${q}&productIds=${chunks[i].join('%2C')}&_=${stamp++}`);
          if (!loaded[i] || hasFuture(products)) loaded[i] = products;
        }
      }),
    );
  };
  const loaded = [];
  const hasFuture = (products) => JSON.stringify(products).includes('"futurePrice":{');
  await load([...chunks.keys()]);
  for (let round = 0; round < 4; round++) {
    const missing = [...chunks.keys()].filter((i) => !hasFuture(loaded[i]));
    if (!missing.length) break;
    await new Promise((r) => setTimeout(r, 1200));
    // Hiçbirinde yoksa büyük ihtimalle indirim açıklanmamıştır; sadece birkaç grupla yoklanır
    await load(missing.length === chunks.length ? missing.slice(0, 2) : missing);
  }

  const items = [];
  for (const products of loaded) {
    for (const p of products) {
      const source = p.detail?.colors?.length ? p : p.bundleProductSummaries?.find((b) => b.detail?.colors?.length);
      for (const color of source?.detail.colors ?? []) {
        // Aynı ailedeki başka modellerin bedenleri karışabiliyor; parça numarası bu rengin olanlar alınır
        const ref = color.reference?.replace(/^C/, '').replace(/-.*$/, '');
        const own = (color.sizes ?? []).filter((s) => ref && s.partnumber?.startsWith(ref));
        const sizes = (own.length ? own : (color.sizes ?? [])).filter((s) => Number(s.price) > 0);
        if (!sizes.length) continue;
        const cents = (values) => values.map(Number).filter((n) => n > 0);
        const lowest = (values) => (cents(values).length ? Math.min(...cents(values)) / 100 : null);
        const old = cents(sizes.map((s) => s.oldPrice));
        const media = source.detail.xmedia?.find((x) => x.path?.split('/').pop() === String(color.id));
        // Sitenin listede kullandığı resim; yoksa kumaş deseni (r) olmayan ilk resim
        const photos = (media?.xmediaItems ?? []).flatMap((x) => x.medias ?? []).filter((m) => m.extraInfo?.deliveryUrl);
        const places = (media?.xmediaLocations ?? []).flatMap((x) => x.locations ?? []);
        const listed = [1, 0].map((n) => places.find((l) => l.location === n)?.mediaLocations?.[0]).filter(Boolean);
        const photo =
          listed.map((id) => photos.find((m) => m.idMedia === id)).find((m) => m && !/^r\d*$/.test(m.extraInfo.originalName)) ??
          photos.find((m) => !/^r\d*$/.test(m.extraInfo.originalName)) ??
          photos[0];
        items.push({
          id: color.catentryId ?? `${p.id}-${color.id}`,
          title: p.name ?? source.name,
          color: color.name,
          colorId: color.id,
          slug: p.productUrl,
          image: photo?.extraInfo.deliveryUrl ?? null,
          price: lowest(sizes.map((s) => s.price)),
          oldPrice: old.length ? Math.max(...old) / 100 : null,
          futurePrice: lowest(sizes.map((s) => s.futurePrice?.price)),
          sizes: [...new Set(sizes.filter((s) => s.visibilityValue === 'SHOW').map((s) => s.name))],
        });
      }
    }
  }
  // Ürünlerin altındaki "01/01 SAAT 20:00" etiketi
  let label = null;
  for (let i = 0; i < 4 && !label && items.some((item) => item.futurePrice); i++) {
    const html = await fetch(`${location.pathname}?_=${stamp++}`).then((res) => res.text(), () => '');
    label = html.match(/(\d{2}\/\d{2})\s*SAAT\s*(\d{2}[:.]\d{2})/i);
  }
  return { name: category.name, total: ids.length, limited: ids.length > maxProducts ? maxProducts : null, saleAt: label ? `${label[1]} ${label[2].replace('.', ':')}` : null, items };
}

async function readZaraInPage({ zaraId, maxItems }) {
  const id = zaraId || window.zara.viewPayload.category.id;
  const res = await fetch(`/tr/tr/category/${id}/products?ajax=true`, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Kategori servisi HTTP ${res.status}`);
  const data = await res.json();
  // Bedenler ürünlerde değil, sayfanın filtre servisinde: beden → o bedeni olan ürünler
  const sizesOf = new Map();
  const filters = await fetch(`/tr/tr/category/${id}/filters?ajax=true`, { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  for (const size of filters?.filters?.find((f) => f.id === 'size')?.value ?? []) {
    for (const entry of size.catentries ?? []) {
      if (!sizesOf.has(entry)) sizesOf.set(entry, []);
      sizesOf.get(entry).push(size.value);
    }
  }
  let saleAt = null;
  const products = (data.productGroups ?? [])
    .flatMap((g) => g.elements ?? [])
    .flatMap((e) => e.commercialComponents ?? [])
    .filter((c) => c.price > 0 && c.seo?.seoProductId);
  const items = new Map();
  for (const p of products) {
    for (const color of p.detail?.colors ?? []) {
      const price = color.price ?? p.price;
      const old = color.oldPrice ?? p.oldPrice;
      const future = color.futurePrice ?? p.futurePrice;
      const productId = color.productId ?? p.id;
      if (items.has(productId) || items.size >= maxItems * 2) continue;
      // "01/01 - 20:00"
      const starts = future?.description?.match(/(\d{2}\/\d{2})\D+(\d{2}:\d{2})/);
      if (starts) saleAt ??= `${starts[1]} ${starts[2]}`;
      items.set(productId, {
        id: productId,
        title: p.name,
        family: `${p.kind === 'Fragance' ? 'FRAGRANCE ' : ''}${p.familyName ?? ''}`,
        color: color.name,
        slug: `${p.seo.keyword}-p${p.seo.seoProductId}`,
        image: color.xmedia?.[0]?.url?.replace('{width}', '560') ?? null,
        price: price / 100,
        oldPrice: old > price ? old / 100 : null,
        futurePrice: future?.price > 0 ? future.price / 100 : null,
        // Filtrede olmayan ürünlerin (çanta, parfüm, bazı ayakkabılar) bedeni bilinmiyor
        sizes: sizesOf.get(productId) ?? null,
        soldOut: /out_of_stock/.test(color.availability ?? p.availability ?? ''),
      });
    }
  }
  return { name: document.title.replace(/\s*\|.*$/, ''), total: products.length, saleAt, items: [...items.values()] };
}

// H&M: her liste sayfasının HTML'indeki Next.js verisinde fiyatlar ve stoktaki bedenler hazır
async function readHmInPage({ maxPages }) {
  const parse = (text) => JSON.parse(text).props?.pageProps?.plpProps;
  const first = parse(document.getElementById('__NEXT_DATA__').textContent);
  const listing = (plp) => plp?.productListingSectionProps?.productListingData;
  if (!listing(first)) return { notFound: true };
  const { totalHits, pagination } = listing(first);
  const pages = [listing(first)];
  const last = Math.min(pagination?.totalPages ?? 1, maxPages);
  let next = 2;
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      while (next <= last) {
        const n = next++;
        const res = await fetch(`${location.pathname}?page=${n}`);
        if (!res.ok) throw new Error(`Kategori sayfası HTTP ${res.status}`);
        const html = await res.text();
        pages[n - 1] = listing(parse(html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]));
      }
    }),
  );
  const items = pages.flatMap((page) => page?.hits ?? []).map((h) => {
    const prices = (h.prices ?? []).map((p) => p.price).filter((p) => p > 0);
    const white = h.prices?.find((p) => p.priceType === 'whitePrice')?.price ?? null;
    return {
      id: h.articleCode,
      title: h.title,
      color: h.productColor?.colorName ?? '',
      slug: h.pdpUrl,
      image: h.imageProductSrc ?? h.imageModelSrc ?? null,
      price: Math.min(...prices),
      oldPrice: white,
      futurePrice: null,
      sizes: h.sizes ? h.sizes.filter((s) => s.stock > 0).map((s) => s.name) : null,
    };
  });
  return { name: first.heading || document.title.replace(/\s*[|-]\s*H&M.*$/i, ''), total: totalHits, limited: pagination?.totalPages > maxPages ? pages.length * 36 : null, saleAt: null, items };
}

// Takibe alınınca doğru rengi açan ürün linki
export function productLink(host, item) {
  const origin = `https://${host}`;
  if (isHm(host)) return `${origin}${item.slug}`;
  if (isZara(host)) return `${origin}/tr/tr/${item.slug}.html?v1=${item.id}`;
  if (/(^|\.)(bershka|lefties)\.com$/.test(host)) {
    return `${origin}/tr/${item.slug.replace(/-l\d+$/, '')}-c0p${item.id}.html?colorId=${item.colorId}`;
  }
  const colorParam = /(^|\.)pullandbear\.com$/.test(host) ? 'cS' : 'colorId';
  return `${origin}/tr/${item.slug}?${colorParam}=${item.colorId}&pelement=${item.id}`;
}

export async function readCategory(url, { browser }) {
  const { hostname, pathname, searchParams } = new URL(url);
  const site = brandOf(hostname);
  if (!site) throw new Error('Bu sitede kategori sıralama desteklenmiyor');

  return withPage(browser, url, async (page) => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const kind = isZara(hostname) ? 'zara' : isHm(hostname) ? 'hm' : 'inditex';
    const ready = await poll(() =>
      page.evaluate(
        (k) => (k === 'zara' ? !!window.zara?.viewPayload?.category?.id : k === 'hm' ? !!document.getElementById('__NEXT_DATA__') : !!window.inditex?.iStoreId),
        kind,
      ),
    );
    if (!ready) throw new Error(await explainFailure(page, 'Kategori sayfası okunamadı'));

    const args = { path: decodeURI(pathname).replace(/\/$/, ''), maxProducts: MAX_PRODUCTS, maxItems: MAX_ITEMS, maxPages: HM_MAX_PAGES, zaraId: searchParams.get('v1') };
    const read = { zara: readZaraInPage, hm: readHmInPage, inditex: readInditexInPage }[kind];
    const data = await page.evaluate(read, args);
    if (data.notFound) throw new Error('Kategori bulunamadı, sitedeki güncel linki yapıştır');
    if (!data.items.length) throw new Error('Bu kategoride ürün yok');

    return {
      site,
      title: data.name,
      total: data.total,
      // Çok büyük kategoride yalnızca ilk ürünler okunduysa panel bunu söyler
      ...(data.limited ? { limited: data.limited } : {}),
      saleAt: data.saleAt,
      items: data.items
        .filter((i) => i.slug && i.price > 0)
        .map((i) => ({
          title: i.title,
          type: productType(i.title, i.family),
          color: i.color,
          image: i.image,
          url: productLink(hostname, i),
          price: i.price,
          oldPrice: i.oldPrice > i.price ? i.oldPrice : null,
          futurePrice: i.futurePrice && i.futurePrice < i.price ? i.futurePrice : null,
          sizes: i.sizes,
          ...(i.soldOut ? { soldOut: true } : {}),
        }))
        // Site aynı ürünü listede birkaç kez gönderebiliyor
        .filter((i, n, all) => all.findIndex((x) => x.url === i.url) === n)
        .sort((a, b) => (a.futurePrice ?? a.price) - (b.futurePrice ?? b.price))
        .slice(0, MAX_ITEMS),
    };
  });
}
