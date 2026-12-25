import {
  DEFAULT_BADGE_THRESHOLDS,
  type Assessment,
  type AssessmentType,
  type BadgeLevel,
  type BadgeThresholds,
  type Course,
  type Semester,
} from '../types/studyflow';

export interface GradeBadgeInfo {
  level: BadgeLevel;
  label: string;
  bgClass: string;
  textClass: string;
  dotColor: string;
}

export interface WeightValidationResult {
  totalWeight: number;
  status: 'complete' | 'under' | 'over';
  diff: number;
  message: string;
}

export interface NextBadgeInfo {
  nextLabel: string;
  targetScore: number;
  pointsNeeded: number;
}

export interface CourseGradeSummary {
  currentScore: number | null;
  finalScore: number | null;
  estimatedScore: number | null;
  gradedWeight: number;
  totalWeight: number;
  ungradedCount: number;
  gradedCount: number;
  weightStatus: WeightValidationResult;
  hasInvalidScores: boolean;
  hasAnyEstimate: boolean;
  badge: GradeBadgeInfo;
  finalBadge: GradeBadgeInfo;
  estimatedBadge: GradeBadgeInfo;
  nextBadge: NextBadgeInfo | null;
  nextUpcomingAssessment: Assessment | null;
  typeAverages: { type: AssessmentType; average: number; count: number; totalWeight: number }[];
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function isValidScoreValue(score: unknown, maxScore: number): score is number {
  return (
    typeof score === 'number' &&
    Number.isFinite(score) &&
    maxScore > 0 &&
    score >= 0 &&
    score <= maxScore
  );
}

export function validateWeights(assessments: Pick<Assessment, 'weight'>[]): WeightValidationResult {
  const totalWeight = round2(
    assessments.reduce((sum, item) => {
      const w = typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight >= 0 ? item.weight : 0;
      return sum + w;
    }, 0)
  );
  const diff = round2(totalWeight - 100);

  if (Math.abs(diff) < 0.01) {
    return {
      totalWeight: 100,
      status: 'complete',
      diff: 0,
      message: '比重合計 100%',
    };
  }
  if (totalWeight > 100) {
    return {
      totalWeight,
      status: 'over',
      diff,
      message: `比重超出 ${diff}%（目前 ${totalWeight}%）`,
    };
  }
  return {
    totalWeight,
    status: 'under',
    diff: round2(100 - totalWeight),
    message: `尚缺 ${round2(100 - totalWeight)}%（目前 ${totalWeight}%）`,
  };
}

export function getGradeBadge(
  score: number | null,
  thresholds: BadgeThresholds = DEFAULT_BADGE_THRESHOLDS
): GradeBadgeInfo {
  if (score === null || !Number.isFinite(score)) {
    return {
      level: 'pending',
      label: '待評分',
      bgClass: 'bg-slate-100',
      textClass: 'text-slate-600',
      dotColor: '#94A3B8',
    };
  }
  if (score >= thresholds.excellentMin) {
    return {
      level: 'excellent',
      label: '極好',
      bgClass: 'bg-violet-50',
      textClass: 'text-violet-700',
      dotColor: '#7C3AED',
    };
  }
  if (score >= thresholds.veryGoodMin) {
    return {
      level: 'very_good',
      label: '非常好',
      bgClass: 'bg-blue-50',
      textClass: 'text-blue-700',
      dotColor: '#2563EB',
    };
  }
  if (score >= thresholds.passMin) {
    return {
      level: 'pass',
      label: '通過',
      bgClass: 'bg-emerald-50',
      textClass: 'text-emerald-700',
      dotColor: '#16A34A',
    };
  }
  return {
    level: 'failing',
    label: '尚未通過',
    bgClass: 'bg-rose-50',
    textClass: 'text-rose-700',
    dotColor: '#DC2626',
  };
}

export function getNextBadgeInfo(
  score: number | null,
  thresholds: BadgeThresholds = DEFAULT_BADGE_THRESHOLDS
): NextBadgeInfo | null {
  if (score === null || !Number.isFinite(score)) return null;
  if (score >= thresholds.excellentMin) return null;
  if (score >= thresholds.veryGoodMin) {
    return {
      nextLabel: '極好',
      targetScore: thresholds.excellentMin,
      pointsNeeded: round2(thresholds.excellentMin - score),
    };
  }
  if (score >= thresholds.passMin) {
    return {
      nextLabel: '非常好',
      targetScore: thresholds.veryGoodMin,
      pointsNeeded: round2(thresholds.veryGoodMin - score),
    };
  }
  return {
    nextLabel: '通過',
    targetScore: thresholds.passMin,
    pointsNeeded: round2(thresholds.passMin - score),
  };
}

export function calculateCourseGrades(
  assessments: Assessment[],
  thresholds: BadgeThresholds = DEFAULT_BADGE_THRESHOLDS,
  todayISO?: string
): CourseGradeSummary {
  const weightStatus = validateWeights(assessments);

  let gradedWeightedSum = 0;
  let gradedWeight = 0;
  let gradedCount = 0;
  let ungradedCount = 0;
  let hasInvalidScores = false;

  let estimatedWeightedSum = 0;
  let hasAnyEstimate = false;

  const typeBuckets = new Map<AssessmentType, { pctSum: number; count: number; totalWeight: number }>();

  for (const item of assessments) {
    const w = typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight >= 0 ? item.weight : 0;
    const max = typeof item.maxScore === 'number' && Number.isFinite(item.maxScore) && item.maxScore > 0 ? item.maxScore : 100;

    const hasActual = item.actualScore !== undefined && item.actualScore !== null;
    const hasEst = item.estimatedScore !== undefined && item.estimatedScore !== null;

    const bucket = typeBuckets.get(item.type) ?? { pctSum: 0, count: 0, totalWeight: 0 };
    bucket.count += 1;
    bucket.totalWeight += w;

    if (hasActual) {
      if (!isValidScoreValue(item.actualScore, max)) {
        hasInvalidScores = true;
        ungradedCount += 1;
      } else {
        const pct = (item.actualScore / max) * 100;
        gradedCount += 1;
        if (w > 0) {
          gradedWeightedSum += pct * w;
          gradedWeight += w;
          estimatedWeightedSum += pct * w;
        }
        bucket.pctSum += pct;
      }
    } else {
      // Pending / ungraded items strictly count as 0 points
      ungradedCount += 1;
      if (hasEst && isValidScoreValue(item.estimatedScore, max)) {
        hasAnyEstimate = true;
        const pct = (item.estimatedScore / max) * 100;
        if (w > 0) {
          estimatedWeightedSum += pct * w;
        }
      }
    }
    typeBuckets.set(item.type, bucket);
  }

  const roundedGradedWeight = round2(gradedWeight);
  const totalWeightRaw = assessments.reduce((sum, item) => {
    const w = typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight >= 0 ? item.weight : 0;
    return sum + w;
  }, 0);

  // Current score: pending/ungraded items always count as 0 over total weight
  const currentScore =
    totalWeightRaw > 0 ? round2(gradedWeightedSum / totalWeightRaw) : 0;

  // Final score: only when every item is graded, weight sum is 100%, and there is at least 1 item
  const allGraded = assessments.length > 0 && ungradedCount === 0 && !hasInvalidScores;
  const finalScore =
    allGraded && weightStatus.status === 'complete' && gradedWeight > 0
      ? round2(gradedWeightedSum / 100)
      : null;

  // Estimated score: combines actual scores + user's estimated scores; ungraded without estimate count as 0
  const estimatedScore =
    hasAnyEstimate && totalWeightRaw > 0
      ? round2(estimatedWeightedSum / totalWeightRaw)
      : currentScore;

  // Upcoming ungraded or future assessment
  const dated = assessments
    .filter((a) => !!a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date!))
    .filter((a) => (todayISO ? a.date! >= todayISO : true) || a.actualScore === undefined || a.actualScore === null)
    .sort((a, b) => (a.date! > b.date! ? 1 : -1));
  const nextUpcomingAssessment =
    dated.find((a) => (todayISO ? a.date! >= todayISO : true)) ??
    dated.find((a) => a.actualScore === undefined || a.actualScore === null) ??
    null;

