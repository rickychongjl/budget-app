import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CloudOff } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { api, ProblemError } from '../../api/client'
import type { Cycle, Me } from '../../api/types'
import { addDays, formatDate, formatRange, todayIn } from '../../format/dates'
import { formatMoney, parseMoney } from '../../format/money'
import { useCachedQuery } from '../../offline/useCachedQuery'
import { Screen } from '../../shell/Screen'
import { useOnline } from '../../shell/useOnline'
import { useAppNavigate } from '../../navigation/useAppNavigate'
import { Button } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Field } from '../../ui/Field'
import { ListGroup, ListRow } from '../../ui/ListGroup'
import { Skeleton } from '../../ui/Skeleton'
import { useSession } from '../auth/useSession'
import { CategoryList } from '../categories/Categories'
import { useCycle } from '../cycles/useCycle'
import styles from './Onboarding.module.css'
import { TimeZoneField } from './TimeZoneField'
import { historyFor, resolveStep, stepCaption, type OnboardingStep } from './steps'
import { detectTimeZone } from './timeZones'

// /onboarding: stories "Onboarding 1 to 5". The first cycle is a Draft until it is confirmed, and takes no transactions
// until then. The draft has to exist before a category can be added to it, so the start date and opening balance come
// first; the draft is saved on the server at each step, so leaving and coming back picks up where it was left.
// Everything here needs a connection: there is no cycle id to queue anything against until the server has made one.
// Before any of it, a new user confirms their name and time zone (AboutYou), because the time zone decides "today" and
// so the suggested start date and which cycle is current.
export function Onboarding() {
  const { me } = useSession()
  const cycles = useCachedQuery<Cycle[]>(['cycles', 'list'], () => api.get<Cycle[]>('/api/cycles'))
  const [profileSaved, setProfileSaved] = useState(false)

  if (cycles.isError) {
    return (
      <Screen title="Set up your budget" back>
        <EmptyState icon={CloudOff} action={<Button onClick={() => cycles.refetch()}>Try again</Button>}>
          Setting up needs a connection.
        </EmptyState>
      </Screen>
    )
  }

  if (!cycles.data) {
    return (
      <Screen title="Set up your budget" back>
        <Skeleton height="14rem" />
      </Screen>
    )
  }

  // Onboarding is only for the first cycle. Every later one is made by the rollover.
  if (cycles.data.some((cycle) => cycle.status === 'Confirmed')) {
    return <Navigate to="/" replace />
  }

  // "About you" is only asked before the first cycle exists: anyone with a draft is past it, or signed up before it was
  // asked. The demo's profile is shared and read-only (demo.profile.readonly). Whether it was answered is not remembered
  // across a reload; asking again before there is a cycle costs one tap, and remembering it would need a server flag.
  const draft = cycles.data.find((cycle) => cycle.status === 'Draft')
  const progress = { needsProfile: cycles.data.length === 0 && !me.isDemo, profileSaved, hasDraft: draft !== undefined }
  return <Steps progress={progress} draft={draft} onProfileSaved={() => setProfileSaved(true)} />
}

// MASTER 9, Onboarding: one step per screen, each its own history entry, so Back (and the edge swipe) goes to the step
// before. The tab bar is hidden for the whole flow (navigation/routes.ts showsTabBar).
function Steps({ progress, draft, onProfileSaved }: { progress: Parameters<typeof resolveStep>[1]; draft?: Cycle; onProfileSaved: () => void }) {
  const { me } = useSession()
  const [params] = useSearchParams()
  const replaceWith = useNavigate()
  const navigate = useAppNavigate()
  const asked = params.get('step')
  const step = resolveStep(asked, progress)
  const next = (to: OnboardingStep) => navigate(`/onboarding?step=${to}`)

  // A visit that names no step lands on the first unfinished one, with the numbered steps before it laid down behind it.
  // A named step that is not open yet is left in the address: the draft it needs can be a moment behind the push.
  useEffect(() => {
    if (asked !== null) return
    const [first, ...rest] = historyFor(step)
    void replaceWith(`/onboarding?step=${first}`, { replace: true })
    for (const later of rest) void replaceWith(`/onboarding?step=${later}`)
  }, [asked, step, replaceWith])

  return (
    <Screen title="Set up your budget" back>
      <p className={styles.caption}>{stepCaption(step)}</p>
      {step === 'about' && (
        <AboutYou
          onSaved={() => {
            onProfileSaved()
            next('start')
          }}
        />
      )}
      {/* Remounts when the saved zone changes (AboutYou's answer reaches the session a moment after it is saved), so
          "today" is the new zone's. */}
      {step === 'start' && <Start key={me.timeZone} draft={draft} onDone={() => next('categories')} />}
      {step === 'categories' && draft && <Categories draft={draft} onDone={() => next('confirm')} />}
      {step === 'confirm' && draft && <Finish draft={draft} />}
    </Screen>
  )
}

type ProfileErrors = { displayName?: string; timeZone?: string }

