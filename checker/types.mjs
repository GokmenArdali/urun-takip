// "T-SHIRT" Türkçe küçültülünce "t-shırt" oluyor; karşılaştırmada ı ve i aynı sayılır
const fold = (s) => s.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '').replace(/ı/g, 'i');

// Ürün adından türünü bulur ("SOFT KEMERLİ KABAN" → Mont ve kaban). Türkçede asıl isim sonda olduğu için
// ad içinde en sonda geçen kelime belirleyicidir: "denim ceket" cekettir, "gömlek yaka kazak" kazaktır.
const TYPES = [
  ['Mont ve kaban', 'mont|kaban|parka|palto|trençkot|yağmurluk|anorak|rüzgarlık|puffer'],
  ['Ceket ve blazer', 'ceket|blazer|bomber'],
  ['Yelek', 'yelek|yeleğ'],
  ['Kazak ve hırka', 'kazak|kazağ|hırka|süveter|kardigan|jumper|cardigan|triko|pelerin|panço'],
  ['Sweatshirt', 'sweatshirt|sweat|hoodie'],
  ['Tişört', 't-shirt|tshirt|tişört|tişörd|polo'],
  ['Gömlek ve bluz', 'gömlek|gömleğ|bluz|tunik'],
  ['Üst ve body', 'üst|top(?!uk)|body|bodysuit|büstiyer|korse|atlet(?!ik)|kamisol'],
  ['Elbise ve tulum', 'elbise|tulum|kaftan|salopet|dress|jumpsuit'],
  ['Takım', 'takım'],
  ['Jean', 'jean|kot(?!on)'],
  ['Pantolon', 'pantolon|chino|palazzo|trousers'],
  ['Tayt ve eşofman', 'tayt|legging|eşofman|jogger'],
  ['Şort ve bermuda', 'şort|bermuda|jort|shorts'],
  ['Etek', 'etek|eteğ|skirt'],
  ['Ayakkabı', 'ayakkabı|bot|çizme|sandalet|terlik|terliğ|loafer|babet|topuklu|sneaker|mokasen|makosen|sabo|espadril|stiletto|mule'],
  ['Çanta ve cüzdan', 'çanta|cüzdan|clutch|shopper|kartlık|kartlığ'],
  [
    'Aksesuar',
    'taç|tacı|balaklava|balaclava|başlık|başlığ|maske|lastiğ|charm|kemer|şapka|bere|kep|atkı|şal|fular|eldiven|çorap|çorab|gözlük|gözlüğ|kravat|papyon|kolye|küpe|yüzük|yüzüğ|bileklik|bilekliğ|bilezik|toka|bandı|anahtarlık|anahtarlığ|şemsiye|boyunluk|bandana|broş|halhal|kılıf|eşarp|eşarb',
  ],
  ['İç giyim ve pijama', 'pijama|sütyen|külot|culotte|tanga|boxer|gecelik|geceliğ|sabahlık|sabahlığ|bralet|çamaşır'],
  ['Mayo ve bikini', 'mayo|bikini|pareo'],
  ['Parfüm ve kozmetik', 'parfüm|edp|edt|ruj|oje|kolonya|losyon|eau'],
].map(([name, words]) => [name, new RegExp(`(?<!\\p{L})(?:${fold(words)})(?!l[iuü])\\p{L}{0,4}(?!\\p{L})`, 'gu')]);

export const TYPE_NAMES = [...TYPES.map(([name]) => name), 'Diğer'];

// Zara'nın kendi ürün ailesi; adından anlaşılamayan ürünler için
const ZARA_FAMILIES = [
  [/FRAGRANCE|EAU DE|LOTION/, 'Parfüm ve kozmetik'],
  [/PYJAMA|UNDERP|UNDERWEAR|^BRA$|PANTY|BABY BODY|NIGHTIE/, 'İç giyim ve pijama'],
  [/SWIMSUIT/, 'Mayo ve bikini'],
  [/HAND BAG|WALLET|PURSE/, 'Çanta ve cüzdan'],
  [/SHOE|BOOT|SANDAL|MOCCASIN|TRAINER|HIGH TOPS|FOOTWEAR/, 'Ayakkabı'],
  [/ACCESSOR|ACCESOR|HAT$|BONNET|SCARF|SHAWL|GLOVES|BELT|SOCKS|STOCKINGS|GLASSES|TIE$|JEWEL/, 'Aksesuar'],
  [/WAISTCOAT/, 'Yelek'],
  [/SWEATSHIRT/, 'Sweatshirt'],
  [/SWEATER|CARDIGAN/, 'Kazak ve hırka'],
  [/T-SHIRT|POLO/, 'Tişört'],
  [/OVERSHIRT|SHIRT|BLOUSE/, 'Gömlek ve bluz'],
  [/TOPS AND|BODYSUIT/, 'Üst ve body'],
  [/BLAZER/, 'Ceket ve blazer'],
  [/COAT|WIND-JACKET|ANORAK|PAD\. JACKET/, 'Mont ve kaban'],
  [/DRESS|OVERALL|ROMPER/, 'Elbise ve tulum'],
  [/ENSEMBLE|OUTFIT/, 'Takım'],
  [/LEGGINGS|TRACKSUIT/, 'Tayt ve eşofman'],
  [/TROUSERS/, 'Pantolon'],
  [/BERMUDA/, 'Şort ve bermuda'],
  [/SKIRT/, 'Etek'],
];

export function productType(title, family = '') {
  const name = fold(String(title ?? ''));
  let best = null;
  for (const [type, re] of TYPES) {
    for (const m of name.matchAll(re)) {
      if (!best || m.index > best.index || (m.index === best.index && m[0].length > best.length)) best = { type, index: m.index, length: m[0].length };
    }
  }
  // "denim pantolon", "kot pantolon"
  if (best?.type === 'Pantolon' && /denim|jean|(?<!\p{L})kot(?!\p{L})/u.test(name)) return 'Jean';
  return best?.type ?? ZARA_FAMILIES.find(([re]) => re.test(family))?.[1] ?? (/\bset\b/.test(name) ? 'Takım' : 'Diğer');
}
