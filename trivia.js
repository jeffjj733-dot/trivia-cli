#!/usr/bin/env node
'use strict';

/**
 * CLI Trivia Game
 *
 * Usage:   node trivia.js [options]
 * Help:    node trivia.js --help
 *
 * The file has three parts:
 *   1. Data       - the question bank and default settings
 *   2. Game logic - small pure functions (no printing, easy to test)
 *   3. CLI        - input/output, timers and the game loop
 *
 * JavaScript features used: functions, loops, arrays, objects,
 * array methods (map, filter, reduce, forEach), async/await and timers
 * (setTimeout for time limits, setInterval for the live countdown).
 */

const readline = require('readline');

// ---------------------------------------------------------------------------
// 1. DATA
// ---------------------------------------------------------------------------

/** Default settings. Each can be overridden from the command line. */
const DEFAULTS = Object.freeze({
  questions: 8, // number of questions per game
  questionTime: 15, // seconds allowed per question
  gameTime: 120, // seconds allowed for the whole game
});

const CHOICE_LABELS = ['A', 'B', 'C', 'D'];
const LOW_TIME_SECONDS = 5; // the countdown turns red at or below this
const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // menu prompts wait up to 10 minutes

/**
 * Each question is an object:
 *   category {string}   - topic, used in the per-category results
 *   question {string}   - the text shown to the player
 *   choices  {string[]} - four possible answers
 *   answer   {number}   - index of the correct entry in `choices`
 */
const questionBank = [
  {
    category: 'JavaScript',
    question: 'Which keyword declares a variable that cannot be reassigned?',
    choices: ['var', 'let', 'const', 'static'],
    answer: 2,
  },
  {
    category: 'JavaScript',
    question: 'What does Array.prototype.map() return?',
    choices: ['The original array, modified', 'A new array', 'A single value', 'undefined'],
    answer: 1,
  },
  {
    category: 'JavaScript',
    question: 'What is the result of typeof null?',
    choices: ["'null'", "'undefined'", "'object'", "'number'"],
    answer: 2,
  },
  {
    category: 'JavaScript',
    question: 'Which function schedules code to run once after a delay?',
    choices: ['setInterval', 'setTimeout', 'setImmediate', 'delay'],
    answer: 1,
  },
  {
    category: 'Web',
    question: 'Which HTML tag creates a hyperlink?',
    choices: ['<link>', '<a>', '<href>', '<url>'],
    answer: 1,
  },
  {
    category: 'Web',
    question: 'What does CSS stand for?',
    choices: [
      'Computer Style Sheets',
      'Creative Style System',
      'Cascading Style Sheets',
      'Colorful Style Sheets',
    ],
    answer: 2,
  },
  {
    category: 'Science',
    question: 'What is the chemical symbol for gold?',
    choices: ['Ag', 'Gd', 'Go', 'Au'],
    answer: 3,
  },
  {
    category: 'Science',
    question: 'Which planet is known as the Red Planet?',
    choices: ['Venus', 'Mars', 'Jupiter', 'Mercury'],
    answer: 1,
  },
  {
    category: 'Science',
    question: 'How many bones are in the adult human body?',
    choices: ['186', '206', '226', '256'],
    answer: 1,
  },
  {
    category: 'Geography',
    question: 'What is the capital city of Kenya?',
    choices: ['Mombasa', 'Kisumu', 'Nairobi', 'Nakuru'],
    answer: 2,
  },
  {
    category: 'Geography',
    question: 'Which is the longest river in Africa?',
    choices: ['Congo', 'Niger', 'Zambezi', 'Nile'],
    answer: 3,
  },
  {
    category: 'Geography',
    question: 'Which is the largest ocean on Earth?',
    choices: ['Atlantic', 'Indian', 'Pacific', 'Arctic'],
    answer: 2,
  },
  {
    category: 'General',
    question: 'How many continents are there?',
    choices: ['5', '6', '7', '8'],
    answer: 2,
  },
  {
    category: 'General',
    question: 'In which year did the first human land on the Moon?',
    choices: ['1959', '1969', '1979', '1989'],
    answer: 1,
  },
  {
    category: 'General',
    question: 'What is the largest mammal on Earth?',
    choices: ['African elephant', 'Blue whale', 'Giraffe', 'Hippopotamus'],
    answer: 1,
  },
];

