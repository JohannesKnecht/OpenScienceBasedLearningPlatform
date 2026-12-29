// The texts for exactly one thing. `translate` takes them by itself when the counted value is 1.
const one: Record<string, Record<string, string>> = {
  'About {n} minutes': { n: 'About one minute' },
  'All {total} courses included by default': { total: '1 course included by default' },
  'Answer {count} different questions correctly to complete this lesson.': {
    count: 'Answer one question correctly to complete this lesson.',
  },
  'First come {n} topics from “{title}”.': { n: 'First comes one topic from “{title}”.' },
  'Show all {n} study paths': { n: 'Show the study path' },
  'Show all {n} subject areas': { n: 'Show the subject area' },
  'The next question comes in {n} days.': { n: 'The next question comes tomorrow.' },
  'The next question comes {n} days later.': { n: 'The next question comes one day later.' },
  'We also take {n} topics from “{title}” as known.': {
    n: 'We also take one topic from “{title}” as known.',
  },
  'We take {n} topics as known and check one of them now and then.': {
    n: 'We take one topic as known and ask you a question about it on another day.',
  },
  'You can skip {n} lessons.': { n: 'You can skip one lesson.' },
  'You have learned {n} lessons.': { n: 'You have learned your first lesson.' },
  'You skipped {n} lessons.': { n: 'You skipped one lesson.' },
  '1 lesson across {courses} courses': { courses: '1 lesson in one course' },
  '{lessons} lessons across {courses} courses': {
    lessons: '1 lesson across {courses} courses',
    courses: '{lessons} lessons in one course',
  },
  '{n} courses': { n: '1 course' },
  '{n} days with learning': { n: '1 day with learning' },
  '{n} earlier skills': { n: '1 earlier skill' },
  '{n} exercises': { n: '{n} exercise' },
  '{n} flashcards': { n: '{n} flashcard' },
  '{n} lessons': { n: '1 lesson' },
  '{n} lessons learned': { n: '1 lesson learned' },
  '{n} more lessons until you can:': { n: 'After this lesson you can:' },
  '{n} prerequisites': { n: '1 prerequisite' },
  '{n} right answers and you are done: {done} of {n}': { n: 'One right answer and you are done.' },
  '{n} shared prerequisites': { n: '1 shared prerequisite' },
  '{n} things went wrong at first and then worked.': {
    n: 'One thing went wrong at first and then worked.',
  },
  '{selected} / {total} courses selected': { total: '{selected} / 1 course selected' },
}
export default one
