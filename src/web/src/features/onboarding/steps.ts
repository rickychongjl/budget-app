// Onboarding is one step per screen (MASTER 9, Onboarding), each its own history entry (?step=), so Back and the edge
// swipe go to the step before. Pure, so the rules are tested here and port as-is: natively each step is a view pushed
// onto the cover's NavigationStack.

export type OnboardingStep = 'about' | 'start' | 'categories' | 'confirm'

type Progress = {
  // Before the first cycle exists and not the shared demo: the name and time zone are asked first.
  needsProfile: boolean
  profileSaved: boolean
  hasDraft: boolean
}

// The numbered steps. "About you" comes before them and is not counted: it is asked once, and only of a new account.
const NUMBERED: OnboardingStep[] = ['start', 'categories', 'confirm']

export function availableSteps({ needsProfile, hasDraft }: Progress): OnboardingStep[] {
  return [...(needsProfile ? (['about'] as const) : []), 'start', ...(hasDraft ? (['categories', 'confirm'] as const) : [])]
}

// Where the user is not yet done: the step to open on when the address names none, or names one that is not open yet
// (categories before the draft exists).
export function firstUnfinished({ needsProfile, profileSaved, hasDraft }: Progress): OnboardingStep {
  if (needsProfile && !profileSaved) return 'about'
  return hasDraft ? 'categories' : 'start'
}

export function resolveStep(asked: string | null, progress: Progress): OnboardingStep {
  const open = availableSteps(progress)
  return open.includes(asked as OnboardingStep) ? (asked as OnboardingStep) : firstUnfinished(progress)
}

// The steps a fresh visit should have behind it, so Back from where it lands walks the steps before rather than leaving.
// Only numbered steps: "About you" is done by then.
export function historyFor(step: OnboardingStep): OnboardingStep[] {
  const at = NUMBERED.indexOf(step)
  return at < 0 ? [step] : NUMBERED.slice(0, at + 1)
}

export function stepCaption(step: OnboardingStep) {
  const at = NUMBERED.indexOf(step)
  return at < 0 ? 'Before you start' : `Step ${at + 1} of ${NUMBERED.length}`
}
