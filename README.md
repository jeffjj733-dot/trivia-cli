# CLI Trivia Game

A timed trivia quiz that runs in the terminal. Written in plain JavaScript with no dependencies.

## Requirements

- [Node.js](https://nodejs.org) 18 or newer (check with `node --version`)

## Run it

Open a terminal **in the folder that contains `trivia.js`** and run:

```
node trivia.js
```

In VS Code: *File → Open Folder*, choose this folder, open the terminal with `` Ctrl+` ``, then run the command above.

### Options

| Option | Meaning | Default |
| --- | --- | --- |
| `-q, --questions <n>` | Questions per game (max 15) | 8 |
| `-t, --time <sec>` | Seconds allowed per question | 15 |
| `-g, --game-time <sec>` | Seconds allowed for the whole game | 120 |
| `-h, --help` | Show help | |

Examples:

```
node trivia.js                    # default game
node trivia.js -q 5 -t 10 -g 60   # 5 questions, 10s each, 60s total
node trivia.js --questions 15     # use the whole question bank
```

## How to play

1. Choose **Start game** from the menu.
2. Questions appear one at a time. Type `A`, `B`, `C` or `D` and press Enter.
3. A countdown above the prompt shows the time left for the question and for the whole game.
4. You get instant feedback after each answer (correct, incorrect or time's up).
5. When the game ends you see your score, timing, a per-category breakdown and a review of missed questions.

A question ends when **either** its own time limit or the whole-game limit runs out. Unanswered questions count as incorrect.

## How it works

`trivia.js` has three sections:

| Section | What it contains |
| --- | --- |
| **Data** | `DEFAULTS` and the `questionBank` array of question objects |
| **Game logic** | Pure functions: `shuffle`, `buildQuiz`, `parseChoice`, `checkAnswer`, `buildResult`, `summarize`, `parseConfig` |
| **CLI** | Reading input, the countdown, screens and the game loop |

JavaScript features used:

- **Arrays and objects:** questions, results and statistics
- **Array methods:** `map` (formatting and shuffling choices), `filter` (counting correct and missed answers), `reduce` (totals and per-category scores), `forEach` (printing)
- **Timers:** `setTimeout` enforces time limits and `setInterval` redraws the countdown each second
- **Async/await:** waits for the player's input without blocking
- **Error handling:** invalid options and invalid answers produce clear messages instead of crashes

Each function has a JSDoc comment describing its inputs and output.

## Tests

```
npm test
```

(or `node --test`). The tests cover shuffling, quiz building, answer validation, scoring and option parsing.

## Adding questions

Add an object to `questionBank` in `trivia.js`:

```js
{
  category: 'Science',
  question: 'What gas do plants absorb?',
  choices: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Helium'],
  answer: 1, // index of the correct choice
}
```

Run `npm test`; it checks that every question has four unique choices and a valid answer index.

## Version control

This project is tracked with git.

```
git status                 # see what changed
git add -A
git commit -m "Describe the change"
git log --oneline          # history
git checkout <commit> -- trivia.js   # restore an earlier version of a file
```

Suggested workflow: make changes on a branch (`git switch -c add-questions`), run `npm test`, then merge. To collaborate, push the repository to GitHub and use pull requests for review.

## Maintenance and review

Review the project regularly (for example every quarter):

- [ ] Check that questions are still accurate and add new ones
- [ ] Run `npm test` and play a game with different options
- [ ] Check the Node.js release notes and update `engines` in `package.json` if needed
- [ ] Update this README if behaviour or options change

## Documentation and examples

Keep everything for this project in this one repository: the code (`trivia.js`), the tests (`trivia.test.js`), this README and any lab notes or example runs. Put new documents in a `docs/` folder and link them from this README.

## Project layout

```
trivia-cli/
├── trivia.js        # the game (also importable for tests)
├── trivia.test.js   # unit tests
├── package.json     # scripts and Node version
├── README.md        # this file
└── .gitignore
```
