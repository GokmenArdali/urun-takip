import test from 'node:test';
import assert from 'node:assert/strict';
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