  const typeAverages = Array.from(typeBuckets.entries()).map(([type, data]) => ({
    type,
    average: round2(data.pctSum / data.count),
    count: data.count,
    totalWeight: round2(data.totalWeight),
  }));

  const effectiveScore = finalScore !== null ? finalScore : currentScore;

  return {
    currentScore,
    finalScore,
    estimatedScore,
    gradedWeight: roundedGradedWeight,
    totalWeight: weightStatus.totalWeight,
    ungradedCount,
    gradedCount,
    weightStatus,
    hasInvalidScores,
    hasAnyEstimate,
    badge: getGradeBadge(effectiveScore, thresholds),
    finalBadge: getGradeBadge(finalScore, thresholds),
    estimatedBadge: getGradeBadge(estimatedScore, thresholds),
    nextBadge: getNextBadgeInfo(effectiveScore, thresholds),
    nextUpcomingAssessment,
    typeAverages,
  };
}

/**
 * Strips trailing multi-semester part suffixes such as （一）、(二)、(III)、（上）、II、1
 * so cross-semester courses group under a single series name.
 */
export function normalizeCourseSeriesName(name: string): string {
  const trimmed = name.trim();
  const stripped = trimmed
    .replace(/\s*[（(]\s*(?:[一二三四五六七八九十]+|[IVXivx]{1,4}|[1-9]|上|下|甲|乙)\s*[）)]\s*$/, '')
    .replace(/\s+(?:IV|III|II|I|V|[一二三四五六七八九十]|[1-9]|上|下)\s*$/i, '')
    .trim();
  return stripped || trimmed;
}

