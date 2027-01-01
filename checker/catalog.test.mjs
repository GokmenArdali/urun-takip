import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, simplifyTree } from './catalog.mjs';

test('kategori adları temizlenir', () => {
  assert.equal(cleanName('KADıN'), 'KADIN');
  assert.equal(cleanName('Tri̇ko'), 'Triko');
  assert.equal(cleanName("{{salesDiscountChica}}'YE VARAN İNDİRİM"), 'İNDİRİM');
  assert.equal(cleanName('Hırka'), 'Hırka');
});

test('kategori ağacı sadeleşir', () => {
  const leaf = (name, url, type = '22') => ({ name, url, type, children: [] });
  const tree = simplifyTree([
    {
      name: 'KADIN', type: '41', url: 'kadin-n1',
      children: [
        { name: 'İNDİRİM', type: '41', url: 'bos-n2', children: [leaf('TÜMÜNÜ GÖRÜNTÜLE', 'hepsi-n3'), leaf('JEAN', 'jean-n4')] },
        leaf('DIVIDER', null, '39'),
        { name: 'Kazak', type: '22', url: 'kazak-n5', children: [leaf('Tümünü gör', 'kazak-n5'), leaf('Hırka', 'hirka-n6')] },
        leaf('Hediye kartı', 'hediye-n7', '2'),
        leaf('Boş', null),
      ],
    },
  ]);
  assert.deepEqual(tree, [
    {
      n: 'KADIN',
      c: [
        { n: 'İNDİRİM', u: 'hepsi-n3', c: [{ n: 'JEAN', u: 'jean-n4' }] },
        { n: 'Kazak', u: 'kazak-n5', c: [{ n: 'Hırka', u: 'hirka-n6' }] },
      ],
    },
  ]);
});
