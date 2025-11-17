import pool from '../config/database.js';

export const getDueWords = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT w.*, up.status, up.last_review, up.next_review, up.interval_days, up.correct_count, up.incorrect_count
      FROM user_progress up
      JOIN words w ON up.word_id = w.id
      WHERE up.user_id = $1 AND up.next_review <= NOW()
      ORDER BY up.next_review ASC
      LIMIT 20`,
      [userId]
    );

    res.json({ dueWords: result.rows, count: result.rows.length });
  } catch (error) {
    console.error('Get due words error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateReview = async (req, res) => {
  try {
    const { wordId, correct } = req.body;
    const userId = req.user.id;

    if (!wordId || typeof correct !== 'boolean') {
      return res.status(400).json({ error: 'wordId and correct (boolean) are required' });
    }

    // Get current progress
    const progressResult = await pool.query(
      'SELECT * FROM user_progress WHERE user_id = $1 AND word_id = $2',
      [userId, wordId]
    );

    if (progressResult.rows.length === 0) {
      return res.status(404).json({ error: 'Progress not found' });
    }

    const progress = progressResult.rows[0];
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

    res.json({ 
      message: 'Review updated successfully',
      nextReview,
      interval,
      status
    });
  } catch (error) {
    console.error('Update review error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
