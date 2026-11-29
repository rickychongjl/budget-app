import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Download, LogOut, Trash2 } from 'lucide-react'
import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { api, NetworkError } from '../../api/client'
import type { Cycle, Me } from '../../api/types'
import { addDays, formatDate, todayIn } from '../../format/dates'
import { Screen } from '../../shell/Screen'
import { useOnline } from '../../shell/useOnline'
import { getPreference, setPreference, type ThemePreference } from '../../theme/theme'
import { useExit } from '../../motion/useExit'
import { useAppNavigate } from '../../navigation/useAppNavigate'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field } from '../../ui/Field'
import { ListGroup, ListItem, ListRow } from '../../ui/ListGroup'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/useToast'
import { useSession } from '../auth/useSession'
import { useCurrentCycle } from '../home/useCurrentCycle'
import { PlanSection } from '../plans/PlanSection'
import styles from './Settings.module.css'
import { saveFile } from './saveFile'

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

export function Settings() {
  const { me, signOut } = useSession()
  const toast = useToast()
  const navigate = useAppNavigate()
  const online = useOnline()
  const current = useCurrentCycle()
  const [theme, setTheme] = useState<ThemePreference>(getPreference)
  const [leaving, setLeaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const exportId = useId()
  const exportData = useExport()

  async function leave() {
    setLeaving(true)
    try {
      await signOut()
    } catch {
      setLeaving(false)
      toast.show({ message: "Couldn't sign out. Check your connection and try again.", tone: 'error' })
    }
  }

  // The sheet closes first, which returns focus to the row that opened it; then focus moves on to Export.
  function exportFirst() {
    setDeleting(false)
    setTimeout(() => document.getElementById(exportId)?.focus())
  }

  const cycle = current.data?.cycle

  // MASTER 9, Settings: an inset grouped list, as iOS Settings is. Each value is read on its row; changing one opens a
  // sheet, so the list itself never holds a form.
  return (
    <Screen title="Settings">
      <ListGroup title="Appearance">
        <ListItem>
          <SegmentedControl
            label="Theme"
            options={THEMES}
            value={theme}
            onChange={(next) => {
              setTheme(next)
              setPreference(next)
            }}
          />
        </ListItem>
      </ListGroup>

      <ListGroup title="Budget" footer="For the current cycle and the ones after it.">
        <ListRow label="Categories and budgets" navigates onClick={() => navigate('/settings/categories')} />
      </ListGroup>

      <PlanSection />

      {/* Only the current cycle's start can move (story "Settings 3"), and only once it is confirmed. Remounts when the
          saved date changes, so the sheet never shows a stale one. */}
      {cycle?.status === 'Confirmed' && <StartDate key={`${cycle.id}:${cycle.startDate}`} cycle={cycle} me={me} />}

      <Profile key={`${me.displayName}:${me.timeZone}`} me={me} />

      <ListGroup
        title="Account"
        footer={
          <>
            <p>{online ? 'Export is a ZIP with a spreadsheet (CSV) of your cycles, categories and transactions, and one JSON file with everything.' : 'Needs a connection.'}</p>
            {me.isDemo ? <p>The demo is shared, so it can't be deleted.</p> : !online && <p>Deleting your account needs a connection.</p>}
          </>
        }
      >
        <ListRow id={exportId} label="Export my data" icon={Download} pending={exportData.isPending} disabled={!online} onClick={() => exportData.mutate()} />
        <ListRow label="Sign out" icon={LogOut} pending={leaving} onClick={leave} />
        {/* Decision D5. The demo is shared and the server refuses it (demo.account.undeletable), so it is not offered. */}
        {!me.isDemo && <ListRow label="Delete account" icon={Trash2} tone="destructive" disabled={!online} onClick={() => setDeleting(true)} />}
      </ListGroup>
      {/* Mounted only while open, so the typed word never survives a close. */}
      {deleting && <DeleteAccountSheet onClose={() => setDeleting(false)} onExportFirst={exportFirst} />}
    </Screen>
  )
}

// A download, not a write, but it needs the server. Fetched through the API client rather than a plain link, so a refusal
// (rate limit, signed out) is a toast here instead of a broken file in the browser's downloads.
function useExport() {
  const toast = useToast()
  return useMutation({
    mutationFn: () => api.download('/api/me/export'),
    onSuccess: ({ blob, fileName }) => {
      saveFile(blob, fileName ?? 'tightarse-export.zip')
      toast.show({ message: 'Export downloaded' })
    },
    onError: (error: Error) =>
      toast.show({ message: error instanceof NetworkError ? "Couldn't export. Check your connection and try again." : error.message, tone: 'error' }),
  })
}

// What the server checks for (DeleteAccount.Confirmation).
const CONFIRMATION = 'DELETE'

// A Sheet rather than a Dialog because it holds a field (MASTER 9: a Dialog is for confirmations only).
function DeleteAccountSheet({ onClose: onClosed, onExportFirst }: { onClose: () => void; onExportFirst: () => void }) {
  const { closing, close: onClose } = useExit(onClosed)
  const { signOut } = useSession()
  const toast = useToast()
  const online = useOnline()
  const field = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<string>()
  const confirmed = typed.trim() === CONFIRMATION

  // Straight to the API: deleting is the server's job and cannot be queued. The server has signed the session out by the
  // time it answers, so this device is cleared the way sign-out clears it, without asking the server again. The toast
  // lives above the session gate, so it is still showing on the sign-in screen.
  const remove = useMutation({
    mutationFn: () => api.delete('/api/me', { confirm: CONFIRMATION }),
    onSuccess: async () => {
      toast.show({ message: 'Your account and all its data have been deleted.' })
      await signOut({ accountDeleted: true })
    },
    onError: (error: Error) => {
      setProblem(error instanceof NetworkError ? "Couldn't delete your account. Check your connection and try again." : error.message)
      field.current?.focus()
    },
  })

  const canDelete = confirmed && online && !remove.isPending

  function submit(event: FormEvent) {
    event.preventDefault()
    if (canDelete) {
      setProblem(undefined)
      remove.mutate()
    }
  }

  return (
    <Sheet
      open
      title="Delete your account?"
      closing={closing}
      // Once the request is in flight the answer decides what happens next, so the sheet stays until it comes.
      onClose={() => !remove.isPending && onClose()}
      footer={
        <div className={styles.actions}>
          <Button variant="secondary" disabled={remove.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="delete-account" variant="destructive" icon={Trash2} pending={remove.isPending} disabled={!confirmed || !online}>
            Delete account
          </Button>
        </div>
      }
    >
      <form id="delete-account" className={styles.sheetBody} onSubmit={submit} noValidate>
        {problem && (
          <p role="alert" className={styles.problem}>
            <CircleAlert aria-hidden="true" className={styles.problemIcon} />
            {problem}
          </p>
        )}
        <p>
          This deletes your account and everything in it straight away: every cycle, category and transaction, and your profile. It can't be undone.
        </p>
        <p className={styles.detail}>Copies in our backups are gone within 7 days.</p>
        <div className={styles.exportFirst}>
          <p className={styles.detail}>Want a copy first? Export your data before you delete.</p>
          <Button variant="ghost" icon={Download} onClick={onExportFirst}>
            Export my data first
          </Button>
        </div>
        <Field
          ref={field}
          label={`Type ${CONFIRMATION} to confirm`}
          value={typed}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          hint={online ? undefined : 'Deleting your account needs a connection.'}
          onChange={(event) => setTyped(event.target.value)}
        />
      </form>
    </Sheet>
  )
}

function StartDate({ cycle, me }: { cycle: Cycle; me: Me }) {
  const today = todayIn(me.timeZone)
  const [open, setOpen] = useState(false)
  // The end date is shown, never asked for: a cycle is fixed at 30 days (CLAUDE.md decision 10).
  const ends = (start: string) => `Ends ${formatDate(addDays(start, me.cycleLengthDays - 1), today)}. A cycle is always ${me.cycleLengthDays} days.`

  return (
    <>
      <ListGroup title="Current cycle" footer={ends(cycle.startDate)}>
        <ListRow label="Start date" value={formatDate(cycle.startDate, today)} navigates onClick={() => setOpen(true)} />
      </ListGroup>
      {open && <StartDateSheet cycle={cycle} ends={ends} onClose={() => setOpen(false)} />}
    </>
  )
}

function StartDateSheet({ cycle, ends, onClose: onClosed }: { cycle: Cycle; ends: (start: string) => string; onClose: () => void }) {
  const { closing, close: onClose } = useExit(onClosed)
  const client = useQueryClient()
  const toast = useToast()
  const online = useOnline()
  const [startDate, setStartDate] = useState(cycle.startDate)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()

  // Straight to the API: the server re-dates every upcoming cycle with it and checks the overlap with the previous one,
  // neither of which a queued change could show.
  const move = useMutation({
    mutationFn: () => api.patch<Cycle>(`/api/cycles/${cycle.id}`, { startDate }),
    onSuccess: async () => {
      setAsking(false)
      onClose()
      toast.show({ message: 'Start date moved' })
      await client.invalidateQueries({ queryKey: ['cycles'] })
    },
    onError: (problem: Error) => {
      setAsking(false)
      setError(problem.message)
    },
  })

  return (
    <>
      <Sheet
        open
        title="Start date"
        closing={closing}
        onClose={() => !move.isPending && onClose()}
        footer={
          <Button fullWidth disabled={!online || !startDate || startDate === cycle.startDate} onClick={() => setAsking(true)}>
            Move start date
          </Button>
        }
      >
        <div className={styles.sheetBody}>
          <Field
            label="Start date"
            type="date"
            value={startDate}
            error={error}
            hint={startDate ? ends(startDate) : undefined}
            onChange={(event) => {
              setStartDate(event.target.value)
              setError(undefined)
            }}
          />
          {!online && <p className={styles.detail}>Needs a connection.</p>}
        </div>
      </Sheet>

      {/* MASTER 9, required use of a dialog. The safe choice is on the left. Transactions keep their cycle whatever the
          new dates are (story "Settings 6"), so nothing is said about them moving. */}
      <Dialog
        open={asking}
        title="Move the start date?"
        onClose={() => setAsking(false)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button pending={move.isPending} onClick={() => move.mutate()}>
              Move
            </Button>
          </>
        }
      >
        This also moves every upcoming cycle. Past cycles stay as they are.
      </Dialog>
    </>
  )
}

function Profile({ me }: { me: Me }) {
  const [open, setOpen] = useState(false)
  // Every visitor shares the demo's one User row, so the API refuses changes to it (demo.profile.readonly): the rows only
  // read.
  const edit = me.isDemo ? undefined : () => setOpen(true)

  return (
    <>
      <ListGroup title="Profile" footer={me.isDemo ? 'The demo profile is shared, so it cannot be changed.' : 'The time zone decides which day is "today", and so which cycle is current.'}>
        <ListRow label="Name" value={me.displayName} navigates={!me.isDemo} onClick={edit} />
        <ListRow label="Time zone" value={me.timeZone} navigates={!me.isDemo} onClick={edit} />
        <ListRow label="Currency" value={me.currency} />
      </ListGroup>
      {open && <ProfileSheet me={me} onClose={() => setOpen(false)} />}
    </>
  )
}

function ProfileSheet({ me, onClose: onClosed }: { me: Me; onClose: () => void }) {
  const { closing, close: onClose } = useExit(onClosed)
  const client = useQueryClient()
  const toast = useToast()
  const online = useOnline()
  const zoneId = useId()
  const nameField = useRef<HTMLInputElement>(null)
  const [displayName, setDisplayName] = useState(me.displayName)
  const [timeZone, setTimeZone] = useState(me.timeZone)
  const [nameError, setNameError] = useState<string>()
  const [problem, setProblem] = useState<string>()

  // The platform's own list (about 400), with the saved one kept even if this browser does not know it.
  const zones = useMemo(() => [...new Set([me.timeZone, ...Intl.supportedValuesOf('timeZone')])].sort(), [me.timeZone])

  const save = useMutation({
    mutationFn: (body: { displayName?: string; timeZone?: string }) => api.patch<Me>('/api/me', body),
    onSuccess: async () => {
      onClose()
      toast.show({ message: 'Profile saved' })
      await client.invalidateQueries({ queryKey: ['me'] })
    },
    onError: (error: Error) => setProblem(error.message),
  })

  const changed = displayName.trim() !== me.displayName || timeZone !== me.timeZone

  function submit(event: FormEvent) {
    event.preventDefault()
    setProblem(undefined)
    if (!displayName.trim()) {
      setNameError('Enter a name.')
      return nameField.current?.focus()
    }
    setNameError(undefined)
    // Only what changed: a null field is left as it is on the server.
    save.mutate({ ...(displayName.trim() !== me.displayName && { displayName: displayName.trim() }), ...(timeZone !== me.timeZone && { timeZone }) })
  }

  return (
    <Sheet
      open
      title="Profile"
      closing={closing}
      onClose={() => !save.isPending && onClose()}
      footer={
        <Button type="submit" form="profile" fullWidth pending={save.isPending} disabled={!changed || !online}>
          Save profile
        </Button>
      }
    >
      <form id="profile" className={styles.sheetBody} onSubmit={submit} noValidate>
        <Field ref={nameField} label="Display name" value={displayName} maxLength={100} error={nameError ?? problem} onChange={(event) => setDisplayName(event.target.value)} />
        <div className={styles.zone}>
          <label htmlFor={zoneId} className={styles.zoneLabel}>
            Time zone
          </label>
          <select id={zoneId} className={styles.select} value={timeZone} onChange={(event) => setTimeZone(event.target.value)}>
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
          <p className={styles.detail}>Decides which day is "today", and so which cycle is current.</p>
        </div>
        {!online && <p className={styles.detail}>Needs a connection.</p>}
      </form>
    </Sheet>
  )
}
