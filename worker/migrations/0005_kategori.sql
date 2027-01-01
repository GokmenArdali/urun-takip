-- "Kategori sırala": istenen kategori linkleri ve son okunan ürün listesi
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL UNIQUE,
  site TEXT NOT NULL,
  title TEXT,
  count INTEGER,
  data TEXT,                            -- JSON: {site, title, total, saleAt, items: [...]} (kontrol programı yazar)
  pending INTEGER NOT NULL DEFAULT 1,   -- 1: kontrol programının okuması bekleniyor
  error TEXT,
  requested_at INTEGER NOT NULL,
  checked_at INTEGER
);
