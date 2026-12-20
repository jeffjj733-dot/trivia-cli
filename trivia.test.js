'use strict';

// Run with: node --test   (or: npm test)
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULTS,
  questionBank,
  shuffle,
  buildQuiz,
  parseChoice,
  checkAnswer,
  buildResult,
  getVerdict,
  summarize,
  formatTime,
  parseConfig,
} = require('./trivia');

test('question bank is well formed', () => {
  questionBank.forEach((q) => {
    assert.equal(q.choices.length, 4, q.question);
    assert.ok(q.answer >= 0 && q.answer < q.choices.length, q.question);
    assert.equal(new Set(q.choices).size, q.choices.length, `duplicate choices: ${q.question}`);
  });
});

test('shuffle keeps every item and does not modify the input', () => {
  const input = [1, 2, 3, 4, 5, 6];
  const output = shuffle(input);
  assert.deepEqual(input, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...output].sort(), [1, 2, 3, 4, 5, 6]);
});

test('buildQuiz returns the requested number of unique questions', () => {
  const quiz = buildQuiz(questionBank, 6);
  assert.equal(quiz.length, 6);
  assert.equal(new Set(quiz.map((q) => q.question)).size, 6);
});

test('buildQuiz keeps the correct answer pointing at the right text', () => {
  const textByQuestion = Object.fromEntries(
    questionBank.map((q) => [q.question, q.choices[q.answer]])
  );
  // Repeat many times because the shuffle is random.
  for (let run = 0; run < 50; run++) {
    buildQuiz(questionBank, questionBank.length).forEach((q) => {
      assert.equal(q.choices[q.answer], textByQuestion[q.question]);
    });
  }
});

test('parseChoice accepts A-D in any case and ignores spaces', () => {
  assert.equal(parseChoice('a', 4), 0);
  assert.equal(parseChoice(' C ', 4), 2);
  assert.equal(parseChoice('d', 4), 3);
});

test('parseChoice rejects invalid input', () => {
  assert.equal(parseChoice('', 4), -1);
  assert.equal(parseChoice('E', 4), -1);
  assert.equal(parseChoice('ab', 4), -1);
  assert.equal(parseChoice('D', 3), -1); // only A-C exist
});

test('checkAnswer compares against the correct index', () => {
  const q = { answer: 2 };
  assert.equal(checkAnswer(q, 2), true);
  assert.equal(checkAnswer(q, 1), false);
});

test('buildResult handles correct, wrong and timed-out answers', () => {
  const q = { category: 'X', question: 'Q?', choices: ['a', 'b', 'c', 'd'], answer: 1 };

  const right = buildResult(q, 1, 2);
  assert.equal(right.correct, true);
  assert.equal(right.chosen, 'b');

  const wrong = buildResult(q, 3, 2);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.timedOut, false);
  assert.equal(wrong.chosen, 'd');

  const timedOut = buildResult(q, null, 15);
  assert.equal(timedOut.correct, false);
  assert.equal(timedOut.timedOut, true);
  assert.equal(timedOut.chosen, null);
  assert.equal(timedOut.correctText, 'b');
});

test('summarize totals the results correctly', () => {
  const results = [
    { category: 'A', correct: true, timedOut: false, seconds: 2 },
    { category: 'A', correct: false, timedOut: true, seconds: 15 },
    { category: 'B', correct: false, timedOut: false, seconds: 3 },
  ];
  const stats = summarize(results, 4, 30);

  assert.equal(stats.correct, 1);
  assert.equal(stats.wrong, 1);
  assert.equal(stats.timedOut, 1);
  assert.equal(stats.skipped, 1);
  assert.equal(stats.percent, 25);
  assert.equal(stats.totalSeconds, 30);
  assert.ok(Math.abs(stats.avgSeconds - 20 / 3) < 1e-9);
  assert.deepEqual(stats.byCategory, {
    A: { correct: 1, total: 2 },
    B: { correct: 0, total: 1 },
  });
  assert.equal(stats.missed.length, 2);
});

test('summarize copes with a game where nothing was answered', () => {
  const stats = summarize([], 5, 0);
  assert.equal(stats.percent, 0);
  assert.equal(stats.avgSeconds, 0);
  assert.equal(stats.skipped, 5);
});

test('getVerdict covers each score band', () => {
  assert.match(getVerdict(100), /Perfect/);
  assert.match(getVerdict(80), /Great/);
  assert.match(getVerdict(50), /Not bad/);
  assert.match(getVerdict(10), /study/);
});

test('formatTime formats seconds and minutes', () => {
  assert.equal(formatTime(45), '45s');
  assert.equal(formatTime(125), '2m 05s');
  assert.equal(formatTime(-3), '0s');
});

test('parseConfig returns defaults when no options are given', () => {
  assert.deepEqual(parseConfig([], 15), { ...DEFAULTS, help: false });
});

test('parseConfig reads short and long options', () => {
  const config = parseConfig(['-q', '5', '--time', '10', '-g', '60'], 15);
  assert.equal(config.questions, 5);
  assert.equal(config.questionTime, 10);
  assert.equal(config.gameTime, 60);
});

test('parseConfig recognises --help', () => {
  assert.equal(parseConfig(['--help'], 15).help, true);
});

test('parseConfig rejects bad input with a readable message', () => {
  assert.throws(() => parseConfig(['--nope'], 15), /Unknown option/);
  assert.throws(() => parseConfig(['-q'], 15), /whole number/);
  assert.throws(() => parseConfig(['-q', 'abc'], 15), /whole number/);
  assert.throws(() => parseConfig(['-t', '0'], 15), /whole number/);
  assert.throws(() => parseConfig(['-q', '2.5'], 15), /whole number/);
  assert.throws(() => parseConfig(['-q', '99'], 15), /at most 15/);
});
