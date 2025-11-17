// Spaced Repetition System (SRS) - Ebbinghaus-based algorithm

export function calculateNextReview(correct, currentInterval = 1, easeFactor = 2.5) {
  let newInterval;
  let newEaseFactor = easeFactor;

  if (correct) {
    // Correct answer: increase interval
    newInterval = Math.round(currentInterval * easeFactor);
    newEaseFactor = Math.min(easeFactor + 0.1, 3.0); // Max ease factor 3.0
  } else {
    // Wrong answer: reset to 1 day
    newInterval = 1;
    newEaseFactor = Math.max(easeFactor - 0.2, 1.3); // Min ease factor 1.3
  }

  // Calculate next review date
  const nextReviewDate = new Date();
  nextReviewDate.setDate(nextReviewDate.getDate() + newInterval);

  return {
    interval: newInterval,
    easeFactor: newEaseFactor,
    nextReview: nextReviewDate
  };
}

export function getReviewStatus(correctCount, incorrectCount) {
  const totalReviews = correctCount + incorrectCount;
  
  if (totalReviews === 0) {
    return 'learning';
  }
  
  const accuracy = correctCount / totalReviews;
  
  if (accuracy >= 0.8 && correctCount >= 3) {
    return 'learned';
  } else if (totalReviews > 0) {
    return 'reviewing';
  }
  
  return 'learning';
}
