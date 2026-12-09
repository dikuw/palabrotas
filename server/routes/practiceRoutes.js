import express from 'express';
import {
  acceptVariant,
  addCard,
  assess,
  getNext,
  review,
  skip,
  speak,
} from '../practice/practiceController.js';

const router = express.Router();

function requirePracticeAccess(req, res, next) {
  if (typeof req.isAuthenticated !== 'function' || !req.isAuthenticated()) {
    res.status(401).json({ error: 'Log in required.' });
    return;
  }
  if (!req.user?.isAdmin) {
    res.status(403).json({ error: 'Practice is limited to admins.' });
    return;
  }
  next();
}

function rawWav(req, res, next) {
  express.raw({
    type: (request) => String(request.headers['content-type'] || '').startsWith('audio/wav'),
    limit: '2mb',
  })(req, res, (error) => {
    if (error && error.type === 'entity.too.large') {
      res.status(400).json({ error: 'Audio must be 2 MB or smaller.' });
      return;
    }
    next(error);
  });
}

router.use(requirePracticeAccess);
router.get('/next', getNext);
router.post('/assess', rawWav, assess);
router.post('/review', review);
router.post('/skip', skip);
router.post('/accept-variant', acceptVariant);
router.post('/cards', addCard);
router.get('/tts', speak);

export default router;
