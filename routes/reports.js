const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Ingresos y egresos en rango de fechas (mejorado)
router.get('/summary', auth, async (req, res) => {
    const { start, end } = req.query;
    try {
        let incomeQuery = 'SELECT COALESCE(SUM(total_amount),0) as total_income FROM sales s';
        let expenseQuery = 'SELECT COALESCE(SUM(purchase_price * quantity),0) as total_expense FROM sale_items si JOIN sales s ON si.sale_id = s.id';
        const paramsIncome = [];
        const paramsExpense = [];
        let whereClause = '';

        // Construcción robusta del WHERE
        if (start && end) {
            // Ambas fechas: filtrar entre el inicio y el fin (inclusive)
            whereClause = ' WHERE s.created_at::date BETWEEN $1::date AND $2::date';
            paramsIncome.push(start, end);
            paramsExpense.push(start, end);
        } else if (start) {
            // Solo inicio: desde esa fecha en adelante
            whereClause = ' WHERE s.created_at::date >= $1::date';
            paramsIncome.push(start);
            paramsExpense.push(start);
        } else if (end) {
            // Solo fin: hasta esa fecha inclusive
            whereClause = ' WHERE s.created_at::date <= $1::date';
            paramsIncome.push(end);
            paramsExpense.push(end);
        }
        // Si no hay ninguna fecha, no se aplica filtro

        incomeQuery += whereClause;
        expenseQuery += whereClause;

        const [incomeResult, expenseResult] = await Promise.all([
            pool.query(incomeQuery, paramsIncome),
            pool.query(expenseQuery, paramsExpense)
        ]);

        const total_income = parseFloat(incomeResult.rows[0].total_income);
        const total_expense = parseFloat(expenseResult.rows[0].total_expense);
        const profit = total_income - total_expense;

        res.json({ total_income, total_expense, profit });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al generar reporte de ingresos/egresos' });
    }
});

// Productos más vendidos (corregido)
router.get('/top-products', auth, async (req, res) => {
    const { start, end, limit = 10 } = req.query;
    try {
        let query = `
            SELECT 
                si.product_id,
                si.product_name,
                SUM(si.quantity) as total_sold
            FROM sale_items si
            JOIN sales s ON si.sale_id = s.id
        `;
        const params = [];
        let whereClause = '';

        if (start && end) {
            whereClause = ' WHERE s.created_at::date BETWEEN $1::date AND $2::date';
            params.push(start, end);
        } else if (start) {
            whereClause = ' WHERE s.created_at::date >= $1::date';
            params.push(start);
        } else if (end) {
            whereClause = ' WHERE s.created_at::date <= $1::date';
            params.push(end);
        }

        query += whereClause;
        query += ' GROUP BY si.product_id, si.product_name ORDER BY total_sold DESC LIMIT $' + (params.length + 1);
        params.push(limit);

        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener productos más vendidos' });
    }
});

module.exports = router;