import test from 'node:test';
import assert from 'node:assert/strict';
import { deduplicateQuestions, splitTextIntoBatches } from './batching';
import { parseSafeJson, validateDiagramSpec, validateLessonModule, validatePaperExtraction, validateQuizPayload } from './validators';
import { calculateStreakDays, computeProgressStats, computeTopicBreakdown } from './progress';
import { extractYouTubeVideoId, parseCaptionXml } from './youtube';

test('splitTextIntoBatches preserves short text in a single batch', () => {
  const input = '1. What is Newton’s second law?';
  const batches = splitTextIntoBatches(input, 500, 50);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].text, input);
  assert.equal(batches[0].index, 1);
  assert.equal(batches[0].total, 1);
});

test('splitTextIntoBatches chunks long text without losing the end', () => {
  const questions = Array.from({ length: 40 }, (_, i) => `Q${i + 1}. Explain concept ${i + 1} in detail with an example.`).join('\n\n');
  const batches = splitTextIntoBatches(questions, 450, 80);
  assert.ok(batches.length >= 4);
  assert.ok(batches[batches.length - 1].text.includes('Q40.'));
  assert.ok(batches[0].text.includes('Q1.'));
  for (let i = 0; i < batches.length; i++) {
    assert.equal(batches[i].index, i + 1);
    assert.equal(batches[i].total, batches.length);
  }
});

test('deduplicateQuestions removes overlapping duplicates while preserving distinct items', () => {
  const items = [
    { number: '1', text: 'Find the derivative of x^2 + 3x.' },
    { number: '2', text: 'Explain photosynthesis.' },
    { number: '2', text: 'Explain photosynthesis.' },
    { number: '3', text: 'Compute 5! + 2.' },
  ];
  const result = deduplicateQuestions(items);
  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((q) => q.number),
    ['1', '2', '3']
  );
});

test('parseSafeJson parses fenced JSON safely', () => {
  const raw = '```json\n{"title":"Cells","questions":[]}\n```';
  const parsed = parseSafeJson(raw) as { title: string };
  assert.equal(parsed.title, 'Cells');
});

test('validateQuizPayload accepts valid quiz and rejects empty question list', () => {
  const valid = validateQuizPayload({
    title: 'Kinematics Check',
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        topic: 'Velocity',
        prompt: 'What is the SI unit of velocity?',
        options: ['m/s', 'm/s^2', 'N', 'J'],
        correctAnswer: 'm/s',
        explanation: 'Velocity is displacement divided by time.',
        whyOthersWrong: { 'm/s^2': 'That is acceleration.' },
      },
    ],
  });
  assert.equal(valid.questions.length, 1);
  assert.equal(valid.questions[0].topic, 'Velocity');

  assert.throws(() => validateQuizPayload({ title: 'Empty', questions: [] }));
});

test('validateDiagramSpec strips dangling edges and adds fallback links if needed', () => {
  const spec = validateDiagramSpec(
    {
      title: 'Binary Search',
      type: 'algorithm',
      summary: 'Divide and conquer search.',
      nodes: [
        { id: 'n1', label: 'Start', detail: 'Set low and high', why: 'Defines range', kind: 'start', order: 1 },
        { id: 'n2', label: 'Midpoint', detail: 'Check mid element', why: 'Splits array in half', kind: 'step', order: 2 },
        { id: 'n3', label: 'Return', detail: 'Output index', why: 'Stops when found', kind: 'outcome', order: 3 },
      ],
      edges: [
        { from: 'n1', to: 'missing_node' },
        { from: 'n1', to: 'n1' },
      ],
    },
    'algorithm',
    'Binary Search'
  );
  assert.equal(spec.nodes.length, 3);
  assert.equal(spec.edges.length, 2); // fallback sequential edges
  assert.equal(spec.edges[0].from, 'n1');
  assert.equal(spec.edges[0].to, 'n2');
});

test('validatePaperExtraction keeps unreadable items with issue descriptions', () => {
  const parsed = validatePaperExtraction({
    questions: [
      { number: '1', text: 'Solve 2x + 3 = 7', category: 'numerical', status: 'readable' },
      { number: '2', text: 'Diagram question [cut off]', category: 'other', status: 'unreadable', issue: 'Bottom graph axis is cropped' },
    ],
    unreadableNotes: ['Page 2 right margin blurred'],
  });
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.questions[1].status, 'unreadable');
  assert.equal(parsed.unreadableNotes.length, 1);
});

test('calculateStreakDays counts consecutive active days accurately', () => {
  const now = new Date('2026-12-25T12:00:00.000Z');
  const dates = [
    '2026-12-25T09:00:00.000Z',
    '2026-12-24T18:00:00.000Z',
    '2026-12-23T08:00:00.000Z',
    '2026-12-20T08:00:00.000Z',
  ];
  assert.equal(calculateStreakDays(dates, now), 3);
  assert.equal(calculateStreakDays([], now), 0);
});

test('computeTopicBreakdown and computeProgressStats detect weak concepts truthfully', () => {
  const { topicBreakdown, weakConcepts } = computeTopicBreakdown(
    [
      { id: '1', topic: 'Optics' },
      { id: '2', topic: 'Optics' },
      { id: '3', topic: 'Mechanics' },
    ],
    [
      { questionId: '1', score: 0 },
      { questionId: '2', score: 0.5 },
      { questionId: '3', score: 1 },
    ]
  );
  assert.deepEqual(weakConcepts, ['Optics']);
  assert.equal(topicBreakdown.find((t) => t.topic === 'Mechanics')?.accuracy, 100);

  const emptyStats = computeProgressStats({
    sessions: [],
    quizzes: [],
    threads: [],
    diagrams: [],
  });
  assert.equal(emptyStats.averageAccuracy, null);
  assert.equal(emptyStats.streakDays, 0);
  assert.equal(emptyStats.nextStudySuggestion, null);
});