// ---------------------------------------------------------------------------
// 2. GAME LOGIC (pure functions: same input always gives the same output)
// ---------------------------------------------------------------------------

/**
 * Shuffle an array with the Fisher-Yates algorithm.
 * @param {Array} array - Items to shuffle. It is not modified.
 * @returns {Array} A new, shuffled array.
 */
function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Pick random questions and shuffle each question's choices.
 * @param {Object[]} bank - The full list of questions.
 * @param {number} count - How many questions to pick.
 * @returns {Object[]} Questions in the same shape as the bank, with
 *   `answer` updated to match the shuffled choices.
 */
function buildQuiz(bank, count) {
  return shuffle(bank)
    .slice(0, count)
    .map((q) => {
      const order = shuffle(q.choices.map((_, index) => index));
      return {
        category: q.category,
        question: q.question,
        choices: order.map((i) => q.choices[i]),
        answer: order.indexOf(q.answer),
      };
    });
}

/**
 * Turn what the player typed into a choice index.
 * @param {string} input - Raw text, e.g. " b ".
 * @param {number} choiceCount - How many choices the question has.
 * @returns {number} Index 0..choiceCount-1, or -1 if the input is not valid.
 */
function parseChoice(input, choiceCount) {
  return CHOICE_LABELS.slice(0, choiceCount).indexOf(String(input).trim().toUpperCase());
}

/**
 * Check a player's answer.
 * @param {Object} question - A question object.
 * @param {number} choiceIndex - The index the player picked.
 * @returns {boolean} True if the choice is the correct one.
 */
function checkAnswer(question, choiceIndex) {
  return choiceIndex === question.answer;
}

/**
 * Build the result object stored for one question.
 * @param {Object} question - The question that was asked.
 * @param {number|null} choiceIndex - The picked index, or null if time ran out.
 * @param {number} seconds - How long the player took.
 * @returns {{question: string, category: string, chosen: (string|null),
 *   correctText: string, correct: boolean, timedOut: boolean,
 *   seconds: number}}
 */
function buildResult(question, choiceIndex, seconds) {
  const timedOut = choiceIndex === null;
  return {
    question: question.question,
    category: question.category,
    chosen: timedOut ? null : question.choices[choiceIndex],
    correctText: question.choices[question.answer],
    correct: !timedOut && checkAnswer(question, choiceIndex),
    timedOut,
    seconds,
  };
}

/**
 * Pick a closing message for the player's score.
 * @param {number} percent - Score from 0 to 100.
 * @returns {string} A short verdict.
 */
function getVerdict(percent) {
  if (percent === 100) return '🏆 Perfect score! Outstanding!';
  if (percent >= 75) return '🎉 Great job!';
  if (percent >= 50) return '👍 Not bad, keep practicing!';
  return '📚 Time to study up and try again!';
}

/**
 * Work out the statistics for a finished game.
 * @param {Object[]} results - One result (see buildResult) per answered question.
 * @param {number} quizLength - How many questions the game contained.
 * @param {number} totalSeconds - How long the whole game took.
 * @returns {Object} Totals, percent, timing, a per-category breakdown and the
 *   list of missed questions.
 */
function summarize(results, quizLength, totalSeconds) {
  const correct = results.filter((r) => r.correct).length;
  const timedOut = results.filter((r) => r.timedOut).length;
  const wrong = results.length - correct - timedOut;
  const skipped = quizLength - results.length; // never shown: game time ran out
  const answerSeconds = results.reduce((sum, r) => sum + r.seconds, 0);

  const byCategory = results.reduce((totals, r) => {
    const entry = totals[r.category] || { correct: 0, total: 0 };
    entry.total += 1;
    if (r.correct) entry.correct += 1;
    totals[r.category] = entry;
    return totals;
  }, {});

  return {
    total: quizLength,
    correct,
    wrong,
    timedOut,
    skipped,
    percent: quizLength > 0 ? Math.round((correct / quizLength) * 100) : 0,
    totalSeconds,
    avgSeconds: results.length > 0 ? answerSeconds / results.length : 0,
    byCategory,
    missed: results.filter((r) => !r.correct),
  };
}

/**
 * Format seconds as "45s" or "2m 05s".
 * @param {number} totalSeconds
 * @returns {string}
 */
