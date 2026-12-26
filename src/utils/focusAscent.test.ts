import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampDurationMinutes,
  computeCareerRank,
  computeFocusProgress,
  computeTodayFocusMinutes,
  computeTotalFocusMinutes,
  formatFocusTime,
  getAscentStage,
  type FocusRecord,
} from './focusAscent.ts';

test('computeFocusProgress clamps cleanly between 0 and 1', () => {
  assert.equal(computeFocusProgress(0, 0), 0);
  assert.equal(computeFocusProgress(1500, 1500), 0);
  assert.equal(computeFocusProgress(1500, 750), 0.5);
  assert.equal(computeFocusProgress(1500, 0), 1);
  assert.equal(computeFocusProgress(1500, -10), 1);
  assert.equal(computeFocusProgress(1500, 2000), 0);
});

test('getAscentStage climbs through career milestones accurately', () => {
  assert.equal(getAscentStage(0).current.label, 'Foundation');
  assert.equal(getAscentStage(0.25).current.label, 'Momentum');
  assert.equal(getAscentStage(0.5).current.label, 'Craft');
  assert.equal(getAscentStage(0.8).current.label, 'Mastery');
  assert.equal(getAscentStage(1).current.label, 'Summit');
  assert.equal(getAscentStage(1).next, null);
});

test('formatFocusTime handles seconds, minutes, and hours', () => {
  assert.equal(formatFocusTime(0), '00:00');
  assert.equal(formatFocusTime(65), '01:05');
  assert.equal(formatFocusTime(1500), '25:00');
  assert.equal(formatFocusTime(3661), '1:01:01');
  assert.equal(formatFocusTime(-5), '00:00');
});

test('career rank and today minutes reflect real saved focus history', () => {
  const now = new Date('2026-12-25T15:00:00Z');
  const records: FocusRecord[] = [
    {
      id: '1',
      topic: 'Linear Algebra',
      durationMinutes: 25,
      completedMinutes: 25,
      distractions: 0,
      locked: true,
      completedAt: '2026-12-25T10:00:00Z',
    },
    {
      id: '2',
      topic: 'Calculus',
      durationMinutes: 45,
      completedMinutes: 45,
      distractions: 1,
      locked: true,
      completedAt: '2026-12-24T10:00:00Z',
    },
  ];

  assert.equal(computeTotalFocusMinutes(records), 70);
  assert.equal(computeTodayFocusMinutes(records, now), 25);

  const zeroRank = computeCareerRank(0);
  assert.equal(zeroRank.title, 'Base Camp');
  assert.equal(zeroRank.progressToNext, 0);

  const rank = computeCareerRank(70);
  assert.equal(rank.title, 'Apprentice');
  assert.ok(rank.progressToNext > 0.4 && rank.progressToNext < 0.5);

  assert.equal(computeCareerRank(1500).title, 'Trailblazer');
  assert.equal(computeCareerRank(1500).nextMinutes, null);
});

test('clampDurationMinutes keeps focus climbs within 5 to 180 minutes', () => {
  assert.equal(clampDurationMinutes(1), 5);
  assert.equal(clampDurationMinutes(25.4), 25);
  assert.equal(clampDurationMinutes(999), 180);
  assert.equal(clampDurationMinutes(Number.NaN), 25);
});