test('extractYouTubeVideoId validates allowed hosts and rejects untrusted URLs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/abcDEF12345'), 'abcDEF12345');
  assert.equal(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('http://127.0.0.1:3000/api/health'), null);
});

test('parseCaptionXml decodes entities and removes tags into readable text', () => {
  const xml =
    '<transcript><text start="0" dur="2">Energy is &amp; stays conserved.</text><text start="2" dur="2">Force = mass &#215; acceleration.</text></transcript>';
  const text = parseCaptionXml(xml);
  assert.ok(text.includes('Energy is & stays conserved.'));
  assert.ok(text.includes('Force = mass × acceleration.'));
  assert.ok(!text.includes('<text'));
});

test('validateLessonModule sanitizes prerequisite IDs and keeps check questions intact', () => {
  const mod = validateLessonModule(
    {
      title: 'Binary Search Deep Dive',
      overview: 'Learn how sorted order cuts work in half.',
      estimatedMinutes: 10,
      concepts: [
        {
          id: 'sorted',
          order: 1,
          title: 'Sorted Precondition',
          prerequisiteIds: ['ghost'],
          summary: 'Binary search needs sorted data.',
          whyItWorks: 'Order lets us discard half safely.',
          example: '[2, 5, 8, 12, 19]',
          misconception: 'Works on unsorted arrays.',
          checkQuestion: {
            prompt: 'Why must the input array be sorted?',
            options: ['To safely discard half each step', 'To use less memory'],
            correctAnswer: 'To safely discard half each step',
            explanation: 'Comparing against the midpoint only rules out one side if order holds.',
          },
        },
        {
          id: 'mid',
          order: 2,
          title: 'Midpoint Halving',
          prerequisiteIds: ['sorted'],
          summary: 'Compare target against the middle element.',
          whyItWorks: 'Cuts search space by 2 every iteration.',
          example: 'low = 0, high = 4, mid = 2',
          misconception: 'Midpoint always hits immediately.',
          checkQuestion: {
            prompt: 'What is the time complexity?',
            options: ['O(log n)', 'O(n)'],
            correctAnswer: 'O(log n)',
            explanation: 'Halving repeats log₂(n) times.',
          },
        },
      ],
    },
    { sourceKind: 'topic', sourceLabel: 'Binary Search', chunkCount: 1, totalCharsProcessed: 13 }
  );

  assert.equal(mod.concepts.length, 2);
  assert.deepEqual(mod.concepts[0].prerequisiteIds, []);
  assert.deepEqual(mod.concepts[1].prerequisiteIds, ['sorted']);
  assert.equal(mod.concepts[0].checkQuestion.options.length, 2);
});

test('parseCaptionXml supports YouTube srv3 <p> captions and avoids double-decoding &amp;lt;', () => {
  const srv3 =
    '<timedtext><body><p t="0" d="1000"><s>Compare</s> <s>a &amp;lt; b</s></p><p t="1000" d="1000">Next sentence.</p></body></timedtext>';
  const text = parseCaptionXml(srv3);
  assert.ok(text.includes('Compare a &lt; b'));
  assert.ok(!text.includes('<s>'));
  assert.ok(text.includes('Next sentence.'));
});

test('validators deduplicate colliding IDs and align MCQ correctAnswer strings', () => {
  const quiz = validateQuizPayload({
    title: 'Dedup Check',
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        topic: 'Algorithms',
        prompt: 'First question?',
        options: ['O(1)', 'O(n)', 'O(log n)', 'O(n^2)'],
        correctAnswer: 'C',
        explanation: 'Binary search halves the range.',
      },
      {
        id: 'q1',
        type: 'true_false',
        topic: 'Algorithms',
        prompt: 'Second question?',
        correctAnswer: 'false',
        explanation: 'Statement is false.',
      },
    ],
  });
  assert.equal(quiz.questions.length, 2);
  assert.notEqual(quiz.questions[0].id, quiz.questions[1].id);
  assert.equal(quiz.questions[0].correctAnswer, 'O(log n)');
  assert.equal(quiz.questions[1].correctAnswer, 'False');

  const diag = validateDiagramSpec(
    {
      title: 'Collision Check',
      type: 'flowchart',
      summary: 'Test duplicate ids',
      nodes: [
        { id: 'node-2', label: 'A', detail: 'd', why: 'w', kind: 'start', order: 1 },
        { id: 'node-2', label: 'B', detail: 'd', why: 'w', kind: 'outcome', order: 2 },
      ],
      edges: [],
    },
    'flowchart',
    'Collision Check'
  );
  assert.equal(diag.nodes.length, 2);
  assert.notEqual(diag.nodes[0].id, diag.nodes[1].id);
});

test('computeProgressStats counts lessons toward streak and First Step milestone', () => {
  const now = new Date('2026-12-25T12:00:00.000Z');
  const stats = computeProgressStats({
    sessions: [],
    quizzes: [],
    threads: [],
    diagrams: [],
    lessons: [
      {
        id: 'lesson-1',
        title: 'Intro',
        sourceKind: 'topic',
        sourceLabel: 'Intro',
        overview: 'Overview',
        estimatedMinutes: 5,
        chunkCount: 1,
        totalCharsProcessed: 100,
        concepts: [],
        createdAt: '2026-12-25T08:00:00.000Z',
        updatedAt: '2026-12-25T08:00:00.000Z',
      },
    ],
    now,
  });
  assert.equal(stats.totalLessons, 1);
  assert.equal(stats.streakDays, 1);
  assert.equal(stats.achievements.find((a) => a.id === 'first-session')?.unlocked, true);
});

