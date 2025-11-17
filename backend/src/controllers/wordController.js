import pool from '../config/database.js';

export const getWordsByLevel = async (req, res) => {
  try {
    const { level } = req.query;
    const userId = req.user.id;

    if (!level || !['A1', 'A2', 'B1', 'B2', 'C1'].includes(level)) {
      return res.status(400).json({ error: 'Valid level (A1-C1) is required' });
    }

    // Get words with user progress
    const result = await pool.query(
      `SELECT 
        w.*,
        up.status,
        up.last_review,
        up.next_review,
        up.correct_count,
        up.incorrect_count,
        EXISTS(SELECT 1 FROM favorites f WHERE f.user_id = $1 AND f.word_id = w.id) as is_favorite
      FROM words w
      LEFT JOIN user_progress up ON w.id = up.word_id AND up.user_id = $1
      WHERE w.level = $2
      ORDER BY RANDOM()`,
      [userId, level]
    );

    res.json({ words: result.rows });
  } catch (error) {
    console.error('Get words error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateProgress = async (req, res) => {
  try {
    const { wordId, correct } = req.body;
    const userId = req.user.id;

    if (!wordId || typeof correct !== 'boolean') {
      return res.status(400).json({ error: 'wordId and correct (boolean) are required' });
    }

    // Check if progress exists
    const existingProgress = await pool.query(
      'SELECT * FROM user_progress WHERE user_id = $1 AND word_id = $2',
      [userId, wordId]
    );

    if (existingProgress.rows.length === 0) {
      // Create new progress entry
      const { calculateNextReview, getReviewStatus } = await import('../utils/srs.js');
      const { interval, easeFactor, nextReview } = calculateNextReview(correct);
      const status = getReviewStatus(correct ? 1 : 0, correct ? 0 : 1);

      await pool.query(
        `INSERT INTO user_progress 
        (user_id, word_id, status, last_review, next_review, interval_days, ease_factor, correct_count, incorrect_count)
        VALUES ($1, $2, $3, NOW(), $4, $5, $6, $7, $8)`,
        [userId, wordId, status, nextReview, interval, easeFactor, correct ? 1 : 0, correct ? 0 : 1]
      );
    } else {
      // Update existing progress
      const progress = existingProgress.rows[0];
      const { calculateNextReview, getReviewStatus } = await import('../utils/srs.js');
      const { interval, easeFactor, nextReview } = calculateNextReview(
        correct,
        progress.interval_days,
        parseFloat(progress.ease_factor)
      );

      const newCorrectCount = progress.correct_count + (correct ? 1 : 0);
      const newIncorrectCount = progress.incorrect_count + (correct ? 0 : 1);
      const status = getReviewStatus(newCorrectCount, newIncorrectCount);

      await pool.query(
        `UPDATE user_progress 
        SET status = $1, last_review = NOW(), next_review = $2, interval_days = $3, 
            ease_factor = $4, correct_count = $5, incorrect_count = $6
        WHERE user_id = $7 AND word_id = $8`,
        [status, nextReview, interval, easeFactor, newCorrectCount, newIncorrectCount, userId, wordId]
      );
    }

    res.json({ message: 'Progress updated successfully' });
  } catch (error) {
    console.error('Update progress error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getFavorites = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT w.*, f.created_at as favorited_at
      FROM favorites f
      JOIN words w ON f.word_id = w.id
      WHERE f.user_id = $1
      ORDER BY f.created_at DESC`,
      [userId]
    );

    res.json({ favorites: result.rows });
  } catch (error) {
    console.error('Get favorites error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const addFavorite = async (req, res) => {
  try {
    const { wordId } = req.body;
    const userId = req.user.id;

    if (!wordId) {
      return res.status(400).json({ error: 'wordId is required' });
    }

    // Check if already favorited
    const existing = await pool.query(
      'SELECT * FROM favorites WHERE user_id = $1 AND word_id = $2',
      [userId, wordId]
    );

    if (existing.rows.length > 0) {
      // Remove from favorites
      await pool.query(
        'DELETE FROM favorites WHERE user_id = $1 AND word_id = $2',
        [userId, wordId]
      );
      return res.json({ message: 'Removed from favorites', isFavorite: false });
    }

    // Add to favorites
    await pool.query(
      'INSERT INTO favorites (user_id, word_id) VALUES ($1, $2)',
      [userId, wordId]
    );

    res.json({ message: 'Added to favorites', isFavorite: true });
  } catch (error) {
    console.error('Add favorite error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
