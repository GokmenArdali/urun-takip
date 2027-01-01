-- Panelden kategori seçmek için mağazaların kategori ağaçları (kontrol programı günde bir yeniler)
CREATE TABLE IF NOT EXISTS catalogs (
  site TEXT PRIMARY KEY,
  data TEXT,                            -- JSON: {site, base, tree: [{n, u, c}]}
  checked_at INTEGER NOT NULL DEFAULT 0,
  tried_at INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO catalogs (site) VALUES ('Zara'), ('Massimo Dutti'), ('Pull&Bear'), ('Bershka'), ('Stradivarius'), ('Oysho');

-- Panelden seçilen kategorinin tam adı, ör. "Kadın · İndirim · Jean"
ALTER TABLE categories ADD COLUMN label TEXT;
