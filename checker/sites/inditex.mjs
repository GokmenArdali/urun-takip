// Pull&Bear, Bershka, Stradivarius, Massimo Dutti, Oysho, Lefties, Zara Home: hepsi aynı altyapı
import { explainFailure, ogImage, open, poll, withPage } from '../browser.mjs';

export const INDITEX_BRANDS = {
  'pullandbear.com': 'Pull&Bear',
  'bershka.com': 'Bershka',
  'stradivarius.com': 'Stradivarius',
  'massimodutti.com': 'Massimo Dutti',
  'oysho.com': 'Oysho',
  'lefties.com': 'Lefties',
  'zarahome.com': 'Zara Home',
};
const SIZE_TYPES = { short: 'Kısa boy', long: 'Uzun boy', petite: 'Petite', tall: 'Tall' };
const DETAIL = /\/itxrest\/2\/catalog\/store\/\d+\/\d+\/category\/0\/product\/(\d+)\/detail/;

// Bazı ürünlerde (ör. Stradivarius jean) aynı ailedeki başka modellerin bedenleri de geliyor;
// parça numarası rengin referansıyla başlayanlar bu ürüne ait
function sizesOf(color) {
  const ref = color.reference?.replace(/^C/, '').replace(/-.*$/, '');
  const own = ref ? (color.sizes ?? []).filter((s) => s.partnumber?.startsWith(ref)) : [];
  const bySize = new Map();
  for (const s of own.length ? own : (color.sizes ?? [])) {
    const name = s.name + (SIZE_TYPES[s.sizeType] ? ` ${SIZE_TYPES[s.sizeType]}` : '');
    const size = {
      name,
      // SHOW = stokta, SOLD_OUT = tükendi, COMING_SOON = yakında
      available: s.visibilityValue === 'SHOW',
      price: Number(s.price) / 100,
    };
    const seen = bySize.get(name);
    bySize.set(name, seen ? { ...seen, available: seen.available || size.available } : size);
  }
  return [...bySize.values()];
}

const colorsOf = (product) =>
  product.detail?.colors?.length
    ? product.detail.colors
    : (product.bundleProductSummaries?.find((b) => b.detail?.colors?.length)?.detail.colors ?? []);

// Rengin kendi resmi (sayfa etiketindeki resim başka ürüne ait olabiliyor)
function imageOf(product, color) {
  const details = [product.detail, ...(product.bundleProductSummaries ?? []).map((b) => b.detail)];
  const media = details.flatMap((d) => d?.xmedia ?? []).find((x) => x.path?.split('/').pop() === String(color.id));
  const photos = (media?.xmediaItems ?? []).flatMap((x) => x.medias ?? []).filter((m) => m.extraInfo?.deliveryUrl);
  // r, r1: kumaş deseni
  return (photos.find((m) => !/^r\d*$/.test(m.extraInfo.originalName)) ?? photos[0])?.extraInfo.deliveryUrl ?? null;
}

// Gelen veri gerçekten linkteki ürüne mi ait? (ürün/renk numarası ya da linkteki referans kodu)
export function isWanted(id, product, wantedId, wantedRef) {
  const colors = colorsOf(product);
  if (wantedId && (id === wantedId || String(product.id) === wantedId || colors.some((c) => String(c.catentryId) === wantedId))) return true;
  if (wantedRef && colors.some((c) => c.reference?.replace(/^C/, '').startsWith(wantedRef))) return true;
  return !wantedId && !wantedRef;
}

// Sayfa içinde çalışır
async function fetchDetail(id) {
  const { iStoreId: store } = window.inditex;
  const q = 'languageId=-43&appId=1';
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null));
  const catalog = window.inditex.iCatalogId ?? (await get(`/itxrest/2/catalog/store/${store}?${q}`)).catalogs[0].id;
  return get(`/itxrest/2/catalog/store/${store}/${catalog}/category/0/product/${id}/detail?${q}`);
}

const brandOf = (host) => Object.entries(INDITEX_BRANDS).find(([domain]) => host === domain || host.endsWith(`.${domain}`))?.[1];

export default {
  name: 'Inditex',
  match: (host) => !!brandOf(host),

  async check(url, { browser }) {
    const { searchParams: params, pathname } = new URL(url);
    const wantedId = params.get('pelement') ?? params.get('productId') ?? pathname.match(/-c\d+p(\d+)/)?.[1] ?? null;
    const wantedRef = pathname.match(/-l(\d{8})/)?.[1] ?? null;
    const wantedColor = params.get('cS') ?? params.get('colorId') ?? params.get('color');
    const details = new Map();

    return withPage(browser, url, async (page) => {
      page.on('response', async (res) => {
        const m = res.url().match(DETAIL);
        if (m && res.ok()) details.set(m[1], await res.json().catch(() => null));
      });
      await open(page, url);

      // Sayfa önerilen başka ürünlerin verisini de çekiyor; sadece linkteki ürün kabul edilir
      const find = () => [...details].find(([id, p]) => p && isWanted(id, p, wantedId, wantedRef))?.[1];
      let product = await poll(find, { timeout: wantedId ? 10000 : 30000 });
      // Bazı sayfalar kendi ürününün verisini ayrıca istemiyor, o zaman biz isteriz
      if (!product && wantedId) {
        product = await page.evaluate(fetchDetail, wantedId).catch(() => null);
        if (product && !isWanted(wantedId, product, wantedId, wantedRef)) product = null;
      }
      if (!product) throw new Error(await explainFailure(page, 'Ürün verisi okunamadı'));

      const colors = colorsOf(product);
      // pelement, seçili rengin kendi numarası (linkte renk kodu yoksa rengi bundan buluruz)
      const color =
        colors.find((c) => String(c.id) === wantedColor) ?? colors.find((c) => String(c.catentryId) === wantedId) ?? colors[0];
      if (!color) throw new Error('Üründe renk/beden bilgisi yok');

      const sizes = sizesOf(color);
      const oldPrices = (color.sizes ?? []).map((s) => Number(s.oldPrice) / 100).filter((p) => p > 0);
      return {
        title: product.name,
        color: color.name,
        image: imageOf(product, color) ?? (await ogImage(page)),
        price: Math.min(...sizes.map((s) => s.price).filter((p) => p > 0)),
        listPrice: oldPrices.length ? Math.max(...oldPrices) : null,
        sizes,
        colors: colors.map((c) => ({ name: c.name, current: c === color, sizes: sizesOf(c).map(({ name, available }) => ({ name, available })) })),
      };
    });
  },
};
