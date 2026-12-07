/**
 * Analytics Strings
 */

/** Analytics page (Free daily counters + report card slot). */
export const REPORTS = {
  'reports.more.label': 'More reports',
  'reports.more.body': 'Drop-off by question, NPS scores and answer charts come with emforms Pro.',
  'reports.more.hide': 'Hide this note',
  'reports.title': 'Analytics',
  'reports.description': 'How many people open, start and finish your form.',
  'reports.range': 'Date range',
  'reports.section': 'Visits and completions',
  'reports.window': '{from} to {to}, compared with the {days} days before',
  'reports.views': 'Views',
  'reports.starts': 'Starts',
  'reports.completes': 'Completions',
  'reports.rate': 'Completion rate',
  'reports.delta.up': 'Up {value} on the previous {days} days',
  'reports.delta.down': 'Down {value} on the previous {days} days',
  'reports.delta.upCount': 'Up {value} from {before} in the previous {days} days',
  'reports.delta.downCount': 'Down {value} from {before} in the previous {days} days',
  'reports.delta.flat': 'Same as the previous {days} days',
  'reports.delta.new': 'No data for the previous {days} days',
  'reports.delta.none': 'No data for the previous {days} days to compare with.',
  'reports.uncounted':
    'Views and starts are counted from the first visit after publishing, so entries sent before that are not in them. The completion rate needs starts.',
  'reports.pts': '{value} pts',
  'reports.chart.title': 'Daily views, starts and completions',
  'reports.chart.summary':
    'Line chart of {days} days. Views total {views}, starts {starts}, completions {completes}. The busiest day was {peak} with {peakViews} views.',
  'reports.chart.summaryQuiet':
    'Line chart of {days} days. Views total {views}, starts {starts}, completions {completes}.',
  'reports.chart.view': 'View',
  'reports.chart.chart': 'Chart',
  'reports.chart.table': 'Table',
  'reports.chart.keys': 'Use the left and right arrow keys to read each day.',
  'reports.chart.tip': '{date}: {views} views, {starts} starts, {completes} completions',
  'reports.chart.today': 'Today so far',
  'reports.col.day': 'Day',
  'reports.note': 'Counts are anonymous: no cookies, no IP addresses. Completion rate = completions ÷ starts.',
  'reports.empty.title': 'No visits in this range',
  'reports.empty.body':
    'Counts start when the published form is shown on a page. Pick a longer range or share the form.',
  'reports.noForms': 'Create a form first',
  'reports.noForms.body': 'Analytics appear once a published form gets visits.',
  'reports.cards': 'Answer reports',
} as const;
