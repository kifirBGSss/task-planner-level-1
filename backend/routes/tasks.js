const { Router } = require('express');
const pool = require('../db');

const router = Router();
const taskColumns = 'id, title, description, status, created_at';
const taskStatuses = new Set(['new', 'in_progress', 'done']);

router.param('id', (request, response, next, value) => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || id < 1 || id > 2_147_483_647) {
        return response.status(400).json({ error: 'Invalid task ID' });
    }

    request.taskId = id;
    next();
});

router.get('/', async (request, response) => {
    const result = await pool.query(
        `SELECT ${taskColumns} FROM tasks ORDER BY id`
    );

    response.json(result.rows);
});

router.post('/', async (request, response) => {
    const { title, description = null } = request.body ?? {};

    if (typeof title !== 'string' || !title.trim() || title.includes('\0')) {
        return response.status(400).json({ error: 'Title must be a non-empty text value' });
    }

    if (description !== null && (typeof description !== 'string' || description.includes('\0'))) {
        return response.status(400).json({ error: 'Description must be text or null' });
    }

    const result = await pool.query(
        `INSERT INTO tasks (title, description)
         VALUES ($1, $2)
         RETURNING ${taskColumns}`,
        [title.trim(), description]
    );

    response.status(201).json(result.rows[0]);
});

router.put('/:id', async (request, response) => {
    const { status } = request.body ?? {};
    if (!taskStatuses.has(status)) {
        return response.status(400).json({ error: 'Invalid task status' });
    }

    const result = await pool.query(
        `UPDATE tasks SET status = $1 WHERE id = $2
         RETURNING ${taskColumns}`,
        [status, request.taskId]
    );
    if (result.rowCount === 0) {
        return response.status(404).json({ error: 'Task not found' });
    }

    response.json(result.rows[0]);
});

router.delete('/:id', async (request, response) => {
    const result = await pool.query('DELETE FROM tasks WHERE id = $1', [request.taskId]);
    if (result.rowCount === 0) {
        return response.status(404).json({ error: 'Task not found' });
    }

    response.status(204).end();
});

module.exports = router;
