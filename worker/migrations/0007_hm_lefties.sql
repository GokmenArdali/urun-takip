INSERT OR IGNORE INTO catalogs (site) VALUES ('H&M'), ('Lefties');

-- Eski listelerde ürün türü (Zara'da ayrıca beden ve açıklanmış indirim) yok; hepsi yeniden okunsun
UPDATE categories SET pending = 1, error = NULL, requested_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 + id;
