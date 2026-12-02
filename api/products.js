// api/products.js
const { Pool } = require('pg');
const crypto = require('crypto');
const { requireAdmin } = require('../lib/admin-auth');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Helper function for input validation
function validateProductInput(product, isUpdate = false) {
  const errors = [];

  const { name, category, priceKES, image, images, icon, rating, supplier, description, stock } = product;

  if (!isUpdate || name !== undefined) {
    if (typeof name !== 'string' || name.trim() === '') errors.push('Name is required and must be a non-empty string.');
    if (name && name.length > 255) errors.push('Name cannot exceed 255 characters.');
  }

  if (!isUpdate || category !== undefined) {
    if (typeof category !== 'string' || category.trim() === '') errors.push('Category is required and must be a non-empty string.');
    if (category && category.length > 100) errors.push('Category cannot exceed 100 characters.');
  }

  if (!isUpdate || priceKES !== undefined) {
    const priceValue = Number(priceKES);
    if (!Number.isFinite(priceValue) || priceValue <= 0 || !Number.isInteger(priceValue)) {
      errors.push('Price (KES) is required and must be a positive whole number.');
    }
  }

  const isValidUrl = (url) => {
    try { new URL(url); return true; } catch (e) { return false; }
  };

  if (!isUpdate || image !== undefined) {
    if (typeof image !== 'string' || image.trim() === '') errors.push('Main image URL is required.');
    if (image && !isValidUrl(image)) errors.push('Main image URL is invalid.');
    if (image && image.length > 2048) errors.push('Main image URL cannot exceed 2048 characters.');
  }

  if (images !== undefined) {
    if (!Array.isArray(images)) errors.push('Additional images must be an array of URLs.');
    else {
      for (const imgUrl of images) {
        if (typeof imgUrl !== 'string' || imgUrl.trim() === '') errors.push('Additional image URLs cannot be empty.');
        if (!isValidUrl(imgUrl)) errors.push(`Additional image URL "${imgUrl}" is invalid.`);
        if (imgUrl.length > 2048) errors.push(`Additional image URL "${imgUrl}" cannot exceed 2048 characters.`);
      }
    }
  }

  if (icon !== undefined) {
    if (typeof icon !== 'string' || icon.length > 50) errors.push('Icon must be a string and cannot exceed 50 characters.');
  }

  if (rating !== undefined) {
    if (!Number.isFinite(Number(rating)) || Number(rating) < 0 || Number(rating) > 5) errors.push('Rating must be a number between 0 and 5.');
  }

  if (supplier !== undefined) {
    if (typeof supplier !== 'string' || supplier.length > 255) errors.push('Supplier must be a string and cannot exceed 255 characters.');
  }

  if (description !== undefined) {
    if (typeof description !== 'string' || description.length > 1000) errors.push('Description must be a string and cannot exceed 1000 characters.');
  }

  if (stock !== undefined && stock !== null && stock !== '') {
    const stockValue = Number(stock);
    if (!Number.isInteger(stockValue) || stockValue < 0) {
      errors.push('Stock must be a non-negative whole number.');
    }
  }

  return errors;
}


