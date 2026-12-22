export interface Issue {
  row: number | null;
  column: string | null;
  code: string;
  severity: "error" | "warning";
  message: string;
  suggestion?: string;
}

export interface AttendanceMetric {
  sessions_attended: number;
  sessions_held: number;
  n: number;
  rate: number | null;
  reason_code?: string;
}

export interface AttendanceGroup extends AttendanceMetric {
  school?: string;
  cohort?: string;
  grade?: number;
  month?: string;
}

export interface CoverageMetric {
  assessed: number;
  missed: number;
  numerator: number;
  denominator: number;
  n: number;
  rate: number | null;
  reason_code?: string;
}

export interface CoverageGroup extends CoverageMetric {
  school: string;
  cohort: string;
}

export interface LevelChangeDistribution {
  declined: number;
  unchanged: number;
  plus_1: number;
  plus_2_or_more: number;
}

export interface LearningMetric {
  paired_children: number;
  paired_at_ceiling: number;
  eligible_below_ceiling: number;
  gained: number;
  numerator: number;
  denominator: number;
  improvement_rate: number | null;
  level_change_distribution: LevelChangeDistribution;
  reason_code?: string;
}

export interface LearningGroup extends LearningMetric {
  school?: string;
  cohort?: string;
  grade?: number;
}

export interface AttendanceComparisonGroup {
  rate: number | null;
  n: number;
  reason_code?: string;
}

export interface AttritionMetric {
  endline_due: number;
  endline_missed: number;
  endline_assessed: number;
  numerator: number;
  denominator: number;
  n: number;
  missing_share: number | null;
  reason_code?: string;
  attendance_comparison: {
    all_enrolled_months: {
      missed: AttendanceComparisonGroup;
      assessed: AttendanceComparisonGroup;
    };
    last_three_months: {
      missed: AttendanceComparisonGroup;
      assessed: AttendanceComparisonGroup;
    };
  };
}

export interface AttritionGroup extends AttritionMetric {
  school?: string;
  cohort?: string;
  grade?: number;
}

export interface FindingsAvailable {
  endline_month: string | null;
  reason_code?: string;
  schedule_flags: { code: string; children: number }[];
  attendance: {
    overall: AttendanceMetric;
    by_school: AttendanceGroup[];
    by_school_month: AttendanceGroup[];
    by_school_cohort: AttendanceGroup[];
    period_comparison: {
      period: string;
      months: string[];
      overall: AttendanceMetric;
      by_school_cohort: AttendanceGroup[];
    }[];
  };
  assessment_coverage: {
    baseline: { overall: CoverageMetric; by_school_cohort: CoverageGroup[] };
    endline: { overall: CoverageMetric; by_school_cohort: CoverageGroup[] };
  };
  learning: {
    overall: LearningMetric;
    by_school_cohort: LearningGroup[];
    by_cohort: LearningGroup[];
    by_grade: LearningGroup[];
  };
  attrition: {
    overall: AttritionMetric;
    by_school: AttritionGroup[];
    by_school_cohort: AttritionGroup[];
  };
}

export interface AnalyzeResponse {
  file: {
    rows_read: number;
    rows_valid: number;
    rows_excluded: number;
    affected_children: number;
  };
  validation: { issues: Issue[]; summary_by_code: Record<string, number> };
  findings: FindingsAvailable;
}
