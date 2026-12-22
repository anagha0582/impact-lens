export const pct = (rate: number | null, digits = 1): string =>
  rate === null ? "n/a" : `${(rate * 100).toFixed(digits)}%`;

export const bytes = (n: number): string =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`;

export const reasonText: Record<string, string> = {
  no_eligible_children: "no child was eligible for this comparison",
  insufficient_data: "fewer than 10 children are available for this comparison",
  no_sessions_held: "no sessions were held",
};

export const cohortLabel = (cohort: string): string => cohort;
