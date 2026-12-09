import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { GlassAgent } from './ai/GlassAgent.js';
import { DISCOVERIES, MODES, PRESETS } from '../shared/world.js';

const root = fileURLToPath(new URL('../', import.meta.url)),
  app = express(),
  agent = new GlassAgent(),
  sessions = new Map();
const ids = DISCOVERIES.map((d) => d.id),
  num = (min, max) => z.number().finite().min(min).max(max);
const chat = z
  .object({
    message: z.string().trim().min(1).max(1200),
    context: z
      .object({
        x: num(-400, 400),
        y: num(-30, 250),
        z: num(-480, 350),
        mode: z.enum(MODES),
        preset: z.enum(PRESETS),
        discoveries: z.array(z.enum(ids)).max(ids.length),
      })
      .strict(),
  })
  .strict();
app.disable('x-powered-by');
app.use('/api', (_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  next();
});
app.get('/api/status', (_req, res) => res.json({ name: 'GLASS', mode: agent.mode }));
app.use(
  '/api/chat',
  rateLimit({
    windowMs: 60000,
    limit: 18,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'The guide needs a moment. Try again in a minute.' },
  }),
);
app.post('/api/chat', express.json({ limit: '8kb' }), async (req, res) => {
  const origin = req.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host'))
        return res.status(403).json({ error: 'This request must originate in GLASSVERSE.' });
    } catch {
      return res.status(400).json({ error: 'Invalid origin.' });
    }
  }
  const parsed = chat.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid message or world context.' });
  let id = (req.get('cookie') || '').match(/(?:^|;\s*)gv_session=([a-f\d-]{36})(?:;|$)/)?.[1],
    session = sessions.get(id);
  if (!session) {
    if (sessions.size >= 1200) sessions.delete(sessions.keys().next().value);
    id = randomUUID();
    session = { history: [], busy: false };
    sessions.set(id, session);
  }
  res.cookie('gv_session', id, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    path: '/api',
    maxAge: 3600000,
  });
  session.updated = Date.now();
  if (session.busy)
    return res.status(409).json({ error: 'GLASS is still considering your last message.' });
  session.busy = true;
  try {
    const { message, context } = parsed.data;
    const result = await agent.respond(message, context, session.history);
    session.history.push(
      { role: 'user', content: message },
      { role: 'assistant', content: result.reply },
    );
    session.history = session.history.slice(-12);
    res.json(result);
  } catch {
    res
      .status(502)
      .json({
        error:
          'The model connection was interrupted. Your route and journal are safe. Please try again.',
      });
  } finally {
    session.busy = false;
  }
});
setInterval(() => {
  for (const [k, s] of sessions) if (!s.busy && Date.now() - s.updated > 3600000) sessions.delete(k);
}, 300000).unref();
app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown endpoint.' }));
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.status === 413 ? 413 : 400).json({ error: 'Invalid request body.' });
});
const port = Number(process.env.PORT || 5173),
  host = process.env.HOST || '127.0.0.1';
const server = app.listen(port, host, () =>
  console.log(`GLASSVERSE · http://${host}:${port} · GLASS ${agent.mode} mode`),
);
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: { deny: ['.env', '.env.*', '**/server/**', '**/.git/**'] },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(root, 'dist')));
  app.get('/{*page}', (_req, res) => res.sendFile(path.join(root, 'dist/index.html')));
}