function AboutYou({ onSaved }: { onSaved: () => void }) {
  const { me } = useSession()
  const client = useQueryClient()
  const online = useOnline()
  const nameField = useRef<HTMLInputElement>(null)
  const zoneField = useRef<HTMLSelectElement>(null)
  // Read once: the suggestion should not move under the user while they are choosing.
  const [detected] = useState(detectTimeZone)
  const keep = useMemo(() => [me.timeZone, ...(detected ? [detected] : [])], [me.timeZone, detected])
  const [displayName, setDisplayName] = useState(me.displayName)
  const [timeZone, setTimeZone] = useState(detected ?? me.timeZone)
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [problem, setProblem] = useState<string>()

  const save = useMutation({
    mutationFn: (body: { displayName: string; timeZone: string }) => api.patch<Me>('/api/me', body),
    onSuccess: (saved) => {
      // The session's copy at once, then a fresh GET, which also replaces the service worker's cached answer.
      client.setQueryData(['me'], saved)
      onSaved()
      void client.invalidateQueries({ queryKey: ['me'] })
    },
    onError: (error: Error) => {
      // The browser's zone list can be newer than the server's tz database.
      if (error instanceof ProblemError && error.code === 'user.timezone.unknown') {
        setErrors({ timeZone: "The server doesn't recognise this time zone. Choose a nearby city." })
        zoneField.current?.focus()
        return
      }
      setProblem(error.message)
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    setProblem(undefined)
    const name = displayName.trim()
    if (!name) {
      setErrors({ displayName: 'Enter your name.' })
      return nameField.current?.focus()
    }
    setErrors({})
    // Both, even if unchanged: the stored values came from the sign-in token and a default, not from the user.
    save.mutate({ displayName: name, timeZone })
  }

  return (
    <form className={styles.section} onSubmit={submit} noValidate>
      <h2 className={styles.heading}>First, about you</h2>
      <p className={styles.lead}>Your time zone decides which day is "today", and so when each cycle starts and ends.</p>

      {problem && (
        <p role="alert" className={styles.summary}>
          <CircleAlert aria-hidden="true" className={styles.summaryIcon} />
          {problem}
        </p>
      )}

      <Field
        ref={nameField}
        label="Your name"
        autoComplete="name"
        maxLength={100}
        value={displayName}
        error={errors.displayName}
        onChange={(event) => setDisplayName(event.target.value)}
      />
      <TimeZoneField
        ref={zoneField}
        value={timeZone}
        keep={keep}
        error={errors.timeZone}
        hint={timeZone === detected ? "This device's time zone. Change it if you live somewhere else." : undefined}
        onChange={(zone) => {
          setTimeZone(zone)
          setErrors((current) => ({ ...current, timeZone: undefined }))
        }}
      />

      <Button type="submit" pending={save.isPending} disabled={!online}>
        Continue
      </Button>
      {!online && <p className={styles.reason}>Saving this needs a connection.</p>}
    </form>
  )
}

type Errors = { startDate?: string; openingBalance?: string }

function Start({ draft, onDone }: { draft?: Cycle; onDone: () => void }) {
  const { me } = useSession()
  const client = useQueryClient()
  const online = useOnline()
  const today = todayIn(me.timeZone)
  const summary = useRef<HTMLDivElement>(null)
  const startField = useRef<HTMLInputElement>(null)
  const balanceField = useRef<HTMLInputElement>(null)
  const focus = (key: keyof Errors) => (key === 'startDate' ? startField : balanceField).current?.focus()

  const [startDate, setStartDate] = useState(draft?.startDate ?? today)
  const [openingBalance, setOpeningBalance] = useState(draft?.openingBalance == null ? '' : draft.openingBalance.toFixed(2))
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<string>()

  const save = useMutation({
    mutationFn: (body: { startDate?: string; openingBalance?: number }) => (draft ? api.patch(`/api/cycles/${draft.id}`, body) : api.post('/api/cycles', body)),
    // The next step needs the draft, so the list is read again before moving on.
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['cycles'] })
      onDone()
    },
    onError: (error: Error) => setProblem(error.message),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const amount = parseMoney(openingBalance)
    const found: Errors = {
      startDate: startDate ? undefined : 'Choose a start date.',
      openingBalance: amount === null ? 'Enter your opening balance, like 3000.00' : undefined,
    }
    setErrors(found)
    setProblem(undefined)

    const wrong = (Object.keys(found) as (keyof Errors)[]).filter((key) => found[key])
    if (wrong.length > 1) {
      // Several fields: a summary at the top that links to each, and the focus goes to it (MASTER 9). The effect below
      // does that, because the summary does not exist until this render is done.
      return
    }
    if (wrong.length === 1 || amount === null) {
      return focus(wrong[0] ?? 'openingBalance')
    }

    // A draft only sends what changed; a new one sends both.
    const body = draft
      ? { ...(startDate !== draft.startDate && { startDate }), ...(amount !== draft.openingBalance && { openingBalance: amount }) }
      : { startDate, openingBalance: amount }
    if (Object.keys(body).length > 0) {
      save.mutate(body)
    } else {
      onDone()
    }
  }

  const failed = (Object.keys(errors) as (keyof Errors)[]).filter((key) => errors[key])
  // `errors` is a new object on every submit, so this runs once per attempt, after the summary has been drawn.
  useEffect(() => {
    if (Object.values(errors).filter(Boolean).length > 1) {
      summary.current?.focus()
    }
  }, [errors])

  return (
    <form className={styles.section} onSubmit={submit} noValidate>
      <h2 className={styles.heading}>When it starts and what you have</h2>

      {(failed.length > 1 || problem) && (
        <div ref={summary} role="alert" tabIndex={-1} className={styles.summary}>
          <CircleAlert aria-hidden="true" className={styles.summaryIcon} />
          {problem ?? (
            <ul className={styles.summaryList}>
              {failed.map((key) => (
                <li key={key}>
                  <a
                    href={`#onboarding-${key}`}
                    onClick={(event) => {
                      event.preventDefault()
                      focus(key)
                    }}
                  >
                    {errors[key]}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Field
        ref={startField}
        id="onboarding-startDate"
        label="Start date"
        type="date"
        value={startDate}
        error={errors.startDate}
        // The end date is shown and cannot be set: a cycle is fixed at 30 days (CLAUDE.md decision 10).
        hint={startDate ? `Ends ${formatDate(addDays(startDate, me.cycleLengthDays - 1), today)}. A cycle is always ${me.cycleLengthDays} days.` : undefined}
        onChange={(event) => setStartDate(event.target.value)}
      />
      <Field
        ref={balanceField}
        id="onboarding-openingBalance"
        label="Opening balance"
        inputMode="decimal"
        value={openingBalance}
        error={errors.openingBalance}
        hint="What you have in your account at the start of the cycle."
        onChange={(event) => setOpeningBalance(event.target.value)}
      />

      <Button type="submit" fullWidth pending={save.isPending} disabled={!online}>
        Continue
      </Button>
      {!online && <p className={styles.reason}>Setting up needs a connection.</p>}
    </form>
  )
}

function Categories({ draft, onDone }: { draft: Cycle; onDone: () => void }) {
  const online = useOnline()
  const cycle = useCycle(draft.id)
  const none = cycle.data?.rollup.categories.length === 0

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Categories and budgets</h2>
      <p className={styles.lead}>A spending category has a limit. An income category has the amount you expect.</p>
      <CategoryList cycleId={draft.id} online={online} starters />
      <Button fullWidth disabled={!cycle.data || none} onClick={onDone}>
        Continue
      </Button>
      {none && <p className={styles.reason}>Add at least one category first.</p>}
    </section>
  )
}

function Finish({ draft }: { draft: Cycle }) {
  const { me } = useSession()
  const client = useQueryClient()
  const navigate = useAppNavigate()
  const online = useOnline()
  const cycle = useCycle(draft.id)
  const [problem, setProblem] = useState<string>()
  const today = todayIn(me.timeZone)
  const categories = cycle.data?.rollup.categories ?? []
  const total = (type: 'Debit' | 'Credit') => categories.filter((row) => row.type === type).reduce((sum, row) => sum + row.budgeted, 0)

  const confirm = useMutation({
    mutationFn: () => api.post(`/api/cycles/${draft.id}/confirm`),
    onSuccess: async () => {
      navigator.vibrate?.(10)
      await client.invalidateQueries({ queryKey: ['cycles'] })
      navigate('/', { replace: true, direction: 'pop' })
    },
    onError: (error: Error) => setProblem(error.message),
  })

  // The API will confirm anything; these are the story's conditions ("once the categories, budgets, start date and
  // opening balance are set"), and the reason is shown rather than the button just being dead.
  const blocked = !cycle.data
    ? 'Loading your categories.'
    : categories.length === 0
      ? 'Add at least one category first.'
      : draft.openingBalance === null
        ? 'Enter your opening balance first.'
        : !online
          ? 'Confirming needs a connection.'
          : null

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Confirm your budget</h2>
      <p className={styles.lead}>You can record transactions once the budget is confirmed. Categories and budgets can still be changed afterwards.</p>
      {/* What is about to be confirmed, read back in one place before the one button. */}
      <ListGroup title="Your first cycle">
        <ListRow label="Dates" value={formatRange(draft.startDate, draft.endDate, today)} />
        {draft.openingBalance !== null && <ListRow label="Opening balance" value={<span className="num">{formatMoney(draft.openingBalance, me.currency)}</span>} />}
        <ListRow label="Categories" value={<span className="num">{categories.length}</span>} />
        <ListRow label="Spending budget" value={<span className="num">{formatMoney(total('Debit'), me.currency)}</span>} />
        {total('Credit') > 0 && <ListRow label="Expected income" value={<span className="num">{formatMoney(total('Credit'), me.currency)}</span>} />}
      </ListGroup>
      {problem && (
        <p role="alert" className={styles.summary}>
          <CircleAlert aria-hidden="true" className={styles.summaryIcon} />
          {problem}
        </p>
      )}
      <Button fullWidth pending={confirm.isPending} disabled={blocked !== null} onClick={() => confirm.mutate()}>
        Confirm budget
      </Button>
      {blocked && <p className={styles.reason}>{blocked}</p>}
    </section>
  )
}
