import Flashcard from '../models/Flashcard.js';

function requireUser(req, res) {
  if (!req.isAuthenticated?.() || !req.user) {
    res.status(401).json({ message: 'You must be logged in.' });
    return null;
  }
  return req.user;
}

function sameId(left, right) {
  return String(left) === String(right);
}

/** 403 when the client names a different user. Missing id is ignored. */
function rejectForeignUserId(req, res, suppliedId) {
  if (suppliedId === undefined || suppliedId === null || suppliedId === '') {
    return false;
  }
  if (!sameId(suppliedId, req.user.id)) {
    res.status(403).json({ message: 'Forbidden' });
    return true;
  }
  return false;
}

export const getFlashcards = async (req, res) => {
  try {
    if (!requireUser(req, res)) return;
    if (rejectForeignUserId(req, res, req.params.userId)) return;

    const flashcards = await Flashcard.find({ user: req.user.id })
      .populate('content')
      .sort({ nextReview: 1 });
    res.json(flashcards);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const addFlashcard = async (req, res) => {
  try {
    if (!requireUser(req, res)) return;
    if (rejectForeignUserId(req, res, req.body?.userId)) return;

    const { contentId } = req.body;
    const userId = req.user.id;

    // Check if the flashcard already exists for this user and content
    const existingFlashcard = await Flashcard.findOne({ user: userId, content: contentId });

    if (existingFlashcard) {
      // If the flashcard already exists, send a 409 Conflict status
      return res.status(409).json({ 
        message: 'This flashcard already exists in your collection.',
        flashcard: existingFlashcard
      });
    }

    // If the flashcard doesn't exist, create a new one
    const flashcard = new Flashcard({
      user: userId,
      content: contentId
    });
    await flashcard.save();
    res.status(201).json({ 
      message: 'Flashcard added successfully',
      flashcard: flashcard
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateFlashcardReview = async (req, res) => {
  try {
    if (!requireUser(req, res)) return;

    const { flashcardId } = req.params;
    const { quality } = req.body;

    const flashcard = await Flashcard.findById(flashcardId);
    if (!flashcard) {
      return res.status(404).json({ message: 'Flashcard not found' });
    }
    if (!sameId(flashcard.user, req.user.id)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    await flashcard.updateReview(quality);
    const result = flashcard.toObject();
    result.previewIntervals = flashcard.previewIntervals();
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getDueFlashcards = async (req, res) => {
  try {
    if (!requireUser(req, res)) return;
    if (rejectForeignUserId(req, res, req.params.userId)) return;

    const { limit = 100 } = req.query;

    const dueFlashcards = await Flashcard.getDueFlashcards(req.user.id, parseInt(limit));
    const withPreviews = dueFlashcards.map((card) => {
      const obj = card.toObject();
      obj.previewIntervals = card.previewIntervals();
      return obj;
    });
    res.json(withPreviews);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const previewIntervals = async (req, res) => {
  try {
    if (!requireUser(req, res)) return;

    const { flashcardId } = req.params;
    const flashcard = await Flashcard.findById(flashcardId);

    if (!flashcard) {
      return res.status(404).json({ message: 'Flashcard not found' });
    }
    if (!sameId(flashcard.user, req.user.id)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    res.json(flashcard.previewIntervals());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
