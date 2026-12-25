import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMidtermFinalTrend,
  calculateCourseGrades,
  getCourseSeriesList,
  getGradeBadge,
  getNextBadgeInfo,
  normalizeCourseSeriesName,
  validateWeights,
} from './grades';
import { formatDate, getMonthGridDays, getWeekStartISO, isValidISODate } from './date';
import type { Assessment, Course, Semester } from '../types/studyflow';

function makeAssessment(overrides: Partial<Assessment> & { id: string; weight: number }): Assessment {
  return {
    ownerId: 'u1',
    semesterId: 's1',
    courseId: 'c1',
    name: overrides.id,
    type: 'homework',
    mode: 'individual',
    maxScore: 100,
    ...overrides,
  };
}

test('Case A: HW 90 (20%), Quiz 80 (20%), Midterm 70 (30%), Final ungraded=0 (30%)', () => {
  const list: Assessment[] = [
    makeAssessment({ id: 'a1', type: 'homework', weight: 20, actualScore: 90 }),
    makeAssessment({ id: 'a2', type: 'quiz', weight: 20, actualScore: 80 }),
    makeAssessment({ id: 'a3', type: 'midterm', weight: 30, actualScore: 70 }),
    makeAssessment({ id: 'a4', type: 'final', weight: 30 }),
  ];
  const res = calculateCourseGrades(list);
  assert.equal(res.currentScore, 55);
  assert.equal(res.gradedWeight, 70);
  assert.equal(res.finalScore, null);
  assert.equal(res.ungradedCount, 1);
  assert.equal(res.badge.label, '尚未通過');
});

test('Case B: Final graded 60 gives finalScore 73 and 非常好 badge', () => {
  const list: Assessment[] = [
    makeAssessment({ id: 'a1', type: 'homework', weight: 20, actualScore: 90 }),
    makeAssessment({ id: 'a2', type: 'quiz', weight: 20, actualScore: 80 }),
    makeAssessment({ id: 'a3', type: 'midterm', weight: 30, actualScore: 70 }),
    makeAssessment({ id: 'a4', type: 'final', weight: 30, actualScore: 60 }),
  ];
  const res = calculateCourseGrades(list);
  assert.equal(res.currentScore, 73);
  assert.equal(res.finalScore, 73);
  assert.equal(res.gradedWeight, 100);
  assert.equal(res.badge.label, '非常好');
});

test('Case C: No scores counts pending as 0 and returns 尚未通過 badge', () => {
  const list: Assessment[] = [
    makeAssessment({ id: 'a1', weight: 50 }),
    makeAssessment({ id: 'a2', weight: 50 }),
  ];
  const res = calculateCourseGrades(list);
  assert.equal(res.currentScore, 0);
  assert.equal(res.finalScore, null);
  assert.equal(res.gradedWeight, 0);
  assert.equal(res.badge.label, '尚未通過');
});

test('Case D: Weight modification recalculates immediately', () => {
  const list: Assessment[] = [
    makeAssessment({ id: 'a1', weight: 60, actualScore: 100 }),
    makeAssessment({ id: 'a2', weight: 40, actualScore: 50 }),
  ];
  assert.equal(calculateCourseGrades(list).currentScore, 80);
  list[0].weight = 20;
  list[1].weight = 80;
  assert.equal(calculateCourseGrades(list).currentScore, 60);
  assert.equal(calculateCourseGrades(list).badge.label, '通過');
});

test('Estimated scores do not overwrite actual currentScore (ungraded=0)', () => {
  const list: Assessment[] = [
    makeAssessment({ id: 'a1', weight: 50, actualScore: 80 }),
    makeAssessment({ id: 'a2', weight: 50, estimatedScore: 100 }),
  ];
  const res = calculateCourseGrades(list);
  assert.equal(res.currentScore, 40);
  assert.equal(res.estimatedScore, 90);
  assert.equal(res.finalScore, null);
  assert.equal(res.hasAnyEstimate, true);
});

test('Custom maxScore and invalid score guard (invalid counts as 0)', () => {
  const list: Assessment[] = [
    makeAssessment({ id: 'a1', weight: 50, maxScore: 50, actualScore: 45 }), // 90%
    makeAssessment({ id: 'a2', weight: 50, maxScore: 100, actualScore: 120 }), // invalid -> 0
  ];
  const res = calculateCourseGrades(list);
  assert.equal(res.currentScore, 45);
  assert.equal(res.hasInvalidScores, true);
  assert.equal(res.ungradedCount, 1);
});

test('Weight validation detects under, over, and complete', () => {
  assert.equal(validateWeights([{ weight: 40 }, { weight: 30 }]).status, 'under');
  assert.equal(validateWeights([{ weight: 60 }, { weight: 50 }]).status, 'over');
  assert.equal(validateWeights([{ weight: 25 }, { weight: 75 }]).status, 'complete');
});

