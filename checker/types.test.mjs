import test from 'node:test';
import assert from 'node:assert/strict';
import { normSize, wantedSizes } from './rules.mjs';
import { productType } from './types.mjs';

test('ürün türü adından bulunur', () => {
  const cases = {
    'SOFT KEMERLİ KABAN': 'Mont ve kaban',
    'DENİM CEKET': 'Ceket ve blazer',
    'TRİKO ELBİSE': 'Elbise ve tulum',
    'Yüksek bel skinny fit jean': 'Jean',
    'Kapri denim pantolon': 'Jean',
    '%100 pamuklu, kısa kollu, bisiklet yaka tişört': 'Tişört',
    'KISA KOLLU CROP T-SHIRT': 'Tişört',
    'Kısa Kollu İnce Triko Üst': 'Üst ve body',
    'TOPUKLU AYAKKABI': 'Ayakkabı',
    'Atletik kesim pantolon': 'Pantolon',
    'KEMERLİ PİLİLİ ETEK': 'Etek',
    "3'lü enamel çiçekli kolye seti": 'Aksesuar',
  };
  for (const [title, type] of Object.entries(cases)) assert.equal(productType(title), type, title);
  assert.equal(productType('OVERSIZE FIT', 'SWEATER'), 'Kazak ve hırka');
  assert.equal(productType('BAŞKA BİR ŞEY'), 'Diğer');
});

test('listedeki harf beden, numaralı üründe karşılığını bulur', () => {
  const sizes = (names) => names.map((name) => ({ name }));
  assert.equal(normSize('EU 36 (US 29)'), '36');
  assert.deepEqual(wantedSizes(['M', 'L'], sizes(['36', '38', '40'])), ['38', '40']);
  assert.deepEqual(wantedSizes(['M'], sizes(['S', 'M', 'L'])), ['M']);
  assert.deepEqual(wantedSizes(['38'], sizes(['EU 36 (US 29)', 'EU 38 (US 30)'])), ['38']);
  assert.deepEqual(wantedSizes(['M'], sizes(['S', 'L'])), ['M']);
});
