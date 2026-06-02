const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Obtener todos los productos (protegido)
router.get('/', auth, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM products ORDER BY name');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener productos' });
    }
});

// Obtener un producto por ID
router.get('/:id', auth, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Producto no encontrado' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener producto' });
    }
});

// Crear producto
router.post('/', auth, async (req, res) => {
    const { name, purchase_price, sale_price, stock } = req.body;
    if (!name || purchase_price == null || sale_price == null || stock == null) {
        return res.status(400).json({ error: 'Todos los campos son obligatorios' });
    }
    try {
        const result = await pool.query(
            'INSERT INTO products (name, purchase_price, sale_price, stock) VALUES ($1, $2, $3, $4) RETURNING *',
            [name, purchase_price, sale_price, stock]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al crear producto' });
    }
});

// Actualizar producto
router.put('/:id', auth, async (req, res) => {
    const { name, purchase_price, sale_price, stock } = req.body;
    try {
        const result = await pool.query(
            'UPDATE products SET name = $1, purchase_price = $2, sale_price = $3, stock = $4 WHERE id = $5 RETURNING *',
            [name, purchase_price, sale_price, stock, req.params.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Producto no encontrado' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar producto' });
    }
});

// Eliminar producto (sin afectar ventas antiguas)
router.delete('/:id', auth, async (req, res) => {
    try {
        const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING *', [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Producto no encontrado' });
        res.json({ message: 'Producto eliminado' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar producto' });
    }
});

module.exports = router;