test('Custom badge thresholds and next badge distance', () => {
  const thresholds = { excellentMin: 90, veryGoodMin: 75, passMin: 60 };
  assert.equal(getGradeBadge(85, thresholds).label, '非常好');
  assert.equal(getNextBadgeInfo(85, thresholds)?.pointsNeeded, 5);
  assert.equal(getGradeBadge(92, thresholds).label, '極好');
  assert.equal(getNextBadgeInfo(92, thresholds), null);
  assert.equal(getGradeBadge(55, thresholds).label, '尚未通過');
});

test('Date helpers format YYYY/MM/DD and build 42-cell month grid', () => {
  assert.equal(formatDate('2026-12-24', 'YYYY/MM/DD'), '2026/12/24');
  assert.equal(isValidISODate('2026-02-29'), false);
  assert.equal(isValidISODate('2026-12-24'), true);
  assert.equal(getWeekStartISO('2026-12-20'), '2026-12-14'); // Sunday -> Monday
  assert.equal(getMonthGridDays(2026, 11).length, 42);
});

test('normalizeCourseSeriesName groups (一)(二)(三), Roman, and Arabic suffixes', () => {
  assert.equal(normalizeCourseSeriesName('英文作文（一）'), '英文作文');
  assert.equal(normalizeCourseSeriesName('英文作文(二)'), '英文作文');
  assert.equal(normalizeCourseSeriesName('英文作文（三）'), '英文作文');
  assert.equal(normalizeCourseSeriesName('微積分 II'), '微積分');
  assert.equal(normalizeCourseSeriesName('微積分 (1)'), '微積分');
  assert.equal(normalizeCourseSeriesName('語言學'), '語言學');
});

test('buildMidtermFinalTrend includes ONLY midterm & final exams across semesters in order', () => {
  const semesters: Semester[] = [
    { id: 's1', ownerId: 'u1', academicYearName: '114 學年度', termType: 'first', name: '114 學年度第一學期', startDate: '2025-09-01', endDate: '2026-01-15', isCurrent: false },
    { id: 's2', ownerId: 'u1', academicYearName: '114 學年度', termType: 'second', name: '114 學年度第二學期', startDate: '2026-02-20', endDate: '2026-06-25', isCurrent: false },
    { id: 's3', ownerId: 'u1', academicYearName: '115 學年度', termType: 'first', name: '115 學年度第一學期', startDate: '2026-09-07', endDate: '2027-01-15', isCurrent: true },
  ];
  const courses: Course[] = [
    { id: 'c1', ownerId: 'u1', semesterId: 's1', name: '語言學（一）', passScore: 60, color: '#2563EB' },
    { id: 'c2', ownerId: 'u1', semesterId: 's2', name: '語言學（二）', passScore: 60, color: '#2563EB' },
    { id: 'c3', ownerId: 'u1', semesterId: 's3', name: '語言學（三）', passScore: 60, color: '#2563EB' },
    { id: 'c4', ownerId: 'u1', semesterId: 's3', name: '大一英文', passScore: 60, color: '#7C3AED' },
  ];
  const assessments: Assessment[] = [
    makeAssessment({ id: 'a1', semesterId: 's1', courseId: 'c1', type: 'homework', weight: 20, actualScore: 99 }), // excluded
    makeAssessment({ id: 'a2', semesterId: 's1', courseId: 'c1', type: 'midterm', weight: 40, actualScore: 70 }),
    makeAssessment({ id: 'a3', semesterId: 's1', courseId: 'c1', type: 'final', weight: 40, actualScore: 76 }),
    makeAssessment({ id: 'a4', semesterId: 's2', courseId: 'c2', type: 'quiz', weight: 20, actualScore: 50 }), // excluded
    makeAssessment({ id: 'a5', semesterId: 's2', courseId: 'c2', type: 'midterm', weight: 40, actualScore: 82 }),
    makeAssessment({ id: 'a6', semesterId: 's2', courseId: 'c2', type: 'final', weight: 40, actualScore: 88 }),
    makeAssessment({ id: 'a7', semesterId: 's3', courseId: 'c3', type: 'midterm', weight: 50, actualScore: 91 }),
    makeAssessment({ id: 'a8', semesterId: 's3', courseId: 'c3', type: 'final', weight: 50 }), // ungraded -> excluded
    makeAssessment({ id: 'a9', semesterId: 's3', courseId: 'c4', type: 'midterm', weight: 50, actualScore: 65 }), // different series
  ];

  assert.deepEqual(getCourseSeriesList(courses), ['大一英文', '語言學']);

  const lingTrend = buildMidtermFinalTrend(courses, semesters, assessments, '語言學');
  assert.equal(lingTrend.length, 5);
  assert.deepEqual(
    lingTrend.map((p) => p.shortLabel),
    ['114-1 期中', '114-1 期末', '114-2 期中', '114-2 期末', '115-1 期中']
  );
  assert.deepEqual(
    lingTrend.map((p) => p.score),
    [70, 76, 82, 88, 91]
  );
});

