# yearInReview feature

Fullscreen "Your year in review" story dialog (`YearInReviewDialog`) rebuilt from `YearInReviewDialog-*.js`.

- `YearInReviewDialog.tsx`: story slides (sessions, repositories/habits, models, busiest day, identity, overview), share card SVG and share menu. All numbers come from the backend `get_year_in_review` command, computed from real local sessions/messages/workspaces and GitHub counts when signed in; with no data it shows the real empty state.
- `YearInReviewArtwork.tsx`: slide artwork kinds (`sessions`, `days`, `conversation`, `repositories`, `models`, `busiest-day`, `time`, `loading`).
- `YearInReviewSnow.tsx`: snowfall overlay with the original CSS-module class names (`_snow_a4omp_13` etc.) from `year-in-review-snow.css` (formerly `YearInReviewSnow-Cp-6J0zf.css`).
- `yearInReviewModel.ts`: model name normalization, counters, date/time formatting, activity stats and slide helpers.
