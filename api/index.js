import { app } from '../server/src/app.js';

// Vercel Node.js functions accept a plain (req, res) handler, and an Express
// app is exactly that — no adapter needed.
export default app;
