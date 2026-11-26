import type { infer as Infer } from 'zod/v4';
import type { plan } from './schemas.js';

type Plan = Infer<typeof plan>;
type Issue = { path: (string | number)[]; message: string };

const planIssues = new Map<string, Issue>([
  ['TM-IMPORT-invalid-proposal', { path: ['plan'], message: 'Check the plan name, description, days, blocks and unresolved entries.' }],
  ['TM-IMPORT-day-key', { path: ['plan', 'days'], message: 'Give each day its own key of 1 to 80 characters.' }],
  ['TM-IMPORT-unresolved-exercise', { path: ['plan', 'days'], message: 'Select a catalog exercise or provide a valid private exercise definition.' }],
  ['TM-IMPORT-private-definition', { path: ['plan', 'days'], message: 'Check the private exercise definition, steps and measurements.' }],
  ['TM-IMPORT-output-limits', { path: ['plan', 'days'], message: 'Include 1 to 2,000 exercises across the plan’s training days.' }],
  ['TM-IMPORT-program-blocks', { path: ['plan', 'blocks'], message: 'Leave blocks empty for a normal program.' }],
  ['TM-IMPORT-weeks', { path: ['plan', 'blocks'], message: 'Use 1 to 52 mesocycle weeks, numbered consecutively from 1 without repeats.' }],
  ['TM-IMPORT-unused-day', { path: ['plan', 'days'], message: 'Reference every day from at least one mesocycle week.' }],
  ['TM-IMPORT-block', { path: ['plan', 'blocks'], message: 'Give each block a name and at least one week.' }],
  ['TM-IMPORT-week-days', { path: ['plan', 'blocks'], message: 'Give each mesocycle week 1 to 14 day references.' }],
  ['TM-IMPORT-unknown-day', { path: ['plan', 'blocks'], message: 'Use an existing day key from plan.days in each week’s dayKeys.' }],
  ['TM-IMPORT-invalid-day', { path: ['plan', 'days'], message: 'Check the day name, description and exercises.' }],
  ['TM-IMPORT-invalid-prescription', { path: ['plan', 'days'], message: 'Check the exercise type, sets, targets, rest time and notes.' }],
  ['TM-IMPORT-custom-revision', { path: ['plan', 'days'], message: 'Use a revision of the selected private exercise.' }],
  ['TM-IMPORT-custom-targets', { path: ['plan', 'days'], message: 'Use target values supported by the selected private exercise.' }],
  ['TM-IMPORT-kind-mismatch', { path: ['plan', 'days'], message: 'Match the prescription kind to the selected exercise.' }],
  ['TM-IMPORT-activity-mismatch', { path: ['plan', 'days'], message: 'Match the activity prescription and sport to the selected exercise.' }],
  ['TM-IMPORT-repetition-rule', { path: ['plan', 'days'], message: 'Use a repetition rule supported by the selected exercise.' }],
  ['TM-IMPORT-dose', { path: ['plan', 'days'], message: 'Use positive, ordered repetitions for strength unless the private exercise supports timed sets. Use a duration for isometric exercises and keep repetitions null for isometric and cardio exercises.' }],
  ['TM-IMPORT-effort', { path: ['plan', 'days'], message: 'Use a valid RIR or RPE target for the exercise.' }],
  ['TM-IMPORT-load', { path: ['plan', 'days'], message: 'Use a valid load in kilograms or a supported bodyweight adjustment.' }],
  ['TM-IMPORT-amrap', { path: ['plan', 'days'], message: 'Use an AMRAP set index that exists in the strength exercise.' }],
  ['TM-IMPORT-tempo', { path: ['plan', 'days'], message: 'Use four tempo components with seconds or X, separated by hyphens.' }],
  ['TM-IMPORT-warmup', { path: ['plan', 'days'], message: 'Check the warmup steps, targets and rest setting.' }],
  ['TM-IMPORT-superset', { path: ['plan', 'days'], message: 'Use 2 to 4 strength exercises with the same number of sets in each superset.' }],
]);

function doseIssue(proposal: Plan): Issue | undefined {
  for (const [dayIndex, day] of proposal.days.entries()) {
    for (const [index, exercise] of day.exercises.entries()) {
      const { kind, repsMin, repsMax, durationSeconds } = exercise;
      const path = ['plan', 'days', dayIndex, 'exercises', index];
      if (kind !== 'strength') {
        const hasRepetitions = repsMin !== null || repsMax !== null;
        if (kind === 'isometric' && durationSeconds === null) {
          const repetitionCorrection = hasRepetitions ? ' Set repsMin and repsMax to null.' : '';
          return {
            path: [...path, 'durationSeconds'],
            message: 'Set durationSeconds to a whole number from 1 to 86,400.' + repetitionCorrection,
          };
        }
        if (hasRepetitions) {
          return {
            path: [...path, repsMin !== null ? 'repsMin' : 'repsMax'],
            message: 'Set repsMin and repsMax to null for isometric and cardio exercises.',
          };
        }
        continue;
      }
      if (repsMin === null && repsMax === null) continue; // A timed private exercise may omit both.
      if (repsMin === null || repsMax === null || repsMin < 1 || repsMax < 1) {
        return {
          path: [...path, (repsMin ?? 0) < 1 ? 'repsMin' : 'repsMax'],
          message: 'Set repsMin and repsMax to positive whole numbers, with repsMax greater than or equal to repsMin.',
        };
      }
      if (repsMax < repsMin) {
        return {
          path: [...path, 'repsMax'],
          message: 'Set repsMax greater than or equal to repsMin.',
        };
      }
    }
  }
}

function dayReferenceIssue(proposal: Plan): Issue | undefined {
  const keys = new Set(proposal.days.map(day => day.key));
  const referenced = new Set<string>();
  for (const [blockIndex, block] of proposal.blocks.entries()) {
    for (const [weekIndex, week] of block.weeks.entries()) {
      for (const [index, key] of week.dayKeys.entries()) {
        if (!keys.has(key)) {
          return {
            path: ['plan', 'blocks', blockIndex, 'weeks', weekIndex, 'dayKeys', index],
            message: 'Use an existing day key from plan.days.',
          };
        }
        referenced.add(key);
      }
    }
  }
  const index = proposal.days.findIndex(day => !referenced.has(day.key));
  if (index >= 0) {
    return {
      path: ['plan', 'days', index, 'key'],
      message: 'Reference this day from at least one mesocycle week.',
    };
  }
}

export function planValidationIssue(tool: string, input: Record<string, unknown>, error: unknown): Issue | undefined {
  if ((tool !== 'validate_plan' && tool !== 'create_plan') || !(error instanceof Error)) return;
  // These exact exceptions come from plan materialization and roll back the
  // operation. Unknown Postgres errors still need operation-status recovery.
  if ((error as Error & { code?: string }).code !== 'P0001') return;
  const issue = planIssues.get(error.message);
  if (!issue) return;
  const proposal = input.plan as Plan; // The MCP tool schema already validated this shape.
  switch (error.message) {
    case 'TM-IMPORT-output-limits':
      if (proposal.days.length === 1 && proposal.days[0].exercises.length === 0) {
        return {
          path: ['plan', 'days', 0, 'exercises'],
          message: 'Add at least one exercise to the training day.',
        };
      }
      return issue;
    case 'TM-IMPORT-dose':
      return doseIssue(proposal) ?? issue;
    case 'TM-IMPORT-unknown-day':
    case 'TM-IMPORT-unused-day':
      return dayReferenceIssue(proposal) ?? issue;
    default:
      return issue;
  }
}
