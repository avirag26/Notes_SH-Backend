/**
 * Rating aggregates for a note.
 *
 * `ratingScore` is a Bayesian average used for "Top rated" sorting: it pulls averages with few
 * reviews toward a neutral prior, so one 5★ review doesn't outrank many 4-4.5★ reviews.
 */
const PRIOR_MEAN = 3.5;
const PRIOR_WEIGHT = 3;

export function ratingAggregates(sum: number, count: number) {
  const ratingAverage = count ? Math.round((sum / count) * 10) / 10 : 0;
  const ratingScore = count ? Math.round(((sum + PRIOR_MEAN * PRIOR_WEIGHT) / (count + PRIOR_WEIGHT)) * 1000) / 1000 : 0;
  return { ratingAverage, ratingCount: count, ratingScore };
}
