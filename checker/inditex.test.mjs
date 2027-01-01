import test from 'node:test';
import assert from 'node:assert/strict';
import { productLink } from './category.mjs';
import { isWanted } from './sites/inditex.mjs';

const product = (id, catentryId, reference) => ({ id, detail: { colors: [{ catentryId, reference }] } });

test('sayfadaki önerilen ürün, linkteki ürün sanılmaz', () => {
  const jean = product(233109725, 233109726, 'C04826534809-I2026');
  const knit = product(999, 1000, 'C03057156809-I2026');
  assert.equal(isWanted('233109725', jean, '233109725', null), true);
  assert.equal(isWanted('999', knit, '233109725', null), false);
  assert.equal(isWanted('999', knit, null, '04826534'), false);
  assert.equal(isWanted('1', jean, null, '04826534'), true);
  // Linkte hiçbir numara yoksa ilk gelen kabul edilir
  assert.equal(isWanted('999', knit, null, null), true);
});

test('kategori satırından doğru rengi açan link üretilir', () => {
  const item = { slug: 'jean-l04826534', id: 7, colorId: '400' };
  assert.equal(productLink('www.bershka.com', item), 'https://www.bershka.com/tr/jean-c0p7.html?colorId=400');
  assert.equal(productLink('www.pullandbear.com', item), 'https://www.pullandbear.com/tr/jean-l04826534?cS=400&pelement=7');
  assert.equal(productLink('www.massimodutti.com', item), 'https://www.massimodutti.com/tr/jean-l04826534?colorId=400&pelement=7');
  assert.equal(productLink('www.zara.com', { slug: 'jean-p00774333', id: 9 }), 'https://www.zara.com/tr/tr/jean-p00774333.html?v1=9');
});
