/**
 * A single interaction performed on the current page during a scenario step.
 * `label` is what shows up in the generated guide ("Isi Nama Driver dengan
 * 'Budi Santoso'"); when omitted, a label is derived from the selector/value.
 */
export type ScenarioAction =
  | { type: 'fill'; selector: string; value: string; label?: string }
  | { type: 'click'; selector: string; label?: string }
  | { type: 'select'; selector: string; value: string; label?: string }
  | { type: 'check'; selector: string; label?: string }
  | { type: 'upload'; selector: string; filePath: string; label?: string }
  | { type: 'waitFor'; selector: string }
  | { type: 'waitForTimeout'; ms: number }
  /** Adds a bullet to the guide without touching the page — for context notes. */
  | { type: 'note'; text: string };

export interface ScenarioStep {
  title: string;
  /** Role key from src/auth/users.ts, e.g. 'admin-ladang-bintaro'. */
  user: string;
  /** Route to navigate to at the start of the step. Omit to stay on the current page. */
  route?: string;
  /** Narrative explanation of what this step does, shown as prose in the guide. Use "\n\n" for multiple paragraphs. */
  description?: string;
  /** Short italic caption shown under the step's screenshot. */
  caption?: string;
  waitForSelector?: string;
  actions?: ScenarioAction[];
  /** Take a screenshot at the end of this step. Defaults to true. */
  screenshot?: boolean;
}

export interface Scenario {
  key: string;
  title: string;
  description: string;
  steps: ScenarioStep[];
}

/** Identity helper so scenario files get type-checking/autocomplete on the object literal. */
export function defineScenario(scenario: Scenario): Scenario {
  return scenario;
}