module.exports = async function handler(req, res) {
  try {
    if (!process.env.DATABASE_URL) {
      return res.status(500).json({ error: 'DATABASE_URL is not configured.' });
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        "priceKES" INTEGER NOT NULL,
        image TEXT NOT NULL,
        images JSONB DEFAULT '[]',
        icon TEXT DEFAULT 'fa-box',
        rating REAL DEFAULT 4.5,
        supplier TEXT DEFAULT '',
        description TEXT DEFAULT '',
        seller_id TEXT DEFAULT '',
        seller_name TEXT DEFAULT 'ElectroHub',
        approved BOOLEAN DEFAULT TRUE,
        review_status TEXT DEFAULT 'approved',
        stock INTEGER,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
        await pool.query(`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS review_status TEXT DEFAULT 'approved';
      ALTER TABLE products ADD COLUMN IF NOT EXISTS stock INTEGER;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS seller_id TEXT;
      UPDATE products SET review_status = 'pending'
      WHERE seller_id IS NOT NULL AND seller_id <> '' AND approved = FALSE AND review_status = 'approved';
    `);

    const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS count FROM products');
    if (countRows[0].count === 0) {
      const defaultProducts = [
        {
          name: 'iPhone 15 Pro Max', category: 'Smartphone', priceKES: 179999,
          image: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=400&q=80', 'https://images.unsplash.com/photo-1591337676887-a217a6970a8a?w=400&q=80'],
          icon: 'fa-mobile-alt', rating: 4.8, description: 'Apple flagship with A17 Pro chip, 48MP camera, and titanium design.'
        },
        {
          name: 'Samsung Galaxy S24 Ultra', category: 'Smartphone', priceKES: 164999,
          image: 'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=400&q=80', 'https://images.unsplash.com/photo-1598327105854-c8674f2d2e29?w=400&q=80'],
          icon: 'fa-mobile-alt', rating: 4.7, description: '200MP camera, S Pen, and powerful Snapdragon 8 Gen 3.'
        },
        {
          name: 'MacBook Air M3', category: 'Laptop', priceKES: 194999,
          image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=400&q=80', 'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=400&q=80'],
          icon: 'fa-laptop', rating: 4.9, description: 'Lightweight laptop with M3 chip, 15.3" Liquid Retina display, 8GB RAM.'
        },
        {
          name: 'Dell XPS 15', category: 'Laptop', priceKES: 224999,
          image: 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=400&q=80', 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=400&q=80'],
          icon: 'fa-laptop', rating: 4.6, description: 'Premium Windows laptop with 13th Gen Intel i7, 16GB RAM, 512GB SSD.'
        },
        {
          name: 'Sony WH-1000XM5', category: 'Headphone', priceKES: 52499,
          image: 'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=400&q=80', 'https://images.unsplash.com/photo-1577174881658-0f30ed549ad0?w=400&q=80'],
          icon: 'fa-headphones', rating: 4.7, description: 'Industry-leading noise cancelling with 30-hour battery life.'
        },
        {
          name: 'AirPods Pro 2', category: 'Headphone', priceKES: 37499,
          image: 'https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7?w=400&q=80', 'https://images.unsplash.com/photo-1588423771073-b8903fbb85b5?w=400&q=80'],
          icon: 'fa-headphones', rating: 4.8, description: 'Apple 2nd gen Pro with adaptive audio and USB‑C charging.'
        },
        {
          name: 'iPad Pro 12.9', category: 'Tablet', priceKES: 164999,
          image: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400&q=80', 'https://images.unsplash.com/photo-1585790050230-5dd28404ccb2?w=400&q=80'],
          icon: 'fa-tablet-alt', rating: 4.9, description: 'M2 chip, Liquid Retina XDR display, perfect for creatives.'
        },
        {
          name: 'Samsung Galaxy Tab S9', category: 'Tablet', priceKES: 134999,
          image: 'https://images.unsplash.com/photo-1585790050230-5dd28404ccb2?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1585790050230-5dd28404ccb2?w=400&q=80', 'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=400&q=80'],
          icon: 'fa-tablet-alt', rating: 4.5, description: 'Snapdragon 8 Gen 2, 120Hz AMOLED, S Pen included.'
        },
        {
          name: 'Canon EOS R6', category: 'Camera', priceKES: 374999,
          image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400&q=80', 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=400&q=80'],
          icon: 'fa-camera', rating: 4.8, description: 'Full‑frame mirrorless with 20MP, 4K 60p video, and IBIS.'
        },
        {
          name: 'GoPro Hero 12', category: 'Camera', priceKES: 59999,
          image: 'https://images.unsplash.com/photo-1564466809058-bf4114d55352?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1564466809058-bf4114d55352?w=400&q=80', 'https://images.unsplash.com/photo-1533106418989-88406c7cc8ca?w=400&q=80'],
          icon: 'fa-camera', rating: 4.6, description: 'Waterproof action cam with 5.3K video and HyperSmooth 6.0.'
        },
        {
          name: 'USB-C Hub 7-in-1', category: 'Accessory', priceKES: 7349,
          image: 'https://images.unsplash.com/photo-1625723044792-44de16ccb4e9?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1625723044792-44de16ccb4e9?w=400&q=80', 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=400&q=80'],
          icon: 'fa-plug', rating: 4.4, description: 'Compact hub with HDMI, USB‑A, USB‑C, SD card reader.'
        },
        {
          name: 'Wireless Charger Pad', category: 'Accessory', priceKES: 4349,
          image: 'https://images.unsplash.com/photo-1615526675159-e248c3021d3f?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1615526675159-e248c3021d3f?w=400&q=80', 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=400&q=80'],
          icon: 'fa-charging-station', rating: 4.3, description: 'Fast wireless charger compatible with iPhone and Android.'
        },
        {
          name: 'Realme C55 4GB/64GB', category: 'Smartphone', priceKES: 15999,
          image: 'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=400&q=80', 'https://images.unsplash.com/photo-1598327105668-5b89351aff97?w=400&q=80'],
          icon: 'fa-mobile-alt', rating: 4.2, supplier: 'Alibaba ID 123456', description: 'Budget smartphone with 64GB storage, 5000mAh battery.'
        },
        {
          name: 'JBL Flip 6', category: 'Accessory', priceKES: 12499,
          image: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400&q=80',
          images: ['https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400&q=80', 'https://images.unsplash.com/photo-1558089687-f282ffcbc126?w=400&q=80'],
          icon: 'fa-speaker', rating: 4.6, description: 'Portable waterproof Bluetooth speaker with deep bass.'
        }
      ];
      for (const p of defaultProducts) {
        await pool.query(
          `INSERT INTO products (name, category, "priceKES", image, images, icon, rating, supplier, description)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [p.name, p.category, p.priceKES, p.image, JSON.stringify(p.images), p.icon, p.rating, p.supplier||'', p.description||'']
        );
      }
    }

    // GET – return products by visibility or seller
    if (req.method === 'GET') {
      const { sellerId, approved, mine } = req.query || {};
      const sellerToken = req.headers['x-seller-token'];
      let isAdmin = false;
      if (sellerId || approved !== undefined) {
        isAdmin = await requireAdmin(req, res);
        if (!isAdmin) return;
      }

      let sellerRecord = null;
      if (sellerToken) {
        const sellerTokenHash = crypto.createHash('sha256').update(sellerToken).digest('hex');
        const sellerResult = await pool.query(
          'SELECT id, status FROM sellers WHERE access_token_hash = $1',
          [sellerTokenHash]
        );
        sellerRecord = sellerResult.rows[0] || null;
      }

      let query = "SELECT * FROM products WHERE approved = TRUE AND review_status = 'approved' ORDER BY id";
      let params = [];

      if (mine === 'true') {
        if (!sellerRecord) {
          return res.status(401).json({ error: 'Seller token required.' });
        }
        query = 'SELECT * FROM products WHERE seller_id = $1 ORDER BY id DESC';
        params = [String(sellerRecord.id)];
      }

      if (sellerId) {
        query = 'SELECT * FROM products WHERE seller_id = $1 ORDER BY id';
        params = [sellerId];
      } else if (approved !== undefined) {
        const approvedValue = approved === 'true' || approved === '1';
        query = approvedValue
          ? "SELECT * FROM products WHERE approved = TRUE AND review_status = 'approved' ORDER BY id"
          : "SELECT * FROM products WHERE review_status = 'pending' ORDER BY id";
      }

      const result = await pool.query(query, params);
      const rows = result.rows.map(row => {
        const product = {
          ...row,
          images: row.images ? (typeof row.images === 'string' ? JSON.parse(row.images) : row.images) : []
        };
        if (!isAdmin && mine !== 'true') delete product.stock;
        return product;
      });
      return res.status(200).json(rows);
    }

    // POST – add product (admin only)
    if (req.method === 'POST') {
      const sellerToken = req.headers['x-seller-token'];
      const isAdmin = sellerToken ? false : await requireAdmin(req, res);
      if (!isAdmin && !sellerToken) return;

      const { name, category, priceKES, image, images, icon, rating, supplier, description, sellerName, approved, stock } = req.body;

      const validationErrors = validateProductInput(req.body);
      if (validationErrors.length > 0) {
        return res.status(400).json({ error: 'Validation failed', details: validationErrors });
      }

      const stockValue = stock === undefined || stock === null || stock === '' ? null : Number(stock);

      let sellerId = '';
      let sellerNameValue = sellerName || 'ElectroHub';
      if (sellerToken && !isAdmin) {
        const sellerTokenHash = crypto.createHash('sha256').update(sellerToken).digest('hex');
        const sellerResult = await pool.query('SELECT id, store_name FROM sellers WHERE access_token_hash = $1 AND status = $2', [sellerTokenHash, 'approved']);
        if (!sellerResult.rows.length) {
          return res.status(403).json({ error: 'Seller credential is invalid or the account is not approved.' });
        }
        sellerId = String(sellerResult.rows[0].id);
        sellerNameValue = sellerResult.rows[0].store_name;
      }

      const imagesArr = Array.isArray(images) && images.length ? images : [image];
      const approvedValue = isAdmin ? (approved !== false) : false;
      const reviewStatus = approvedValue ? 'approved' : 'pending';
      const result = await pool.query(
        `INSERT INTO products (name, category, "priceKES", image, images, icon, rating, supplier, description, seller_id, seller_name, approved, review_status, stock)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [name, category, priceKES, image, JSON.stringify(imagesArr), icon||'fa-box', rating||4.5, supplier||'', description||'', sellerId || '', sellerNameValue, approvedValue, reviewStatus, stockValue]
      );
      const row = result.rows[0];
      row.images = imagesArr;
      return res.status(201).json(row);
    }

    // PUT – update product
    if (req.method === 'PUT') {
      const sellerToken = req.headers['x-seller-token'];
      const isAdmin = sellerToken ? false : await requireAdmin(req, res);
      if (!isAdmin && !sellerToken) return;

      const { id } = req.body;
      if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
        return res.status(400).json({ error: 'A valid product ID is required.' });
      }

      const validationErrors = validateProductInput(req.body, true); // Pass true for isUpdate
      if (validationErrors.length > 0) {
        return res.status(400).json({ error: 'Validation failed', details: validationErrors });
      }

      const { name, category, priceKES, image, images, icon, rating, supplier, description, sellerName, seller_name, approved, stock } = req.body;
      const stockValue = stock === undefined ? undefined : stock === null || stock === '' ? null : Number(stock);


      if (!isAdmin && sellerToken) {
        const sellerTokenHash = crypto.createHash('sha256').update(sellerToken).digest('hex');
        const sellerCheck = await pool.query(
          'SELECT p.seller_id FROM products p JOIN sellers s ON s.id::text = p.seller_id WHERE p.id = $1 AND s.access_token_hash = $2 AND s.status = $3',
          [id, sellerTokenHash, 'approved']
        );
        if (sellerCheck.rows.length === 0) {
          return res.status(403).json({ error: 'Seller cannot modify this product.' });
        }
      }

      const updates = [];
      const values = [];
      let idx = 1;
      for (const [key, val] of Object.entries({ name, category, priceKES, image, images, icon, rating, supplier, description, seller_name: sellerName ?? seller_name, approved, stock: stockValue })) {
        if (!isAdmin && key === 'approved') continue;
        if (val !== undefined) {
          if (key === 'images') {
            updates.push(`"images" = $${idx}`);
            values.push(JSON.stringify(val));
          } else {
            updates.push(`"${key}" = $${idx}`);
            values.push(val);
          }
          idx++;
        }
      }
      if (!isAdmin) {
        updates.push('approved = FALSE', "review_status = 'pending'");
      } else if (approved !== undefined) {
        updates.push(`review_status = $${idx}`);
        values.push(approved ? 'approved' : 'rejected');
        idx++;
      }
      if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });
      values.push(id);
      const query = `UPDATE products SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`;
      const result = await pool.query(query, values);
      if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
      const row = result.rows[0];
      row.images = row.images ? (typeof row.images === 'string' ? JSON.parse(row.images) : row.images) : [];
      return res.status(200).json(row);
    }

    // DELETE – remove product
    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
        return res.status(400).json({ error: 'A valid product ID is required.' });
      }

      const sellerToken = req.headers['x-seller-token'];
      if (sellerToken) {
        const sellerTokenHash = crypto.createHash('sha256').update(sellerToken).digest('hex');
        const result = await pool.query(
          `DELETE FROM products p
           USING sellers s
           WHERE p.id = $1
             AND p.seller_id = s.id::text
             AND s.access_token_hash = $2
             AND s.status = 'approved'
           RETURNING p.id`,
          [Number(id), sellerTokenHash]
        );
        if (result.rows.length === 0) {
          return res.status(404).json({ error: 'Product not found or unavailable to this seller.' });
        }
      } else {
        if (!await requireAdmin(req, res)) return;
        const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING id', [Number(id)]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found.' });
      }
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('API error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};
