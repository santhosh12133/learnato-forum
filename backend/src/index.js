import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { createServer } from 'http';
import { Server } from 'socket.io';

dotenv.config();

const PORT = process.env.PORT || 4000;
const ORIGIN = process.env.ORIGIN || 'http://localhost:5173';
const MONGO_URL = process.env.MONGO_URL || 'mongodb://localhost:27017/learnato_forum';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: ORIGIN, methods: ['GET','POST'] }
});

app.use((req,res,next)=>{ req.io = io; next(); });
app.use(cors({ origin: ORIGIN }));
app.use(morgan('dev'));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Select the data store before importing the model. Never silently switch a
// production server to volatile storage when its database is unavailable.
if (process.env.USE_MOCK_DB !== 'true') {
  try {
    await mongoose.connect(MONGO_URL);
    console.log('MongoDB connected');
  } catch (err) {
    if (process.env.NODE_ENV === 'production') throw err;
    console.warn('MongoDB unavailable. Running with temporary in-memory data.');
    process.env.USE_MOCK_DB = 'true';
  }
}

const { default: postsRouter } = await import('./routes/posts.js');
app.use('/api/posts', postsRouter);

// Express only dispatches errors to middleware registered after the routes.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.name === 'ZodError') {
    return res.status(400).json({ error: err.issues[0].message });
  }
  if (err.name === 'CastError' || err.name === 'ValidationError' || err.status === 400) {
    return res.status(400).json({ error: 'Invalid request' });
  }
  if (err.status === 413) return res.status(413).json({ error: 'Request too large' });
  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});

httpServer.listen(PORT, () => {
  console.log(`API listening on port ${httpServer.address().port}`);
});