export function formatShortSemesterName(semesterName: string): string {
  const yearMatch = semesterName.match(/(\d{2,3})\s*學年度/);
  if (yearMatch) {
    const year = yearMatch[1];
    if (semesterName.includes('第一') || semesterName.includes('上')) return `${year}-1`;
    if (semesterName.includes('第二') || semesterName.includes('下')) return `${year}-2`;
    if (semesterName.includes('暑')) return `${year}-暑`;
    return year;
  }
  return semesterName.slice(0, 8);
}

export interface MidtermFinalTrendPoint {
  id: string;
  label: string;
  shortLabel: string;
  semesterName: string;
  courseName: string;
  seriesName: string;
  examType: 'midterm' | 'final';
  examLabel: '期中' | '期末';
  score: number;
  date: string;
}

export function getCourseSeriesList(courses: Course[]): string[] {
  const set = new Set<string>();
  for (const c of courses) {
    const s = normalizeCourseSeriesName(c.name);
    if (s) set.add(s);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
}

/**
 * Builds the grade trend strictly containing ONLY graded midterm & final exams,
 * spanning cross-semester courses belonging to the same series (e.g. （一）（二）（三）).
 */
export function buildMidtermFinalTrend(
  courses: Course[],
  semesters: Semester[],
  assessments: Assessment[],
  seriesFilter?: string
): MidtermFinalTrendPoint[] {
  const semMap = new Map(semesters.map((s) => [s.id, s]));
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const points: (MidtermFinalTrendPoint & { sortSem: string; sortExam: number })[] = [];

  for (const a of assessments) {
    if (a.type !== 'midterm' && a.type !== 'final') continue;
    const course = courseMap.get(a.courseId);
    if (!course) continue;
    const seriesName = normalizeCourseSeriesName(course.name);
    if (seriesFilter && seriesFilter !== 'all' && seriesName !== seriesFilter) continue;

    const max = typeof a.maxScore === 'number' && a.maxScore > 0 ? a.maxScore : 100;
    if (!isValidScoreValue(a.actualScore, max)) continue;

    const sem = semMap.get(course.semesterId);
    const semName = sem?.name || '未分類學期';
    const shortSem = formatShortSemesterName(semName);
    const examLabel = a.type === 'midterm' ? '期中' : '期末';
    const pct = round2((a.actualScore / max) * 100);

    points.push({
      id: a.id,
      label: `${course.name} ${examLabel}`,
      shortLabel:
        seriesFilter && seriesFilter !== 'all'
          ? `${shortSem} ${examLabel}`
          : `${course.name.slice(0, 6)} ${examLabel}`,
      semesterName: semName,
      courseName: course.name,
      seriesName,
      examType: a.type,
      examLabel,
      score: pct,
      date: a.date || '',
      sortSem: sem?.startDate || sem?.name || '9999-99-99',
      sortExam: a.type === 'midterm' ? 0 : 1,
    });
  }

  points.sort((x, y) => {
    if (x.sortSem !== y.sortSem) return x.sortSem.localeCompare(y.sortSem);
    if (x.courseName !== y.courseName) return x.courseName.localeCompare(y.courseName, 'zh-Hant');
    if (x.sortExam !== y.sortExam) return x.sortExam - y.sortExam;
    return x.date.localeCompare(y.date);
  });

  return points.map(({ sortSem: _s, sortExam: _e, ...rest }) => rest);
}

