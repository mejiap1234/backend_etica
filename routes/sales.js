const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Crear una venta (factura)
router.post('/', auth, async (req, res) => {
    const { items } = req.body; // items: [{ product_id, quantity }]
    if (!items || items.length === 0) {
        return res.status(400).json({ error: 'Debe incluir al menos un producto' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        let total_amount = 0;
        const saleItemsData = [];

        for (const item of items) {
            const { product_id, quantity } = item;
            if (!product_id || !quantity || quantity < 1) {
                throw new Error('Datos de producto inválidos');
            }

            // Obtener producto actual y verificar stock
            const prodResult = await client.query(
                'SELECT * FROM products WHERE id = $1 FOR UPDATE',
                [product_id]
            );
            if (prodResult.rows.length === 0) throw new Error(`Producto ID ${product_id} no encontrado`);
            const product = prodResult.rows[0];

            if (product.stock < quantity) {
                throw new Error(`Stock insuficiente para "${product.name}". Disponible: ${product.stock}`);
            }

            // Actualizar stock
            await client.query(
                'UPDATE products SET stock = stock - $1 WHERE id = $2',
                [quantity, product_id]
            );

            const total_price = product.sale_price * quantity;
            total_amount += total_price;

            saleItemsData.push({
                product_id,
                product_name: product.name,
                sale_price: product.sale_price,
                purchase_price: product.purchase_price,
                quantity,
                total_price
            });
        }

        // Generar número de factura secuencial
        const invResult = await client.query(
            "INSERT INTO sales (user_id, total_amount, invoice_number) VALUES ($1, $2, 'FAC-' || to_char(NOW(), 'YYYYMMDD') || '-' || lpad(nextval('sales_id_seq')::text, 6, '0')) RETURNING *",
            [req.userId, total_amount]
        );
        const sale = invResult.rows[0];

        // Insertar los items de la venta
        for (const item of saleItemsData) {
            await client.query(
                'INSERT INTO sale_items (sale_id, product_id, product_name, sale_price, purchase_price, quantity, total_price) VALUES ($1, $2, $3, $4, $5, $6, $7)',
                [sale.id, item.product_id, item.product_name, item.sale_price, item.purchase_price, item.quantity, item.total_price]
            );
        }

        await client.query('COMMIT');
        res.status(201).json({ sale_id: sale.id, invoice_number: sale.invoice_number, total_amount });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: err.message });
    } finally {
        client.release();
    }
});

// Obtener listado de ventas (facturas)
router.get('/', auth, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT s.id, s.invoice_number, s.total_amount, s.created_at, u.username ' +
            'FROM sales s JOIN users u ON s.user_id = u.id ORDER BY s.created_at DESC'
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener ventas' });
    }
});

// Obtener detalle de una factura
router.get('/:id', auth, async (req, res) => {
    try {
        const saleResult = await pool.query(
            'SELECT s.*, u.username FROM sales s JOIN users u ON s.user_id = u.id WHERE s.id = $1',
            [req.params.id]
        );
        if (saleResult.rows.length === 0) return res.status(404).json({ error: 'Factura no encontrada' });

        const itemsResult = await pool.query(
            'SELECT * FROM sale_items WHERE sale_id = $1',
            [req.params.id]
        );

        res.json({ sale: saleResult.rows[0], items: itemsResult.rows });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener factura' });
    }
});

module.exports = router;