function formatTime(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${seconds}s`;
}

/**
 * Read game settings from command-line arguments.
 * @param {string[]} args - Arguments after "node trivia.js".
 * @param {number} maxQuestions - Largest allowed value for --questions.
 * @returns {{questions: number, questionTime: number, gameTime: number,
 *   help: boolean}}
 * @throws {Error} With a readable message if an option is unknown or invalid.
 */
function parseConfig(args, maxQuestions) {
  const flagToSetting = {
    '--questions': 'questions',
    '-q': 'questions',
    '--time': 'questionTime',
    '-t': 'questionTime',
    '--game-time': 'gameTime',
    '-g': 'gameTime',
  };
  const config = { ...DEFAULTS, help: false };

  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--help' || flag === '-h') {
      config.help = true;
      continue;
    }

    const setting = flagToSetting[flag];
    if (!setting) throw new Error(`Unknown option: ${flag}`);

    const raw = args[++i];
    const value = Number(raw);
    if (raw === undefined || !Number.isInteger(value) || value < 1) {
      throw new Error(`${flag} needs a whole number of 1 or more (got "${raw === undefined ? '' : raw}").`);
    }
    config[setting] = value;
  }

  if (config.questions > maxQuestions) {
    throw new Error(`--questions can be at most ${maxQuestions} (the size of the question bank).`);
  }
  return config;
}

// ---------------------------------------------------------------------------
// 3. COMMAND-LINE INTERFACE
// ---------------------------------------------------------------------------

const useColor = process.stdout.isTTY;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const bold = paint('1');
const dim = paint('2');
const red = paint('31');
const green = paint('32');
const yellow = paint('33');
const cyan = paint('36');

const rule = (char = '─') => dim(char.repeat(52));

const USAGE = `
${bold('Usage:')} node trivia.js [options]

${bold('Options:')}
  -q, --questions <n>   Questions per game      (default ${DEFAULTS.questions})
  -t, --time <sec>      Seconds per question    (default ${DEFAULTS.questionTime})
  -g, --game-time <sec> Seconds for whole game  (default ${DEFAULTS.gameTime})
  -h, --help            Show this help

${bold('Example:')} node trivia.js -q 5 -t 10 -g 60
`;

/**
 * Ask one question on the terminal and wait for a reply or a timeout.
 * A setTimeout aborts the pending question when time runs out.
 * @param {readline.Interface} rl
 * @param {string} text - The prompt to show.
 * @param {number} timeoutMs - Longest time to wait.
 * @returns {Promise<string|null>} The typed text, or null if time ran out.
 */
function ask(rl, text, timeoutMs) {
  return new Promise((resolve) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, timeoutMs);

    rl.question(text, { signal: controller.signal }, (answer) => {
      clearTimeout(timer);
      resolve(answer);
    });
  });
}

/**
 * Build the countdown line shown above the answer prompt.
 * @param {number} secondsLeft - Time left for this question.
 * @param {number} limitSeconds - Total time this question was given.
 * @param {number} gameSecondsLeft - Time left for the whole game.
 * @returns {string}
 */
function timerLine(secondsLeft, limitSeconds, gameSecondsLeft) {
  const width = 10;
  const filled = Math.max(0, Math.min(width, Math.round((secondsLeft / limitSeconds) * width)));
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);

  let colour = green;
  if (secondsLeft <= LOW_TIME_SECONDS) colour = red;
  else if (secondsLeft <= limitSeconds / 2) colour = yellow;

  return (
    colour(`⏱  ${bar} ${String(secondsLeft).padStart(2)}s`) +
    dim(`   game time left: ${formatTime(gameSecondsLeft)}`)
  );
}

/**
 * Get the player's answer to the current question.
 * Shows a live countdown and keeps asking until the answer is valid or time
 * runs out. Time is limited by BOTH the per-question limit and the game limit.
 * @param {readline.Interface} rl
 * @param {number} choiceCount - Number of answer choices.
 * @param {number} questionLimitMs - Per-question limit in milliseconds.
 * @param {number} gameDeadline - Timestamp (ms) when the whole game ends.
 * @returns {Promise<{choice: (number|null), gameTimeUp: boolean}>}
 *   `choice` is the chosen index, or null on timeout. `gameTimeUp` is true if
 *   the game limit (not just the question limit) was what ran out.
 */
async function getAnswer(rl, choiceCount, questionLimitMs, gameDeadline) {
  const questionDeadline = Date.now() + questionLimitMs;
  const deadline = Math.min(questionDeadline, gameDeadline);
  const gameTimeUp = gameDeadline <= questionDeadline;
  const limitSeconds = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));

  const secondsLeft = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  const gameSecondsLeft = () => Math.max(0, Math.ceil((gameDeadline - Date.now()) / 1000));
  const drawTimer = () => timerLine(secondsLeft(), limitSeconds, gameSecondsLeft());

  // The countdown line sits directly above the prompt. Each second we jump up
  // one line, redraw it, then jump back (only possible in a real terminal).
  console.log(drawTimer());
  const ticker = process.stdout.isTTY
    ? setInterval(() => process.stdout.write(`\x1b7\x1b[1A\r\x1b[2K${drawTimer()}\x1b8`), 1000)
    : null;

  try {
    while (true) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return { choice: null, gameTimeUp };

      const input = await ask(rl, cyan('Your answer (A-D): '), remaining);
      if (input === null) return { choice: null, gameTimeUp };

      const choice = parseChoice(input, choiceCount);
      if (choice !== -1) return { choice, gameTimeUp };

      console.log(red(`  Please enter one of: ${CHOICE_LABELS.slice(0, choiceCount).join(', ')}`));
      console.log(drawTimer()); // keep a fresh countdown line above the prompt
    }
  } finally {
    if (ticker) clearInterval(ticker);
  }
}

/** Clear the screen and show the title banner. */
function showWelcome() {
  console.clear();
  console.log(rule('═'));
  console.log(bold('   🧠  CLI TRIVIA CHALLENGE'));
  console.log(rule('═'));
}

/** Explain the rules using the current settings. */
function showInstructions(config) {
  console.log(`
${bold('How to play')}
  • You will get ${config.questions} questions, one at a time.
  • Type A, B, C or D and press Enter to answer.
  • You have ${config.questionTime} seconds per question and ${formatTime(config.gameTime)} for the whole game.
  • Unanswered questions count as incorrect.
`);
}

/**
 * Print one question with its choices.
 * @param {Object} question
 * @param {number} number - 1-based position in the quiz.
 * @param {number} total - Number of questions in the quiz.
 */
function showQuestion(question, number, total) {
  console.log(`\n${rule()}`);
  console.log(`${bold(`Question ${number}/${total}`)}  ${dim(`[${question.category}]`)}`);
  console.log(rule());
  console.log(`\n${bold(question.question)}\n`);

  question.choices
    .map((choice, i) => `  ${yellow(CHOICE_LABELS[i])}) ${choice}`)
    .forEach((text) => console.log(text));
  console.log('');
}

/**
 * Tell the player whether their answer was right.
 * @param {Object} question
 * @param {Object} result - The result for this question.
 * @param {boolean} gameTimeUp - True if the whole-game limit ended the question.
 */
function showFeedback(question, result, gameTimeUp) {
  const correctLabel = green(`${CHOICE_LABELS[question.answer]}) ${result.correctText}`);

  if (result.timedOut) {
    const headline = gameTimeUp ? "⌛ Game time is up!" : "⏱  Time's up!";
    console.log(`\n${red(headline)} The correct answer was ${correctLabel}.`);
  } else if (result.correct) {
    console.log(`\n${green('✓ Correct!')} Well done.`);
  } else {
    console.log(`\n${red('✗ Incorrect.')} The correct answer was ${correctLabel}.`);
  }
}

/**
 * Print the end-of-game screen.
 * @param {Object} stats - The object returned by summarize().
 */
function showSummary(stats) {
  console.log(`\n${rule('═')}`);
  console.log(bold('   GAME OVER'));
  console.log(rule('═'));
  console.log(`  Score:             ${bold(`${stats.correct} / ${stats.total}`)} (${stats.percent}%)`);
  console.log(`  Correct / Wrong:   ${green(stats.correct)} / ${red(stats.wrong)}`);
  if (stats.timedOut > 0) console.log(`  Timed out:         ${yellow(stats.timedOut)}`);
  if (stats.skipped > 0) console.log(`  Not reached:       ${yellow(stats.skipped)} (game time ran out)`);
  console.log(`  Total time:        ${bold(formatTime(stats.totalSeconds))}`);
  console.log(`  Avg. per question: ${bold(`${stats.avgSeconds.toFixed(1)}s`)}`);

  console.log(`\n${bold('  By category:')}`);
  Object.entries(stats.byCategory)
    .map(([name, { correct, total }]) => `    ${name.padEnd(12)} ${correct}/${total}`)
    .forEach((text) => console.log(text));

  console.log(`\n  ${getVerdict(stats.percent)}\n`);

  if (stats.missed.length > 0) {
    console.log(bold('  Review:'));
    stats.missed.forEach((r) => {
      console.log(`  ${red('✗')} ${r.question}`);
      console.log(`    You answered:   ${r.chosen === null ? dim('(no answer)') : r.chosen}`);
      console.log(`    Correct answer: ${green(r.correctText)}`);
    });
    console.log('');
  }
}

/**
 * Play one full game.
 * @param {readline.Interface} rl
 * @param {{questions: number, questionTime: number, gameTime: number}} config
 * @returns {Promise<Object>} The statistics for the game (see summarize()).
 */
async function playGame(rl, config) {
  const quiz = buildQuiz(questionBank, config.questions);
  const results = [];
  const gameStart = Date.now();
  const gameDeadline = gameStart + config.gameTime * 1000;

  console.log(`\n${green('Starting game... good luck!')}`);

  for (const [index, question] of quiz.entries()) {
    if (Date.now() >= gameDeadline) break; // no time left for another question

    showQuestion(question, index + 1, quiz.length);

    const askedAt = Date.now();
    const { choice, gameTimeUp } = await getAnswer(
      rl,
      question.choices.length,
      config.questionTime * 1000,
      gameDeadline
    );

    const result = buildResult(question, choice, (Date.now() - askedAt) / 1000);
    results.push(result);
    showFeedback(question, result, gameTimeUp);

    if (gameTimeUp && result.timedOut) break;
  }

  const stats = summarize(results, quiz.length, (Date.now() - gameStart) / 1000);
  showSummary(stats);
  return stats;
}

/**
 * Show the main menu until the player picks something valid.
 * @param {readline.Interface} rl
 * @returns {Promise<string>} "1" (start), "2" (instructions) or "3" (quit).
 */
async function askMenuChoice(rl) {
  while (true) {
    console.log(`  ${yellow('1)')} Start game`);
    console.log(`  ${yellow('2)')} How to play`);
    console.log(`  ${yellow('3)')} Quit\n`);

    const input = await ask(rl, cyan('Choose an option (1-3): '), IDLE_TIMEOUT_MS);
    const choice = (input || '').trim();
    if (['1', '2', '3'].includes(choice)) return choice;
    console.log(red('  Please enter 1, 2 or 3.\n'));
  }
}

/** Program entry point: read settings, show the menu, run games. */
async function main() {
  let config;
  try {
    config = parseConfig(process.argv.slice(2), questionBank.length);
  } catch (error) {
    console.error(red(`Error: ${error.message}`));
    console.error(USAGE);
    process.exit(1);
  }

  if (config.help) {
    console.log(USAGE);
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  // Ctrl+C or end of input closes the program cleanly.
  rl.on('SIGINT', () => rl.close());
  rl.on('close', () => {
    console.log(`\n${dim('Thanks for playing. Goodbye!')}`);
    process.exit(0);
  });

  showWelcome();
  console.log(
    dim(`  ${config.questions} questions · ${config.questionTime}s per question · ${formatTime(config.gameTime)} game limit\n`)
  );

  let running = true;
  while (running) {
    const choice = await askMenuChoice(rl);

    if (choice === '1') {
      await playGame(rl, config);
      const again = await ask(rl, cyan('Play again? (y/n): '), IDLE_TIMEOUT_MS);
      if (/^y/i.test((again || '').trim())) showWelcome();
      else running = false;
    } else if (choice === '2') {
      showInstructions(config);
    } else {
      running = false;
    }
  }

  rl.close();
}

// Run the game only when started directly (so tests can import the functions).
if (require.main === module) {
  main().catch((error) => {
    console.error(red(`Unexpected error: ${error.message}`));
    process.exit(1);
  });
}

module.exports = {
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
};
