/**
 * Builder Strings (round 3)
 *
 * Undo results, logic clean-up after a delete, hidden questions, publish blockers, header and share feedback.
 */

/** Builder care strings. */
export const BUILDER_CARE = {
  'care.q.rulesChanged': 'Rules that used it were updated.',
  'care.rule.unhidden.one': '{list} is shown to everyone now.',
  'care.rule.unhidden.other': '{list} are shown to everyone now.',
  'care.restored.q': 'Question {num} is back.',
  'care.restored.rule': 'Rule {n} is back.',
  'care.deletedQuestion': 'Deleted question',
  'care.hidden.tag': 'Hidden',
  'care.hidden.stranded.title': 'No rule shows this question',
  'care.hidden.stranded.body': 'It is hidden until a logic rule shows it, but no rule does, so visitors never see it.',
  'care.hidden.showAlways': 'Show it always',
  'care.hidden.addRule': 'Add a rule',
  'care.hidden.publish': '{num} is hidden and no rule shows it. Visitors will never see it.',
  'care.typeChanged': '{num} is now {type}.',
  'care.publish.openRule': 'Open rule {n}',
  'care.publish.openQuestion': 'Open {num}',
  'care.publish.open': 'Open {where}',
  'care.dlv.failed': 'Failed',
  'care.dlv.removed': 'Removed from this form',
  'care.dlv.entry': 'Open entry',
  'care.share.copied': 'Copied',
  'care.scheme.alwaysDark': '{theme} is always dark, whatever the visitor’s setting.',
  'care.scheme.alwaysLight': '{theme} is always light, whatever the visitor’s setting.',
  'template.startsWith': 'Starts with these questions',
  'care.share.copiedLink': 'Link copied.',
  'care.share.copiedCode': 'Code copied.',
} as const;
