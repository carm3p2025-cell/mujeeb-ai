import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase } from './db.js';
import apiRouter from './routes/api.js';
import webhookRouter from './routes/webhooks.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'mujeeb-ai', timestamp: new Date().toISOString() });
});

app.use('/api', apiRouter);
app.use('/webhooks', webhookRouter);

// Serve built frontend in production
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Mujeeb AI] Backend server listening on http://localhost:${PORT}`);
});
