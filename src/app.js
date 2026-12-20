// Menyusun aplikasi Express: middleware umum, file statis (client web & foto), API Gateway, error handler.
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const routes = require('./gateway/routes');
const { errorHandler, notFoundRoute } = require('./gateway/middleware/errorHandler');

const app = express();
app.use(cors());
app.use(express.json({ limit: '100kb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.use(express.static(path.join(__dirname, '..', 'public')));                         // client web
app.use('/uploads', express.static(path.resolve(process.env.UPLOAD_DIR || 'uploads'))); // foto bukti

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/v1', routes);
app.use('/api', notFoundRoute);
app.use(errorHandler);

module.exports = app;
