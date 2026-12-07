const express = require('express');
const tasksRouter = require('./routes/tasks');

const app = express();
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

app.use('/tasks', express.json(), tasksRouter);

app.use((error, request, response, next) => {
    if (response.headersSent) {
        return next(error);
    }

    if (error.expose && error.status >= 400 && error.status < 500) {
        const message = error.type === 'entity.parse.failed' ? 'Invalid JSON body' : error.message;
        return response.status(error.status).json({ error: message });
    }

    console.error('Request failed:', error.message);
    response.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(port, host, () => {
    console.log(`Listening on http://${host}:${server.address().port}`);
});
