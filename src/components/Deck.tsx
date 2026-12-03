import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';

import { renderVrmThumbnail } from '../thumbnails';
import { LinkedText, Markdown, SessionPanel } from './SessionPanel';
import { CardUi } from './CardUi';
import { AtlasSection } from './AtlasSection';
import { FairyMark } from './FairyMark';
import { drawableCardUi } from '../deck/card-ui-tree';
import { fairySummary, readCard } from '../deck/fairy-summary';
import { DeckLinks, canOpenUrl, hasSessionBridge, openDeskUrl, type DeckLinkHandlers } from '../deck/session-context';
import { endedSessionIds, sessionPill, sessionRowTitle } from '../deck/session-text';
import { useDeckState } from '../deck/use-deck-state';
import {
  cardFocusParam,
  cardWhere,
  clampTitle,
  splitFlipper,
  clockLabel,
  clockTone,
  formatAge,
  dueLabel,
  sharedCause,
  transportNote,
  otherChoices,
  primaryChoice,
  staleLabel,
  wakeActionMessage,
  wakeAgeLabel,
  wakeBadge,
  type DeckDecision,
  type DeckState,
  type RelayRow,
  type WakeActionResult,
  type WakeInvestigateResult,
  type WakeRow,
} from '../deck/deck-types';
import {
  STALE_DECISION_DAYS,
  VISIBLE_CAP,
  awarenessLine,
  capList,
  clockIsBroken,
  decisionGroup,
  decisionSource,
  groupDecisions,
  healthySummary,
  moveCursor,
  nextActionLine,
  optionByIndex,
  answerByQuery,
  filterRows,
  orderRelay,
  plainAsk,
  relayNick,
  splitWakes,
  successorId,
  wakeCausePill,
  wakeHeldPill,
  wakeInvestigateMessage,
  wakeWhyLine,
  type AwarenessLine,
  desktopAwarenessText,
} from '../deck/inbox-view';
import { SPACE_NEXT_LINK, spaceCardLink } from '../deck/space-links';
import {
  NOW_IDLE,
  nowBatch,
  nowCounter,
  nowCurrent,
  nowKeyIntent,
  nowModeParam,
  nowOptions,
  nowPayload,
  nowQueue,
  nowReducer,
  nowWhy,
  type NowState,
} from '../deck/now-mode';

/**
 * The Desk panel — the "full UI/UX" that opens on right-click (owner redesign
 * 2026-08-25: floating beads instead of nested menus). Loaded by the same
 * bundle with `?deck=1`; every action routes through main's deck IPC, which
 * reuses the same functions the old menus used, so the panel is a VIEW, not a
 * second implementation.
 */

/** Open cards that are neither waiting nor from an ended session: the FYI ones. */
function fyiOnlyCount(state: { openCount: number; totalCount?: number; endedCount?: number }): number {
  return Math.max(0, (state.totalCount ?? 0) - state.openCount - (state.endedCount ?? 0));
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

function ChipIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z" />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13h10l1-13" />
    </svg>
  );
}

function DetachIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 4h5v5M20 4l-9 9" />
      <path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

function DeskIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3a9 9 0 0 0 0 18" />
      <path d="M12 8.8a3.2 3.2 0 0 0 0 6.4" />
    </svg>
  );
}

interface BridgeDeck {
  getState(): Promise<DeckState>;
  open(): void;
  close(): void;
  /** true/false = awask ran (or not); {pending:true} = a destructive card's approval
   *  was handed to the passkey (Windows Hello) window and lands when the owner signs. */
  answer(id: string, choice: string): Promise<boolean | { pending: true; via?: string }>;
  /** Most verbs answer a boolean; the wake verbs answer the daemon's
   *  {ok, detail, exitCode, started, pid} so the row can say what happened. */
  action(name: string, arg?: string): Promise<boolean | WakeActionResult | WakeInvestigateResult>;
  /** The thread under a relay message — the per-agent direct chat read path. */
  relayThread(messageId: string): Promise<RelayRow[]>;
}

function bridgeDeck(): BridgeDeck | null {
  const bridge = window.deskBridge as unknown as {
    deck?: BridgeDeck;
  } | undefined;
  return bridge?.deck ?? null;
}

/** The drop bridge is a top-level deskBridge method (preload), not part of
 *  deck. */
function bridgeFileDropped(file: File): Promise<DropVerdict> {
  const bridge = window.deskBridge as unknown as {
    fileDropped?: (f: File) => Promise<DropVerdict>;
  } | undefined;
  if (!bridge?.fileDropped) return Promise.resolve({ ok: false, reason: 'drop bridge unavailable' });
  try {
    return bridge.fileDropped(file);
  } catch {
    return Promise.resolve({ ok: false, reason: 'drop bridge unavailable' });
  }
}

/** "Share this": PROPOSE a share of the dropped file's original path (preload
 *  -> main -> drop-router routeShare -> Veil /api/storage/share). Nothing is
 *  published from here; a platform-disk share waits on a decision card. */
function bridgeFileShare(file: File): Promise<DropVerdict> {
  const bridge = window.deskBridge as unknown as {
    fileShare?: (f: File) => Promise<DropVerdict>;
  } | undefined;
  if (!bridge?.fileShare) return Promise.resolve({ ok: false, name: file.name, reason: 'share bridge unavailable' });
  try {
    return bridge.fileShare(file);
  } catch {
    return Promise.resolve({ ok: false, name: file.name, reason: 'share bridge unavailable' });
  }
}

function bridgeSubscribe(listener: (event: Record<string, unknown>) => void): () => void {
  const bridge = window.deskBridge as unknown as {
    subscribe?: (l: (event: Record<string, unknown>) => void) => () => void;
  } | undefined;
  if (!bridge?.subscribe) return () => {};
  try {
    return bridge.subscribe(listener);
  } catch {
    return () => {};
  }
}

const URGENCY_TONE: Record<string, string> = {
  critical: '#ff5d5d',
  high: '#ff9f43',
  normal: '#7aa2ff',
  low: '#5d7f8f',
};

function urgencyTone(urgency: string): string {
  return URGENCY_TONE[urgency] ?? URGENCY_TONE.normal;
}

/** "Oct 29" — a date the owner reads without doing arithmetic. Empty when the
 *  timestamp is absent or unparseable, so a caller can simply omit the clause. */
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** What a broken wake's count badge says: the streak AND since when, so the
 *  number is not the only thing on the row. A timeout with no counted streak
 *  still says what it was. */
function brokenCountLabel(wake: WakeRow): string {
  if (wake.consecutiveFailures > 0) {
    const since = fmtDate(wake.lastStartedAt ?? wake.lastFinishedAt);
    return since ? `${wake.consecutiveFailures}× since ${since}` : `${wake.consecutiveFailures}×`;
  }
  return 'timed out';
}

/** How many failing wakes get a full row; the rest fold into one line below. */
const BROKEN_PAGE = 3;

/** BROKEN — awrise's scheduled jobs, triaged (owner redesign 2026-10-28).
 *
 * Sixty full-height cards with OK / Disable / Run now buried the five that were
 * failing under the fifty-five that were fine. Now only the broken ones get a
 * row; the healthy ones are one summary line that opens into a dense table.
 *
 * The clock rule still holds: a silent clock is the failure that looks healthy,
 * so a stale clock LEADS the broken list, and the staleness of the snapshot is
 * said before any row. Every action goes to main -> the harness daemon.
 */
function WakesSection({
  wakes,
  nowMs,
  notes,
  pending,
  onAction,
}: {
  wakes: DeckState['wakes'];
  nowMs: number;
  notes: Record<string, string>;
  pending: Set<string>;
  onAction: (verb: 'enable' | 'disable' | 'run' | 'investigate', name: string) => void;
}) {
  const live = wakes.source === 'daemon' && wakes.installed === true;
  const { broken, healthy } = splitWakes(wakes.wakes);
  const clockBroken = clockIsBroken(wakes);
  const notice = wakes.source === 'stale'
    ? staleLabel(wakes, nowMs)
    : wakes.installed === false
      ? 'awrise not installed — no scheduled jobs on this host.'
      : wakes.error
        ? wakes.error
        : wakes.source === 'none'
          ? 'Reading the scheduler…'
          : '';
  const brokenCount = broken.length + (clockBroken ? 1 : 0);
  // ONE line says how bad it is and since when; the rows below are the top 3.
  const firstBroken = broken[0];
  const since = firstBroken ? fmtDate(firstBroken.lastStartedAt ?? firstBroken.lastFinishedAt) : '';
  const brokenHeader = brokenCount > 0
    ? `${brokenCount} wake${brokenCount === 1 ? '' : 's'} broken — `
      + `${firstBroken?.name || 'scheduler clock'}`
      + (broken.length > 1 ? ` +${broken.length - 1}` : '')
      + (since ? `, failing since ${since}` : '')
    : '';
  const actions = (wake: WakeRow, primary = false) => (
    <span className="deck-wake-actions">
      <button
        className={`deck-btn deck-btn-xs${primary ? ' deck-btn-primary' : ''}`}
        disabled={!live || wake.running || pending.has(wake.name)}
        title="Fire this wake once now — the schedule and the streak are unchanged"
        onClick={() => onAction('run', wake.name)}
      >
        Run now
      </button>
      {wake.consecutiveFailures > 0 ? (
        <button
          className="deck-btn deck-btn-xs"
          disabled={!live || pending.has(wake.name)}
          title="Dispatch an agent with this wake's why and output tail to find and fix the cause"
          onClick={() => onAction('investigate', wake.name)}
        >
          Investigate
        </button>
      ) : null}
      <button
        className="deck-btn deck-btn-xs"
        disabled={!live || pending.has(wake.name)}
        title={wake.enabled ? 'Stop scheduling this wake' : 'Schedule this wake again'}
        onClick={() => onAction(wake.enabled ? 'disable' : 'enable', wake.name)}
      >
        {wake.enabled ? 'Disable' : 'Enable'}
      </button>
    </span>
  );
  // The same row at two weights: the first is the one the owner acts on, the
  // next two are real but quieter, and the rest fold into one line.
  const brokenRow = (wake: WakeRow, primary = false) => {
    const cause = wakeCausePill(wake);
    const held = wakeHeldPill(wake, nowMs);
    return (
    <div className="deck-broken-row" key={wake.name}>
      <span className="deck-broken-name" title={wake.run || wake.name}>{wake.name}</span>
      <span className="deck-broken-count">{brokenCountLabel(wake)}</span>
      {cause ? <span className={`deck-wake-cause deck-wake-cause-${(wake.lastCause || '').replace(/[^a-z-]/g, '')}`}>{cause}</span> : null}
      {held ? <span className="deck-wake-held">{held}</span> : null}
      {/* The WHY (awrise read it off the run's output), one hover from the whole text. */}
      <span className="deck-broken-error" title={[wake.lastWhy, wake.lastState, wake.lastReason, wake.error].filter(Boolean).join(' — ')}>
        {wakeWhyLine(wake)}
      </span>
      <span className="deck-broken-age">{wakeAgeLabel(wake, nowMs)}</span>
      {actions(wake, primary)}
      {notes[wake.name] ? <span className="deck-wake-note">{notes[wake.name]}</span> : null}
    </div>
    );
  };
  return (
    <section className="deck-section" aria-label="Broken">
      <h2 className="deck-section-head">
        <span className="deck-section-icon"><ChipIcon /></span>
        Broken
        {brokenCount > 0 ? <span className="deck-section-sub">{brokenHeader}</span> : null}
      </h2>
      {notice ? <p className="deck-empty deck-notice">{notice}</p> : null}
      {wakes.schema === 1 ? (
        <p className="deck-empty">
          {wakes.migration || 'the awrise job file is v1 — run `awrise list` on this host to migrate it'}
        </p>
      ) : null}
      {clockBroken ? (
        <div className="deck-broken-row deck-broken-clock">
          <span className="deck-broken-name">scheduler clock</span>
          <span className="deck-broken-error">{clockLabel(wakes, nowMs)} — no wake runs on schedule</span>
        </div>
      ) : null}
      {broken.slice(0, BROKEN_PAGE).map((wake, i) => brokenRow(wake, i === 0))}
      {broken.length > BROKEN_PAGE ? (
        <details className="deck-fold">
          <summary>{broken.length - BROKEN_PAGE} more broken — run one to see it fail</summary>
          {broken.slice(BROKEN_PAGE).map((wake) => brokenRow(wake))}
        </details>
      ) : null}
      {brokenCount === 0 && live ? <p className="deck-empty">Nothing broken.</p> : null}
      {healthy.length > 0 ? (
        <details className="deck-fold">
          <summary>
            {healthySummary(healthy)}
            {!clockBroken && wakes.installed !== false && wakes.source !== 'none' ? (
              <span className={`deck-fold-meta deck-wake-clock-${clockTone(wakes)}`}> · {clockLabel(wakes, nowMs)}</span>
            ) : null}
          </summary>
          <table className="deck-wake-table">
            <tbody>
              {healthy.map((wake) => {
                const badge = wakeBadge(wake);
                return (
                  <tr key={wake.name}>
                    <td><span className={`deck-wake-dot deck-wake-${badge}`} title={badge} /></td>
                    <td className="deck-wake-table-name" title={wake.run || wake.name}>{wake.name}</td>
                    <td className="deck-wake-table-meta">{wake.every || (wake.at ? `at ${wake.at}` : '—')}</td>
                    <td className="deck-wake-table-meta">{wakeAgeLabel(wake, nowMs)}</td>
                    <td className="deck-wake-table-meta">{dueLabel(wake.nextDueAt, nowMs)}</td>
                    <td>{notes[wake.name] ? <span className="deck-wake-note">{notes[wake.name]}</span> : actions(wake)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      ) : null}
    </section>
  );
}

/**
 * One relay message as a timeline line: nick chip, kind chip, the text on ONE
 * line, age. Click opens the whole message in place (a finding cut off with no
 * way to read the rest was a message the owner could not actually receive).
 */
function RelayRowView({ row, nowMs }: { row: RelayRow; nowMs: number }) {
  const [open, setOpen] = useState(false);
  const kind = (row.kind || '').toLowerCase();
  const { nick, session } = relayNick(row.author);
  return (
    <div
      className={`deck-relay-line ${open ? 'deck-relay-line-open' : ''}`}
      role="button"
      tabIndex={0}
      title={open ? 'Click to collapse' : row.text.slice(0, 400)}
      onClick={() => setOpen((value) => !value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen((value) => !value); }
      }}
    >
      <span className="deck-relay-nick" title={row.author}>
        {nick}
        {session ? <span className="deck-relay-session">+{session.slice(0, 4)}</span> : null}
      </span>
      <span className={`deck-relay-kind deck-relay-kind-${kind || 'none'}`}>{kind}</span>
      <span className="deck-relay-one">
        {row.to && row.to.length ? <span className="deck-relay-to">to {row.to.join(', ')}</span> : null}
        {open ? null : row.text}
      </span>
      <span className="deck-relay-age">{formatAge(row.at, nowMs)}</span>
      {open ? <p className="deck-relay-text">{row.text}</p> : null}
    </div>
  );
}

const RELAY_FIRST_PAGE = 12;

function RelaySection({
  relay,
  channel,
  nowMs,
  onPost,
}: {
  relay: DeckState['relay'];
  channel: string;
  nowMs: number;
  onPost: (text: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [all, setAll] = useState(false);
  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    onPost(text);
  };
  // Requests and alerts pinned above findings/acks; the long tail one click away.
  const { pinned, rest } = orderRelay(relay);
  const shown = all ? rest : rest.slice(0, Math.max(0, RELAY_FIRST_PAGE - pinned.length));
  return (
    <section className="deck-section" aria-label="Agents">
      <h2 className="deck-section-head">
        <span className="deck-section-icon"><ChatIcon /></span>
        Agents
        {pinned.length > 0 ? <span className="deck-section-count" title="Requests and alerts">{pinned.length}</span> : null}
        <span className="deck-section-sub">{channel}</span>
      </h2>
      {relay.length === 0 ? (
        <p className="deck-empty">Relay unavailable or quiet — nothing recent in {channel}.</p>
      ) : (
        <div className="deck-relay-timeline">
          {pinned.map((row, index) => (
            <RelayRowView key={`p-${row.id ?? row.at}-${index}`} row={row} nowMs={nowMs} />
          ))}
          {pinned.length > 0 && shown.length > 0 ? <div className="deck-relay-divider" /> : null}
          {shown.map((row, index) => (
            <RelayRowView key={`r-${row.id ?? row.at}-${index}`} row={row} nowMs={nowMs} />
          ))}
          {shown.length < rest.length ? (
            <button className="deck-fold-more" onClick={() => setAll(true)}>
              Show {rest.length - shown.length} older
            </button>
          ) : null}
        </div>
      )}
      <div className="deck-relay-compose">
        <input
          className="deck-relay-input"
          placeholder={`Post to ${channel}…`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
        />
        <button className="deck-btn deck-btn-primary" title={`Post to ${channel} — visible to every connected session`} onClick={submit}>Send</button>
      </div>
    </section>
  );
}

/** The per-agent DIRECT chat pane (owner ask 2026-08-25): the relay thread
 *  under the agent's most recent #agents message IS the conversation — one
 *  agent at a time, composed with the same chrome as the group feed. */
function AgentChatPane({
  agent,
  rows,
  nowMs,
  onSend,
  onClose,
  links,
}: {
  agent: string;
  rows: RelayRow[];
  nowMs: number;
  onSend: (text: string) => void;
  onClose: () => void;
  /** Where else this agent's conversation lives: the thread it is working (a
   *  Discord or GitHub thread from Atlas' board) and its Discord DM. */
  links?: { threadUrl?: string; dmUrl?: string };
}) {
  const [draft, setDraft] = useState('');
  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    onSend(text);
  };
  // ── Push-to-talk (2026-08-29) ──────────────────────────────────────
  // Mic button + Ctrl+Space toggle: capture -> gateway transcribe -> the
  // transcript is filled in and sent, so "talk to the avatar" is one click.
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const toggleTalk = useCallback(async () => {
    const bridge = (window as unknown as {
      deskBridge?: { voiceTranscribe?: (b64: string, fmt: string) => Promise<string> };
    }).deskBridge;
    if (!bridge?.voiceTranscribe) {
      setDraft('(voice bridge unavailable)');
      return;
    }
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        for (const b of bytes) binary += String.fromCharCode(b);
        const b64 = btoa(binary);
        setRecording(false);
        const text = await bridge.voiceTranscribe!(b64, "webm");
        if (text.startsWith("ERROR:")) {
          setDraft(text);
          return;
        }
        if (text.trim()) {
          setDraft(text.trim());
          // "Talk to the avatar": the transcript goes out immediately.
          onSend(text.trim());
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch (error) {
      setDraft(`(mic unavailable: ${error instanceof Error ? error.message : String(error)})`);
    }
  }, [recording, onSend]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.code === "Space") {
        event.preventDefault();
        void toggleTalk();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleTalk]);
  return (
    <section className="deck-section" aria-label={`Chat with ${agent}`}>
      <h2 className="deck-section-head">
        <span className="deck-section-icon"><ChatIcon /></span>
        <FairyMark agent={agent} />
        <span className="deck-row-label" title={`Direct conversation with ${agent}`}>
          Chat with {agent}
        </span>
        {links?.threadUrl && canOpenUrl() ? (
          <button
            className="deck-chip"
            title={`Continue the thread ${agent} is working: ${links.threadUrl}`}
            onClick={() => void openDeskUrl(links.threadUrl as string)}
          >
            Continue thread
          </button>
        ) : null}
        {links?.dmUrl && canOpenUrl() ? (
          <button
            className="deck-chip"
            title={`${agent}'s Discord DM -- the same agent, the same memory`}
            onClick={() => void openDeskUrl(links.dmUrl as string)}
          >
            Discord DM
          </button>
        ) : null}
        <button
          className="deck-icon-btn deck-close-inline"
          aria-label="Close chat"
          title="Close this chat"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </h2>
      {rows.length === 0 ? (
        <p className="deck-empty">
          Nothing yet — send a message and {agent} answers here. The group chat
          is the {`#agents`} feed below.
        </p>
      ) : (
        rows.map((row, index) => (
          <RelayRowView key={`${row.id ?? 'chat'}-${index}`} row={row} nowMs={nowMs} />
        ))
      )}
      <div className="deck-relay-compose">
        <input
          className="deck-relay-input"
          placeholder={`Talk to ${agent}…`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
        />
        <button
          className="deck-btn deck-btn-primary"
          title={`Send to ${agent}`}
          onClick={submit}
        >
          Send
        </button>
        <button
          className={`deck-btn ${recording ? "deck-btn-record" : "deck-btn-mic"}`}
          title={recording ? "Stop recording (Ctrl+Space)" : "Push to talk — click to record (Ctrl+Space)"}
          onClick={() => void toggleTalk()}
        >
          {recording ? "● Stop" : "🎤 Talk"}
        </button>
      </div>
    </section>
  );
}

/**
 * A failure reason the owner can actually read. `reason` is typed string, but main hands back
 * whatever failed, and an object in a template literal renders as "[object Object]" — which is
 * what the market row showed on a 404. A string stays itself; an Error or a
 * {message|error|reason} object yields its text; anything else becomes JSON. Capped, so a wall
 * of JSON cannot take the pane over.
 */
export function reasonText(reason: unknown, fallback = 'unreachable'): string {
  const cap = (s: string) => (s.length > 160 ? `${s.slice(0, 157)}…` : s);
  if (reason == null) return fallback;
  if (typeof reason === 'string') return cap(reason.trim() || fallback);
  if (typeof reason === 'number' || typeof reason === 'boolean') return String(reason);
  if (reason instanceof Error) return cap(reason.message || fallback);
  if (typeof reason === 'object') {
    const o = reason as Record<string, unknown>;
    for (const key of ['message', 'error', 'reason', 'detail', 'statusText']) {
      const v = o[key];
      if (typeof v === 'string' && v.trim()) return cap(v.trim());
    }
    try { return cap(JSON.stringify(reason)); } catch { return fallback; }
  }
  return fallback;
}

/** One listing from the Aitherium marketplace (the subset the desk renders). */
interface MarketListing {
  id: string;
  name?: string;
  listing_type?: string;
  short_description?: string;
  description?: string;
  url?: string;
  pricing?: { model?: string; cost_per_unit?: number; unit_label?: string };
  tags?: string[];
}

/** What desk:market-install resolves (market-client.cjs installWithConsent). */
interface MarketInstallResult {
  ok: boolean;
  id: string;
  kind?: string;
  detail?: string;
  cancelled?: boolean;
  next?: string;
}

/** One matter-of-fact line for a listing's install outcome. */
function marketInstallLabel(res: MarketInstallResult | null | undefined): string {
  if (!res) return 'install failed — no answer from the desk';
  if (res.ok) {
    const next = (res.next ?? '').split('\n').find((line) => line.trim() && !line.trim().startsWith('#'));
    return `installed${res.kind ? ` (${res.kind})` : ''}${next ? ` — next: ${next.trim().slice(0, 80)}` : ''}`;
  }
  if (res.cancelled) return 'not installed — cancelled';
  return `not installed — ${reasonText(res.detail ?? 'unknown reason')}`;
}

/** Stable per-character hue so the roster reads as tiles instead of a text
 *  dump: the same name always gets the same colour, across restarts and
 *  machines (owner, 2026-09-10: "just a long list of avatars… not pleasant"). */
function avatarHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % 360;
}

/** One or two glyphs for the tile — the first letters of the first two
 *  slug segments ("fdl-1-0-vrm1---downloadable" -> "FD"), falling back to the
 *  first character for short or CJK names. */
function avatarInitials(name: string): string {
  const parts = name.split(/[-_\s]+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0]).join('');
  return (letters || name.slice(0, 2)).toUpperCase();
}

/** One avatar in the person's own library (main's libraryView shape). */
interface LibraryAvatar {
  id: string;
  name: string;
  rating: string;
  installed: boolean;
}

/** One VRoid Hub model as the broker shapes it. */
interface VroidModel {
  id: string;
  name: string;
  image?: string;
  downloadable: boolean;
  hearts?: number;
  r15?: boolean;
  r18?: boolean;
}

type InstallResult = { ok: boolean; name?: string | null; installed?: boolean; applied?: boolean; reason?: string | null };

interface StoreBridge {
  avatarLibrary?: () => Promise<{ ok: boolean; avatars: LibraryAvatar[]; reason?: string | null }>;
  vroidBrowse?: (source: string, keyword: string, cursor: string) => Promise<{
    ok: boolean; models: VroidModel[]; closed?: boolean; linked?: boolean | null; reason?: string;
  }>;
  avatarInstall?: (kind: 'library' | 'vroid', id: string) => Promise<InstallResult>;
}

/** The sentence an install result earns, for the status line under the store. */
function installSentence(result: InstallResult): string {
  if (!result.ok) return reasonText(result.reason, 'could not install');
  const who = result.name ?? 'it';
  if (result.applied === false) return reasonText(result.reason, `${who} is installed but hidden`);
  return result.installed ? `${who} installed and on stage` : `${who} is already here — switched to it`;
}

/**
 * Your avatars + VRoid Hub (W4-04): the person's own avatar library and a VRoid
 * search with their own VRoid account, both through the broker. Choosing one
 * installs it into characters/ (once) and puts it on stage. This replaced
 * model-browser.py, the separate python page.
 */
function storeBridge(): StoreBridge | undefined {
  return (window.deskBridge as unknown as { deck?: StoreBridge } | undefined)?.deck;
}

function AvatarStore() {
  const [library, setLibrary] = useState<{ ok: boolean; avatars: LibraryAvatar[]; reason?: string | null } | null>(null);
  const [keyword, setKeyword] = useState('');
  const [source, setSource] = useState<'search' | 'hearts' | 'mine' | 'staff_picks'>('search');
  const [vroid, setVroid] = useState<{ ok: boolean; models: VroidModel[]; closed?: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');

  const loadLibrary = useCallback(() => {
    const api = storeBridge();
    if (!api?.avatarLibrary) return;
    void api.avatarLibrary()
      .catch((err: unknown) => ({ ok: false, avatars: [], reason: reasonText(err) }))
      .then((res) => setLibrary(res ?? { ok: false, avatars: [], reason: 'unreachable' }));
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const search = useCallback((src: typeof source, kw: string) => {
    const api = storeBridge();
    if (!api?.vroidBrowse) return;
    setBusy('vroid');
    void api.vroidBrowse(src, kw, '')
      .catch((err: unknown) => ({ ok: false, models: [], reason: reasonText(err) }))
      .then((res) => {
        setVroid(res ?? { ok: false, models: [], reason: 'unreachable' });
        setBusy('');
      });
  }, []);

  const install = useCallback((kind: 'library' | 'vroid', id: string) => {
    const api = storeBridge();
    if (!api?.avatarInstall || busy) return;
    setBusy(`${kind}:${id}`);
    setStatus('Installing…');
    void api.avatarInstall(kind, id)
      .catch((err: unknown) => ({ ok: false, reason: reasonText(err) }))
      .then((res) => {
        setStatus(installSentence(res ?? { ok: false, reason: 'unreachable' }));
        setBusy('');
        if (kind === 'library') loadLibrary();
      });
  }, [busy, loadLibrary]);

  if (!storeBridge()?.avatarLibrary) return null;
  const avatars = library?.avatars ?? [];

  return (
    <div className="deck-avatar-store" aria-label="Your avatars and VRoid Hub">
      <p className="deck-empty">
        Your library {library == null ? '— loading…' : library.ok ? `— ${avatars.length} avatars` : `— ${reasonText(library.reason)}`}
      </p>
      {avatars.map((a) => (
        <div className="deck-row deck-row-static" key={a.id}>
          <span className="deck-row-label">
            {a.name}
            <span className="deck-card-age"> · {a.rating}{a.installed ? ' · on this desk' : ''}</span>
          </span>
          <button
            className="deck-chip"
            disabled={busy !== ''}
            title={a.installed ? `Switch the desk to ${a.name}` : `Install ${a.name} on this desk and switch to it`}
            onClick={() => install('library', a.id)}
          >
            {a.installed ? 'Use' : 'Install'}
          </button>
        </div>
      ))}
      <p className="deck-empty">VRoid Hub — with your own VRoid account</p>
      <div className="deck-row deck-row-static">
        <select
          className="deck-chip"
          aria-label="VRoid Hub source"
          value={source}
          onChange={(event) => {
            const next = event.target.value as typeof source;
            setSource(next);
            search(next, keyword.trim());
          }}
        >
          <option value="search">Search</option>
          <option value="hearts">Your hearts</option>
          <option value="mine">Your models</option>
          <option value="staff_picks">Staff picks</option>
        </select>
        <input
          className="deck-relay-input"
          placeholder="Search VRoid Hub…"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') search(source, keyword.trim());
          }}
        />
      </div>
      {busy === 'vroid' ? <p className="deck-empty">Searching VRoid Hub…</p> : null}
      {vroid && !vroid.ok ? <p className="deck-empty">{reasonText(vroid.reason)}</p> : null}
      {vroid?.ok && vroid.models.length === 0 ? <p className="deck-empty">Nothing found.</p> : null}
      {(vroid?.models ?? []).slice(0, 24).map((m) => (
        <div className="deck-row deck-row-static" key={m.id}>
          <span className="deck-row-label">
            {m.name || m.id}
            <span className="deck-card-age">
              {m.r18 ? ' · R18' : m.r15 ? ' · R15' : ''}{m.downloadable ? '' : ' · not downloadable'}
            </span>
          </span>
          {m.downloadable ? (
            <button
              className="deck-chip"
              disabled={busy !== ''}
              title={`Download ${m.name || m.id} with your VRoid account and put it on this desk`}
              onClick={() => install('vroid', m.id)}
            >
              Install
            </button>
          ) : null}
        </div>
      ))}
      {status ? <p className="deck-empty" role="status">{status}</p> : null}
    </div>
  );
}

function ModelsMarketSection({
  characters,
  characterModels,
  activeCharacter,
  agentCharacters,
  onAction,
}: {
  characters: string[];
  characterModels: Record<string, string>;
  activeCharacter: string;
  agentCharacters: Record<string, string>;
  onAction: (name: string, arg?: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [market, setMarket] = useState<{
    ok: boolean;
    listings: MarketListing[];
    reason?: string;
  }>({ ok: false, listings: [] });
  const [marketBusy, setMarketBusy] = useState(false);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const runMarket = useCallback((q: string) => {
    const deck = window.deskBridge as unknown as {
      deck?: { marketBrowse?: (q: string) => Promise<typeof market> };
    } | undefined;
    if (!deck?.deck?.marketBrowse) return;
    setMarketBusy(true);
    void deck.deck.marketBrowse(q).catch((err: unknown) => (
      { ok: false, listings: [], reason: reasonText(err) }
    )).then((res) => {
      setMarket(res ?? { ok: false, listings: [], reason: 'unreachable' });
      // a rejected bridge call is a reason too, not a silent empty grid
      setMarketBusy(false);
    });
  }, []);

  useEffect(() => {
    runMarket('');
  }, [runMarket]);

  // Install: main confirms (twice for third-party code), then runs `adk pack install`.
  // Per-listing state so a row says what happened: installing, installed, or the reason.
  const [installs, setInstalls] = useState<Record<string, string>>({});
  const installListing = useCallback((id: string) => {
    const deck = window.deskBridge as unknown as {
      deck?: { marketInstall?: (id: string) => Promise<MarketInstallResult> };
    } | undefined;
    if (!deck?.deck?.marketInstall) {
      setInstalls((s) => ({ ...s, [id]: 'install needs a newer desk' }));
      return;
    }
    setInstalls((s) => ({ ...s, [id]: 'installing…' }));
    void deck.deck.marketInstall(id).catch((err: unknown) => (
      { ok: false, id, detail: reasonText(err) } as MarketInstallResult
    )).then((res) => {
      setInstalls((s) => ({ ...s, [id]: marketInstallLabel(res) }));
    });
  }, []);

  // Real previews (owner, 2026-09-10): cached thumbnail if one exists, else
  // render the character's own model offscreen ONCE and store it beside the
  // model. Serialized by thumbnails.ts; failed names stay on the monogram
  // tile for this session rather than retrying in a loop.
  const previewsAttempted = useRef<Set<string>>(new Set());
  useEffect(() => {
    const bridge = window.deskBridge as unknown as {
      deck?: {
        characterThumb?: (name: string) => Promise<string | null>;
        saveCharacterThumb?: (name: string, dataUrl: string) => Promise<boolean>;
      };
    } | undefined;
    const api = bridge?.deck;
    if (!api?.characterThumb) return;
    let cancelled = false;
    for (const name of characters) {
      if (previewsAttempted.current.has(name)) continue;
      const modelUrl = characterModels[name];
      previewsAttempted.current.add(name);
      void (async () => {
        const cached = await api.characterThumb!(name).catch(() => null);
        if (cancelled) return;
        if (cached) {
          setThumbs((prev) => ({ ...prev, [name]: cached }));
          return;
        }
        if (!modelUrl) return;
        const rendered = await renderVrmThumbnail(name, modelUrl);
        if (cancelled || !rendered) return;
        setThumbs((prev) => ({ ...prev, [name]: rendered }));
        void api.saveCharacterThumb?.(name, rendered);
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [characters, characterModels]);

  const needle = query.trim().toLowerCase();
  const filtered = characters.filter((c) => c.toLowerCase().includes(needle));
  const ownedBy = (name: string) => {
    const agent = Object.entries(agentCharacters).find(([, c]) => c === name);
    return agent ? agent[0] : '';
  };
  const price = (l: MarketListing) => {
    const p = l.pricing;
    if (!p) return 'free';
    if (p.model === 'free') return 'free';
    return `${p.cost_per_unit ?? '?'}${p.unit_label ? `/${p.unit_label}` : ''}${p.model ? ` · ${p.model}` : ''}`;
  };

  return (
    <section className="deck-section" aria-label="Models and market">
      <h2 className="deck-section-head">
        <span className="deck-section-icon"><ChipIcon /></span>
        Models &amp; market
      </h2>
      <input
        className="deck-relay-input"
        placeholder="Filter characters… or search the aitherium market"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') runMarket(query.trim());
        }}
      />
      <p className="deck-empty">
        Installed — {filtered.length} of {characters.length} characters
        <button
          className="deck-chip deck-add-character"
          title="Add a character — enroll a downloaded .vrm, get one from VRoid Hub, or open the characters folder"
          onClick={() => onAction('add-character')}
        >
          + Add
        </button>
      </p>
      {characters.length === 0 ? (
        <div className="deck-avatar-empty">
          <p>No characters yet — Aither ships none.</p>
          <button className="deck-chip" onClick={() => onAction('add-character')}>
            Get one from VRoid Hub…
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <p className="deck-empty">Nothing matches “{query.trim()}”.</p>
      ) : (
        <div className="deck-avatar-grid" role="list">
          {filtered.map((name) => {
            const owner = ownedBy(name);
            return (
              <button
                key={name}
                role="listitem"
                className={`deck-avatar-card${name === activeCharacter ? ' is-active' : ''}`}
                title={owner
                  ? `Switch the desk to ${name} (assigned to ${owner})`
                  : `Switch the desk to ${name}`}
                onClick={() => onAction('switch-character', name)}
              >
                <span
                  className="deck-avatar-tile"
                  style={{ '--avatar-hue': String(avatarHue(name)) } as CSSProperties}
                >
                  {thumbs[name] ? (
                    <img className="deck-avatar-img" src={thumbs[name]} alt="" draggable={false} />
                  ) : (
                    avatarInitials(name)
                  )}
                </span>
                <span className="deck-avatar-name">{name}</span>
                {owner ? <span className="deck-avatar-agent">{owner}</span> : null}
                {name === activeCharacter ? <span className="deck-avatar-live">active</span> : null}
              </button>
            );
          })}
        </div>
      )}
      <AvatarStore />
      <p className="deck-empty">
        Aitherium market {marketBusy ? '— searching…' : market.ok ? `— ${(market.listings ?? []).length} packs` : `— ${reasonText(market.reason)}`}
      </p>
      {(market.listings ?? []).slice(0, 10).map((l) => (
        <div className="deck-row deck-row-static" key={l.id}>
          <span className="deck-row-label">
            {l.name ?? l.id}
            <span className="deck-card-age"> · {l.listing_type ?? 'pack'} · {price(l)}</span>
            {installs[l.id] && <span className="deck-card-age"> · {installs[l.id]}</span>}
          </span>
          {l.url && (
            <button
              className="deck-chip"
              title={l.short_description ?? l.description ?? ''}
              onClick={() => onAction('market-open', l.url as string)}
            >
              Open
            </button>
          )}
          <button
            className="deck-chip"
            title={`adk pack install ${l.id}`}
            disabled={installs[l.id] === 'installing…'}
            onClick={() => installListing(l.id)}
          >
            Install
          </button>
        </div>
      ))}
    </section>
  );
}


/**
 * NEEDS YOU — every open decision as a compact list, grouped by what it asks
 * (owner redesign 2026-10-28). The pager it replaces showed "1 of 122": one card
 * owned the stage and the other 121 were invisible. Now each card is one line
 * (title, source, age); a click or Enter opens it IN PLACE to answer, and
 * answering opens the next one. j/k move, Enter opens, Esc closes.
 *
 * Cards older than 7 days fold into one group with bulk verbs — both are the
 * per-card verbs main already has (`card-later` = 4 h off the needs-you strip,
 * `card-not-needed` = awask cancel, the asking session is told), run one at a
 * time. No new endpoint.
 */
const GROUP_PAGE = VISIBLE_CAP;

/** Exported for the render tests (Deck.inbox.test.tsx). */
export function NeedsYouSection({
  cards,
  fyi,
  openCount,
  nowMs,
  onAnswer,
  onPopout,
  onPopupAll,
  onSpace,
  focus,
  onFocusCard,
}: {
  cards: DeckDecision[];
  fyi: DeckDecision[];
  openCount: number;
  nowMs: number;
  onAnswer: (id: string, choice: string) => void;
  onPopout: (id: string) => void;
  onPopupAll: () => void;
  /** Open a BeadSpace link; absent when this desk build has no Space pane. */
  onSpace?: (link: string) => void;
  /** A card the owner clicked somewhere else (tray row, chip, ?card=): open it.
   *  `nonce` re-applies the same id after the owner moved away. */
  focus?: { id: string; nonce: number } | null;
  /** A `d-xxxx` link inside card text was clicked: open that card here. */
  onFocusCard?: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [staleOpen, setStaleOpen] = useState(false);
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  // Typed text narrows the list (title/summary/source); typing an option's key
  // answers the focused card. It NEVER re-ranks -- filterRows keeps the store's
  // order, so the cursor does not jump while the owner types.
  const [query, setQuery] = useState('');
  // A group shows its first GROUP_PAGE cards; "N more" opens the rest.
  const [more, setMore] = useState<Set<string>>(() => new Set());
  // `scope` says WHICH bulk control owns the progress line: the stale fold's
  // Later / Dismiss all, or the "from ended sessions" chip on Blocked on you.
  const [bulk, setBulk] = useState<{ verb: string; done: number; total: number; refused: number; scope: 'stale' | 'ended' } | null>(null);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [confirmLater, setConfirmLater] = useState(false);
  const [confirmEnded, setConfirmEnded] = useState(false);
  // A bulk run is a loop of clicks; the owner must be able to stop it.
  const cancelBulk = useRef(false);
  const rows = query ? filterRows(cards, query) : cards;
  const { groups, stale } = groupDecisions(rows, nowMs);
  // THE next action — one line, before any group, so nothing has to be scanned.
  const next = nextActionLine(rows, openCount);
  const nextChoice = next ? next.choice : null;
  // FYI keeps the same five-and-a-fold shape as every other list here.
  const fyiCap = capList(fyi, VISIBLE_CAP);

  // The visible order, which j/k walk and "answer opens the next" follows.
  const shownCards = (key: string, list: DeckDecision[]) => (more.has(key) ? list : capList(list, GROUP_PAGE).shown);
  const visible: string[] = [
    ...groups.filter((g) => !folded.has(g.key)).flatMap((g) => shownCards(g.key, g.cards).map((c) => c.id)),
    ...(staleOpen ? stale.map((c) => c.id) : []),
  ];
  const allIds = rows.map((c) => c.id);
  const previousIds = useRef<string[]>(allIds);

  // What a link inside card text can do: a d-xxxx id that is waiting HERE opens
  // that card (an answered one stays plain text); URLs and PRs open in Aither
  // Browser when this main can (deck.openUrl), else stay plain text.
  const cardIdsKey = cards.map((c) => c.id).join('|');
  const links = useMemo<DeckLinkHandlers>(() => {
    const ids = new Set(cardIdsKey ? cardIdsKey.split('|') : []);
    return {
      repo: '',
      focusCard: onFocusCard,
      hasCard: (id: string) => ids.has(id),
      openUrl: canOpenUrl() ? (url: string) => { void openDeskUrl(url); } : undefined,
    };
  }, [cardIdsKey, onFocusCard]);

  // An answered card leaves the list: open the card now in its slot.
  const idsKey = allIds.join('|');
  useEffect(() => {
    const before = previousIds.current;
    previousIds.current = allIds;
    if (expanded && !allIds.includes(expanded)) {
      const next = successorId(before, allIds, expanded);
      setExpanded(next);
      setCursor(next);
    }
    // allIds is derived from idsKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  // Applied once per nonce, and only once the card is IN the list (the first
  // deck-state can land after the focus request).
  const appliedFocus = useRef(0);
  useEffect(() => {
    if (!focus || appliedFocus.current === focus.nonce) return;
    const target = cards.find((c) => c.id === focus.id);
    if (!target) return;
    appliedFocus.current = focus.nonce;
    if (stale.some((c) => c.id === target.id)) setStaleOpen(true);
    setMore((current) => new Set(current).add(decisionGroup(target)));
    setFolded((current) => {
      const key = decisionGroup(target);
      if (!current.has(key)) return current;
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    setExpanded(target.id);
    setCursor(target.id);
  }, [focus, cards, stale]);

  useEffect(() => {
    if (!cursor) return;
    document.querySelector(`[data-ny-id="${cursor}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cursor, expanded]);

  // j/k/enter/esc — only when the owner is not typing in a field.
  const visibleKey = visible.join('|');
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]'))) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'j' || event.key === 'ArrowDown') {
        event.preventDefault();
        setCursor((current) => moveCursor(visible, current, 1));
      } else if (event.key === 'k' || event.key === 'ArrowUp') {
        event.preventDefault();
        setCursor((current) => moveCursor(visible, current, -1));
      } else if (/^[1-9]$/.test(event.key) && cursor) {
        // 1-9 answer the FOCUSED row's option, collapsed or not: the owner asked
        // to answer without clicking a row open first.
        const card = rows.find((c) => c.id === cursor);
        const option = card ? optionByIndex(card.options, Number(event.key)) : null;
        if (option) {
          event.preventDefault();
          onAnswer(card!.id, option.key);
        }
      } else if (event.key === 'Enter' && cursor && !(target && target.closest('button, [role="button"]'))) {
        event.preventDefault();
        const card = rows.find((c) => c.id === cursor);
        // An OPEN card takes its recommendation on Enter; a closed one opens.
        if (card && expanded === cursor) {
          const choice = primaryChoice(card);
          if (choice) { onAnswer(card.id, choice.key); return; }
        }
        setExpanded((current) => (current === cursor ? null : cursor));
      } else if (event.key === 'Escape') {
        // Esc COLLAPSES first; only the second Esc leaves the inbox. It never
        // answers, snoozes or hides a card.
        if (expanded) setExpanded(null);
        else bridgeDeck()?.close();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // visible is derived from visibleKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleKey, cursor]);

  const toggle = (id: string) => {
    setCursor(id);
    setExpanded((current) => (current === id ? null : id));
  };

  /** One verb over a set of cards (every stale card, or the Blocked cards whose
   *  session has ended), one at a time, and say how it went. */
  const runBulk = async (
    verb: 'card-later' | 'card-not-needed',
    ids: string[] = stale.map((c) => c.id),
    scope: 'stale' | 'ended' = 'stale',
  ) => {
    const deck = bridgeDeck();
    if (!deck || bulk || ids.length === 0) return;
    cancelBulk.current = false;
    let refused = 0;
    setBulk({ verb, done: 0, total: ids.length, refused: 0, scope });
    for (let i = 0; i < ids.length; i += 1) {
      if (cancelBulk.current) break;
      try {
        const ok = await deck.action(verb, ids[i]);
        if (!ok) refused += 1;
      } catch {
        refused += 1;
      }
      setBulk({ verb, done: i + 1, total: ids.length, refused, scope });
    }
    setConfirmDismiss(false);
    setConfirmLater(false);
    setConfirmEnded(false);
    window.setTimeout(() => setBulk(null), 6000);
  };

  /** The progress line + Cancel a running bulk shows in place of its buttons. */
  const bulkProgress = (active: NonNullable<typeof bulk>) => (
    <>
      <span className="deck-ny-bulk-note" role="status">
        {active.verb === 'card-later' ? 'Snoozing' : 'Withdrawing'} {active.done}/{active.total}
        {active.refused ? ` · ${active.refused} refused` : ''}
      </span>
      <button
        className="deck-btn deck-btn-xs"
        title="Stop after the card in flight"
        onClick={() => { cancelBulk.current = true; }}
      >
        Cancel
      </button>
    </>
  );

  const row = (card: DeckDecision) => {
    const open = expanded === card.id;
    const source = decisionSource(card);
    // A session card is titled by its session ("Desktop canvas layout"), not by
    // the raiser's "Claude Code needs you: <project> — " boilerplate, and wears
    // the session's state where the bare "claude-code" source label used to be.
    const title = card.sessionId ? sessionRowTitle(card) : card.title;
    const pill = sessionPill(card.session);
    return (
      <div key={card.id} className={`deck-ny-item ${open ? 'deck-ny-item-open' : ''}`}>
        <div
          className={`deck-ny-row ${cursor === card.id ? 'deck-ny-row-cursor' : ''}`}
          data-ny-id={card.id}
          role="button"
          tabIndex={0}
          aria-expanded={open}
          title={card.summary || card.title}
          onClick={() => toggle(card.id)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(card.id); }
          }}
        >
          <span className="deck-urgency-dot" style={{ background: urgencyTone(card.urgency) }} />
          <FairyMark agent={card.agent} />
          <span className="deck-ny-title">{title}</span>
          {pill ? (
            <span
              className={`deck-session-pill deck-session-pill-${pill}`}
              title={pill === 'ended'
                ? 'The session that asked has ended'
                : pill === 'working'
                  ? 'The session that asked is live and working'
                  : 'The session that asked is live, waiting at its prompt'}
            >
              {pill}
            </span>
          ) : source ? <span className="deck-ny-source">{source}</span> : null}
          <time className="deck-ny-age">{formatAge(card.createdAt, nowMs)}</time>
        </div>
        {open ? (
          <div className="deck-ny-body">
            <div className="deck-ny-tools">
              <button
                className="deck-chip"
                title="Open this card in its own pop-out answer window"
                onClick={() => onPopout(card.id)}
              >
                Pop out
              </button>
              <button
                className="deck-chip"
                title="Copy this card's full text, facts, and options to the clipboard"
                onClick={(ev) => {
                  const btn = ev.currentTarget;
                  const lines = [
                    card.title,
                    `Card: ${card.id}`,
                    card.summary || '',
                    ...(card.facts || []).map((f) => `- ${f}`),
                    ...(card.options || []).map((o, i) => `${i + 1}. ${o.label}${o.consequence ? ` — ${o.consequence}` : ''}`),
                  ].filter(Boolean).join('\n');
                  void navigator.clipboard?.writeText(lines).then(() => {
                    btn.textContent = 'Copied ✓';
                    window.setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
                  });
                }}
              >
                Copy
              </button>
              <button
                className="deck-chip"
                title="Copy card context and open Aither Chat so an agent can handle it"
                onClick={() => {
                  const lines = [
                    `Handle decision card ${card.id}: ${card.title}`,
                    card.summary || '',
                    ...(card.facts || []).map((f) => `- ${f}`),
                  ].filter(Boolean).join('\n');
                  void navigator.clipboard?.writeText(lines);
                  void window.deskBridge?.runCommand?.('chat.open');
                }}
              >
                Send to agent
              </button>
              <button
                className="deck-chip"
                title="Copy card context and open the built-in Terminal"
                onClick={() => {
                  const lines = [
                    `# ${card.id}: ${card.title}`,
                    card.summary || '',
                    ...(card.facts || []).map((f) => `# - ${f}`),
                  ].filter(Boolean).join('\n');
                  void navigator.clipboard?.writeText(lines);
                  void window.deskBridge?.runCommand?.('terminal.open');
                }}
              >
                Terminal
              </button>
              {onSpace && spaceCardLink(card.id) ? (
                <a
                  className="deck-space-link"
                  href={spaceCardLink(card.id) ?? undefined}
                  title="Show this ask on the system it concerns, in Space"
                  onClick={(event) => {
                    event.preventDefault();
                    const link = spaceCardLink(card.id);
                    if (link) onSpace(link);
                  }}
                >
                  in space
                </a>
              ) : null}
              <span className="deck-ny-id">{card.id}</span>
            </div>
            {/* key: a new card is a new row -- never carry the last card's field or verdict over. */}
            <DecisionRow key={card.id} card={card} nowMs={nowMs} onAnswer={onAnswer} />
          </div>
        ) : null}
      </div>
    );
  };

  const toggleGroup = (key: string) => setFolded((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });

  return (
    <DeckLinks.Provider value={links}>
    <section className="deck-section" aria-label="Needs you" data-current-card={expanded ?? ''}>
      <h2 className="deck-section-head">
        <span className="deck-section-icon"><BellIcon /></span>
        Needs you
        {/* The deck header already states "1 of N waiting". Here the count is a
            number, and nothing at all when there is nothing to answer — a red
            pill reading "all clear" is an alarm for a good state. */}
        {openCount > 0 ? <span className="deck-section-count">{openCount}</span> : null}
        {cards.length > 0 ? (
          <button className="deck-chip deck-head-chip" title="Every waiting card in its own answer window" onClick={onPopupAll}>
            Answer window
          </button>
        ) : null}
      </h2>
      {cards.length > 0 ? (
        <input
          className="deck-ny-filter"
          type="search"
          value={query}
          placeholder="Filter cards — or type an option key and press Enter"
          aria-label="Filter decision cards"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            const card = cursor ? rows.find((c) => c.id === cursor) : null;
            const option = card && query.trim() ? answerByQuery(card.options, query) : null;
            if (card && option) onAnswer(card.id, option.key);
          }}
        />
      ) : null}
      {cards.length === 0 ? (
        <p className="deck-empty">Nothing waiting — every session is unblocked.</p>
      ) : (
        <>
          {/* ONE line the owner acts on, before any group: the top card, how much
              sits behind it, and a button that answers it through the same path. */}
          {next ? (
            <div className="deck-next">
              <div className="deck-next-main">
                <span className="deck-next-kicker">Next</span>
                <span className="deck-next-line" title={next.line}>{next.line}</span>
                <span className="deck-next-after">{next.after}</span>
              </div>
              <button
                className="deck-btn deck-btn-xs deck-btn-primary"
                title={nextChoice ? `Answer now: ${nextChoice.label}` : 'Open the card to answer it'}
                onClick={() => { if (nextChoice) onAnswer(next.id, nextChoice.key); else toggle(next.id); }}
              >
                {nextChoice ? nextChoice.label : 'Open'}
              </button>
              <button className="deck-btn deck-btn-xs" onClick={onPopupAll}>
                All {openCount} — open Inbox
              </button>
            </div>
          ) : null}
          {rows.length === 0 ? (
            <p className="deck-empty">No card matches “{query}”.</p>
          ) : null}
          {groups.map((group) => {
            // Blocked cards whose asking session has ENDED: nobody is waiting on
            // them any more. One chip withdraws exactly those (same mechanics and
            // two-click confirm as the stale fold's "Dismiss all").
            const ended = group.key === 'blocked' ? endedSessionIds(group.cards) : [];
            return (
            <div className="deck-ny-group" key={group.key}>
              <div className="deck-ny-group-bar">
                <button
                  className="deck-ny-group-head"
                  aria-expanded={!folded.has(group.key)}
                  onClick={() => toggleGroup(group.key)}
                >
                  <span className="deck-ny-caret">{folded.has(group.key) ? '▸' : '▾'}</span>
                  {group.label}
                  <span className="deck-ny-group-count">{group.cards.length}</span>
                </button>
                {ended.length > 0 ? (
                  bulk && bulk.scope === 'ended' ? bulkProgress(bulk) : (
                    <button
                      className={`deck-chip deck-ny-ended-chip${confirmEnded ? ' deck-ny-ended-chip-confirm' : ''}`}
                      disabled={bulk !== null}
                      title={`Withdraw the ${ended.length} card${ended.length === 1 ? '' : 's'} whose session has ended; each is marked "owner: not needed"`}
                      onClick={() => (confirmEnded ? void runBulk('card-not-needed', ended, 'ended') : setConfirmEnded(true))}
                      onBlur={() => setConfirmEnded(false)}
                    >
                      {confirmEnded
                        ? `Withdraw ${ended.length}?`
                        : `${ended.length} from ended session${ended.length === 1 ? '' : 's'} — close ${ended.length === 1 ? 'it' : 'them'}`}
                    </button>
                  )
                ) : null}
              </div>
              {folded.has(group.key) ? null : shownCards(group.key, group.cards).map(row)}
              {!folded.has(group.key) && group.cards.length > GROUP_PAGE && !more.has(group.key) ? (
                <button className="deck-fold-more" onClick={() => setMore((current) => new Set(current).add(group.key))}>
                  {capList(group.cards, GROUP_PAGE).more} more
                </button>
              ) : null}
            </div>
            );
          })}
          {stale.length > 0 ? (
            <div className="deck-ny-group deck-ny-group-stale">
              <div className="deck-ny-group-bar">
                <button
                  className="deck-ny-group-head"
                  aria-expanded={staleOpen}
                  onClick={() => setStaleOpen((v) => !v)}
                >
                  <span className="deck-ny-caret">{staleOpen ? '▾' : '▸'}</span>
                  {staleOpen
                    ? `Older than ${STALE_DECISION_DAYS} days`
                    : `${stale.length} more — none older than ${STALE_DECISION_DAYS}d shown`}
                  {staleOpen ? <span className="deck-ny-group-count">{stale.length}</span> : null}
                </button>
                {bulk && bulk.scope === 'stale' ? bulkProgress(bulk) : (
                  <>
                    <button
                      className={`deck-btn deck-btn-xs ${confirmLater ? 'deck-btn-primary' : ''}`}
                      disabled={bulk !== null}
                      title="Off the needs-you strip and the tray for 4 hours (the cards stay open)"
                      onClick={() => (confirmLater ? void runBulk('card-later') : setConfirmLater(true))}
                      onBlur={() => setConfirmLater(false)}
                    >
                      {confirmLater ? `Later ${stale.length}?` : 'Later'}
                    </button>
                    <button
                      className={`deck-btn deck-btn-xs ${confirmDismiss ? 'deck-btn-danger' : ''}`}
                      disabled={bulk !== null}
                      title={`Withdraw all ${stale.length}; each asking session is told "owner: not needed"`}
                      onClick={() => (confirmDismiss ? void runBulk('card-not-needed') : setConfirmDismiss(true))}
                      onBlur={() => setConfirmDismiss(false)}
                    >
                      {confirmDismiss ? `Withdraw ${stale.length}?` : 'Dismiss all'}
                    </button>
                  </>
                )}
              </div>
              {staleOpen ? stale.map(row) : null}
            </div>
          ) : null}
        </>
      )}
      {fyi.length > 0 ? (
        <details className="deck-fold">
          <summary>{fyi.length} FYI — nothing to answer</summary>
          {fyiCap.shown.map((card) => (
            <div className="deck-fyi-line" key={card.id} title={card.summary || card.title}>
              <span className="deck-ny-title">{card.title}</span>
              <time className="deck-ny-age">{formatAge(card.createdAt, nowMs)}</time>
            </div>
          ))}
          {fyiCap.more > 0 ? (
            <details className="deck-fold">
              <summary>+{fyiCap.more} more FYI</summary>
              {fyi.slice(VISIBLE_CAP).map((card) => (
                <div className="deck-fyi-line" key={card.id} title={card.summary || card.title}>
                  <span className="deck-ny-title">{card.title}</span>
                  <time className="deck-ny-age">{formatAge(card.createdAt, nowMs)}</time>
                </div>
              ))}
            </details>
          ) : null}
        </details>
      ) : null}
    </section>
    </DeckLinks.Provider>
  );
}

/** Exported for the render tests (Deck.inbox.test.tsx). */
export function DecisionRow({
  card,
  nowMs,
  onAnswer,
}: {
  card: DeckDecision;
  nowMs: number;
  onAnswer: (id: string, choice: string) => void;
}) {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const primary = primaryChoice(card);
  const others = otherChoices(card);
  const where = cardWhere(card);
  const isCredential = card.kind === 'credential';
  // A card raised by a coding session gets the SESSION PANEL (is it still open,
  // what was it asked, what did it last say, Go to it / Resume, a Reply box that
  // is always there) -- only when this main serves deck.session (older mains keep
  // the plain card), and never on a credential card: a free-text reply beside a
  // secret field invites pasting the secret into a message.
  const sessionMode = Boolean(card.sessionId) && !isCredential && hasSessionBridge();
  const numberOf = (key: string) => card.options.findIndex((o) => o.key === key) + 1;
  const consequenceOf = (key: string) => (card.options.find((o) => o.key === key)?.consequence ?? '').trim();
  const facts = Array.isArray(card.facts)
    ? card.facts.filter((fact): fact is string => typeof fact === 'string' && fact.trim().length > 0).slice(0, 6)
    : [];
  const detail = typeof card.detail === 'string' ? card.detail.trim() : '';
  // WHAT EACH BUTTON DOES, on the card and not only in a tooltip: a recipe card's
  // answer runs an action, and the owner must read that before pressing.
  const consequences = (primary ? [primary, ...others] : others)
    .map((option) => ({ key: option.key, n: numberOf(option.key), label: option.label, text: consequenceOf(option.key) }))
    .filter((entry) => entry.text);
  const optionTitle = (key: string, lead: string) => {
    const effect = consequenceOf(key);
    return effect ? `${lead} — ${effect}` : lead;
  };

  // The card's generated UI (A2UI v0.9 subset), only when main found it current
  // and valid and it re-checks here; otherwise the buttons below, as always.
  const uiTree = isCredential ? null : drawableCardUi(card);
  // Owner 2026-11-23: the fairy says what this is and what each answer does, in
  // one sentence built from the card's own facts, just above the buttons.
  const fairy = isCredential ? '' : fairySummary(card);
  const fairyBlock = fairy ? (
    <div className="deck-fairy">
      <span className="deck-fairy-glyph" aria-hidden="true">&#10022;</span>
      <span className="deck-fairy-text">{fairy}</span>
      <button
        className="deck-btn deck-btn-xs deck-fairy-read"
        title="Aither reads this summary out loud"
        onClick={() => void bridgeDeck()?.action('speak', readCard(card))}
      >
        Read it to me
      </button>
    </div>
  ) : null;
  const answers = isCredential ? (
    <CredentialRow card={card} />
  ) : uiTree ? (
    <>
      <CardUi
        tree={uiTree}
        shown={[card.title, card.summary, ...facts]}
        optionKeys={card.options.map((o) => o.key)}
        onAnswer={(key) => onAnswer(card.id, key)}
      />
      {consequences.length > 0 ? (
        <ul className="deck-card-consequences">
          {consequences.map((entry) => (
            <li key={entry.key}>
              <span className="deck-card-consequence-key">{`${entry.n}. ${entry.label}`}</span>
              <span className="deck-card-consequence-text"><LinkedText text={entry.text} /></span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  ) : (
    <>
      <footer className="deck-card-actions">
        {primary ? (
          <button
            className="deck-btn deck-btn-primary"
            title={optionTitle(primary.key, `Answer "${primary.label}" — recorded, and the asking session is told right away`)}
            onClick={() => onAnswer(card.id, primary.key)}
          >
            {`${numberOf(primary.key)}. ${primary.label}`}
          </button>
        ) : (
          <button
            className="deck-btn deck-btn-primary"
            title="Open this card in the full answer window"
            onClick={() => void bridgeDeck()?.action('popup')}
          >
            Open answer window
          </button>
        )}
        {others.map((option) => (
          <button
            key={option.key}
            className="deck-btn"
            title={optionTitle(option.key, `Answer "${option.label}" instead`)}
            onClick={() => onAnswer(card.id, option.key)}
          >
            {`${numberOf(option.key)}. ${option.label}`}
          </button>
        ))}
      </footer>
      {consequences.length > 0 ? (
        <ul className="deck-card-consequences">
          {consequences.map((entry) => (
            <li key={entry.key}>
              <span className="deck-card-consequence-key">{`${entry.n}. ${entry.label}`}</span>
              <span className="deck-card-consequence-text"><LinkedText text={entry.text} /></span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );

  return (
    <article className={`deck-card${sessionMode ? ' deck-card-session' : ''}`}>
      <header className="deck-card-head">
        <span className="deck-urgency-dot" style={{ background: urgencyTone(card.urgency) }} />
        <h3 className="deck-card-title">{card.title}</h3>
        <time className="deck-card-age">{formatAge(card.createdAt, nowMs)}</time>
      </header>
      {sessionMode ? (
        <>
          <SessionPanel card={card} nowMs={nowMs} />
          {where ? <p className="deck-card-where" title={where}>{where}</p> : null}
          {fairyBlock}
          {answers}
          {/* The raiser's own blob, kept one click away: the panel above replaces
              it, but nothing the card said is ever dropped. */}
          {card.summary || detail ? (
            <details className="deck-fold deck-card-raw">
              <summary>Raw card text</summary>
              {card.summary ? <p className="deck-card-raw-text"><LinkedText text={card.summary} /></p> : null}
              {detail ? <Markdown text={detail} className="deck-card-detail" /> : null}
            </details>
          ) : null}
        </>
      ) : (
        <>
          {card.summary ? (
            <p
              className={`deck-card-summary${summaryOpen ? ' deck-card-summary-open' : ''}`}
              title={summaryOpen ? undefined : 'Click to read all of it'}
              onClick={() => setSummaryOpen(true)}
            >
              <LinkedText text={card.summary} />
            </p>
          ) : null}
          {facts.length > 0 ? (
            <ul className="deck-card-facts">
              {facts.map((fact, i) => <li key={i}><LinkedText text={fact} /></li>)}
            </ul>
          ) : null}
          {where ? <p className="deck-card-where" title={where}>{where}</p> : null}
          {detail ? (
            <details className="deck-fold deck-card-more">
              <summary>More</summary>
              <Markdown text={detail} className="deck-card-detail" />
            </details>
          ) : null}
          {fairyBlock}
          {answers}
          <SteerBox card={card} />
        </>
      )}
    </article>
  );
}

/**
 * The credential door IN the desk (owner, 2026-10-05: the awask/awdesk
 * notification dialogue "needs to actually come up in awdesk … not a separate
 * thing", the secure cards included). A masked field for the secret the card
 * asks for; submitting hands the value to main ONCE (`deck.credential`), which
 * pipes it into secret_prompt.py's stdin door — vault write, read-back, then
 * the card closes with "stored, N chars".
 *
 * The value lives in React state for exactly as long as it is typed: the field
 * is cleared the instant it is submitted, it is never put on the deck feed, and
 * the server side never learns more than the receipt.
 */
function CredentialRow({ card }: { card: DeckDecision }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // A failed store is RED and announced; 2026-10-15 it was a small grey line
  // under a card that stayed open, and read as success.
  const [failed, setFailed] = useState(false);
  const secretName = card.secretName || 'the secret';
  const scope = card.credentialScope || 'platform';
  // WHICH session waits: agent, branch, a short session id. Never a path.
  const session = [card.agent || card.tab, card.branch, card.sessionId ? `session ${card.sessionId.slice(0, 8)}` : '']
    .filter(Boolean)
    .join(' · ');

  /** "Later" (4 h off the needs-you strip) and "Not needed" (withdraw the card). */
  const act = (verb: 'card-later' | 'card-not-needed', done: string) => {
    setNote(null);
    setFailed(false);
    void bridgeDeck()
      ?.action(verb, card.id)
      .then((ok) => {
        setFailed(!ok);
        setNote(ok ? done : 'Refused — the desk could not do that.');
      })
      .catch(() => {
        setFailed(true);
        setNote('Refused — the desk is unreachable.');
      });
  };

  const submit = () => {
    if (!value) return;
    const typed = value;
    setValue(''); // cleared NOW, before the await — the field must not hold it a tick longer
    setNote(null);
    setFailed(false);
    const deck = bridgeDeck() as unknown as {
      credential?: (id: string, value: string) => Promise<{
        ok?: boolean; receipt?: string; error?: string; detail?: string;
      }>;
    } | null;
    if (typeof deck?.credential !== 'function') {
      setFailed(true);
      setNote('Storing from the desk needs a newer Aither build — use the terminal: awask answer ' + card.id);
      return;
    }
    setBusy(true);
    void deck
      .credential(card.id, typed)
      .then((res) => {
        if (res && res.ok) {
          // The receipt ("stored, N chars — card d-xxxx closed…"), never the value.
          setNote(res.receipt || 'Stored in the vault.');
        } else {
          // `error` first: main's verdict ("Not confirmed — card is open") is
          // the sentence the owner needs; `detail` is the child's stderr tail.
          setFailed(true);
          setNote((res && (res.error || res.detail)) || 'Not stored — no answer from the vault.');
        }
      })
      .catch(() => {
        setFailed(true);
        setNote('Not stored — the desk could not reach the vault.');
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="deck-card-credential">
      {/* Four lines, always the same order: what, why, which session, where it goes. */}
      <dl className="deck-card-credential-facts">
        <dt>What</dt>
        <dd className="deck-card-credential-name">{secretName}</dd>
        <dt>Why</dt>
        <dd className="deck-card-credential-why">{card.credentialDescription || card.summary || 'The asking session did not say.'}</dd>
        <dt>Asked by</dt>
        <dd>{session || 'an unnamed session'}</dd>
        <dt>Goes to</dt>
        <dd className="deck-card-credential-scope">the {scope} vault</dd>
      </dl>
      <p className="deck-card-credential-note">
        Typed here only — it goes straight to the vault, never to the assistant,
        a transcript or the card.
      </p>
      <div className="deck-card-credential-row">
        <input
          type="password"
          className="deck-card-credential-input"
          autoComplete="off"
          spellCheck={false}
          placeholder={`Enter ${secretName}`}
          value={value}
          disabled={busy}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
        />
        <button
          className="deck-btn deck-btn-primary"
          disabled={busy || !value}
          title={`Write this value to the ${scope} vault and close ${card.id}`}
          onClick={submit}
        >
          {busy ? 'Storing…' : 'Store in vault'}
        </button>
      </div>
      <div className="deck-card-credential-row">
        <button
          className="deck-btn"
          disabled={busy}
          title="Not now: off the Needs-you strip for 4 hours (the card stays open)"
          onClick={() => act('card-later', 'Snoozed for 4 hours.')}
        >
          Later
        </button>
        <button
          className="deck-btn"
          disabled={busy}
          title={`Withdraw ${card.id}; the asking session is told "owner: not needed"`}
          onClick={() => act('card-not-needed', 'Withdrawn — the session was told.')}
        >
          Not needed
        </button>
      </div>
      {note ? (
        failed ? (
          <p className="deck-card-credential-error" role="alert">{note}</p>
        ) : (
          <p className="deck-card-credential-why">{note}</p>
        )
      ) : null}
    </div>
  );
}

/**
 * "None of these — do this instead." The card plane's STEER verb, which the
 * deck never had: until 2026-09-08 a card whose right answer was not one of
 * its options had to be retyped in a terminal (`awask steer <id> "..."`), so
 * the deck was a multiple-choice quiz over work orders. The text goes to the
 * asking session and is mirrored to the coordination channel.
 */
function SteerBox({ card }: { card: DeckDecision }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    const deck = bridgeDeck() as unknown as { steer?: (id: string, t: string) => Promise<boolean> } | null;
    if (!deck?.steer) {
      setNote('Steering needs a newer Aither build.');
      return;
    }
    setText('');
    void deck
      .steer(card.id, body)
      // "Handed to awask", never "sent to the session": the write is a DETACHED
      // spawn by design (nothing may block or flash on the owner's desktop), so
      // main learns that the process started, not that the store took it. The
      // deck's answer/cancel buttons have always had this shape; saying
      // "delivered" would be the one claim we cannot make.
      .then((ok) => setNote(ok ? 'Handed to awask.' : 'Refused — awask did not start.'))
      .catch(() => setNote('Refused — awask is unreachable.'));
  };

  if (!open) {
    return (
      <button
        className="deck-card-steer-open"
        title="Tell the asking session what to do instead of picking one of its options"
        onClick={() => setOpen(true)}
      >
        Something else…
      </button>
    );
  }
  return (
    <div className="deck-card-steer">
      <input
        className="deck-card-steer-input"
        autoFocus
        placeholder="Do this instead…"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (note) setNote(null);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') send();
          if (event.key === 'Escape') setOpen(false);
        }}
      />
      <button className="deck-btn" onClick={send}>Send</button>
      {note ? <p className="deck-card-steer-note">{note}</p> : null}
    </div>
  );
}

/**
 * System awareness (#9): one panel over the five snapshot sources main
 * serves (system / voice / vision / desktop / connect). Every source fails
 * soft by contract — an unavailable backend renders its reason, never a
 * broken panel.
 */
type SnapshotSource = Record<string, unknown> | null | undefined;
interface AwarenessState {
  ok: boolean;
  system?: SnapshotSource;
  agents?: SnapshotSource;
  status?: SnapshotSource;
  window?: SnapshotSource;
  context?: SnapshotSource;
  workspace?: SnapshotSource;
  terminals?: { total?: number; note?: string } | null;
  reason?: string;
}

function noteOf(src: SnapshotSource): string {
  if (!src || typeof src !== 'object') return '';
  const note = (src as Record<string, unknown>).note;
  return typeof note === 'string' ? note : '';
}

function SystemSection() {
  const [awareness, setAwareness] = useState<Record<string, AwarenessState | undefined>>({});
  const [busy, setBusy] = useState(false);

  const runAwareness = useCallback(() => {
    const bridge = window.deskBridge as unknown as {
      system?: {
        snapshot?: () => Promise<AwarenessState>;
        voice?: () => Promise<AwarenessState>;
        vision?: () => Promise<AwarenessState>;
        desktop?: () => Promise<AwarenessState>;
        connect?: () => Promise<AwarenessState>;
      };
    } | undefined;
    if (!bridge?.system) return;
    setBusy(true);
    const guard = (name: string) => (res: AwarenessState | undefined) => {
      setAwareness((prev) => ({ ...prev, [name]: res ?? { ok: false, reason: 'unreachable' } }));
    };
    void bridge.system.snapshot?.().then(guard('system')).finally(() => setBusy(false));
    void bridge.system.voice?.().then(guard('voice'));
    void bridge.system.vision?.().then(guard('vision'));
    void bridge.system.desktop?.().then(guard('desktop'));
    void bridge.system.connect?.().then(guard('connect'));
  }, []);

  useEffect(() => {
    runAwareness();
  }, [runAwareness]);

  const sys = awareness.system;
  const voice = awareness.voice;
  const vision = awareness.vision;
  const desktop = awareness.desktop;
  const connect = awareness.connect;

  const systemObj = sys?.system as { services?: unknown[] } | null | undefined;
  const agentsObj = sys?.agents as { activities?: unknown[] } | null | undefined;
  const serviceCount = Array.isArray(systemObj?.services)
    ? systemObj.services.length
    : systemObj && typeof systemObj === 'object' && !noteOf(systemObj)
      ? Object.keys(systemObj).length
      : '?';
  const agentsCount = Array.isArray(agentsObj?.activities)
    ? agentsObj.activities.length
    : agentsObj && typeof agentsObj === 'object' && !noteOf(agentsObj)
      ? Object.keys(agentsObj).length
      : '?';

  const voiceLine = (() => {
    if (!voice?.ok) return `unreachable — ${voice?.reason ?? ''}`;
    const status = voice.status as { status?: string; error?: string } | null | undefined;
    if (status?.status === 'error') return `down — ${status.error ?? 'service error'}`;
    const note = noteOf(voice.status as SnapshotSource);
    if (note) return note;
    return 'up';
  })();

  const visionLine = (() => {
    if (!vision?.ok) return `unreachable — ${vision?.reason ?? ''}`;
    const error = (vision.status as { error?: string } | null | undefined)?.error;
    if (error) return `down — ${error}`;
    const note = noteOf(vision.status as SnapshotSource);
    if (note) return note;
    return 'up';
  })();

  const desktopLine = desktopAwarenessText(desktop);

  const connectLine = (() => {
    if (!connect?.ok) return `unreachable — ${connect?.reason ?? ''}`;
    const ws = connect.workspace as { profile?: string | null } | null | undefined;
    const wsNote = noteOf(connect.workspace as SnapshotSource);
    if (wsNote) return wsNote;
    const profile = ws?.profile ?? 'no active workspace profile';
    const tt = connect.terminals?.total ?? 0;
    const ttNote = connect.terminals?.note;
    return `${profile} · ${tt} terminal session(s)${ttNote ? ` — ${ttNote}` : ''}`;
  })();

  // One state per source, in words; the raw text is the row's tooltip. When every
  // source failed for the SAME reason, that reason ONCE instead of once per row.
  const pending = !voice && !vision && !desktop && !connect;
  const lines: AwarenessLine[] = [
    awarenessLine('Voice', voiceLine),
    awarenessLine('Vision', visionLine),
    awarenessLine('Desktop', desktopLine, 'Desktop context'),
    awarenessLine('Workspace', connectLine, 'Workspace'),
  ];
  const cause = sharedCause([voiceLine, visionLine, desktopLine, connectLine].map((line) =>
    transportNote(line.replace(/^(unreachable|down|unavailable) — /, ''))));
  const platformUnknown = serviceCount === '?' && agentsCount === '?';
  if (sys) {
    lines.unshift(platformUnknown
      ? { name: 'System', ok: false, state: 'Platform not answering', detail: noteOf(sys.system) || sys.reason || 'no services listed' }
      : { name: 'System', ok: true, state: `Platform: ${serviceCount} services · ${agentsCount} agent activities`, detail: '' });
  }
  const degraded = lines.filter((line) => !line.ok);
  const healthy = lines.filter((line) => line.ok);

  return (
    <section className="deck-section" aria-label="System awareness">
      <h2 className="deck-section-head">
        <span className="deck-section-icon"><MonitorIcon /></span>
        System
        {degraded.length > 0 ? <span className="deck-section-count">{degraded.length}</span> : null}
        <button
          className="deck-chip deck-head-chip"
          title="Refresh every awareness source"
          onClick={() => runAwareness()}
          disabled={busy}
        >
          {busy ? '…' : 'Refresh'}
        </button>
      </h2>
      {pending ? <p className="deck-empty">Checking…</p> : null}
      {cause ? (
        <div className="deck-sys-row deck-sys-bad" title={cause}>
          <span className="deck-sys-dot" />
          <span className="deck-sys-state">Voice, vision, desktop and workspace all read through one door, and it is down</span>
          <span className="deck-sys-detail">{cause}</span>
        </div>
      ) : null}
      {degraded.filter((line) => !cause || line.name === 'System').map((line) => (
        <div className="deck-sys-row deck-sys-bad" key={line.name} title={line.detail}>
          <span className="deck-sys-dot" />
          <span className="deck-sys-state">{line.state}</span>
          {/* Owner 2026-11-08: an error with no reason is useless. Show WHY, not a tooltip. */}
          {line.detail ? <span className="deck-sys-detail">{line.detail}</span> : null}
        </div>
      ))}
      {!pending && degraded.length === 0 ? <p className="deck-empty">Everything answering.</p> : null}
      {healthy.length > 0 && !cause ? (
        <details className="deck-fold">
          <summary>{healthy.length} OK</summary>
          {healthy.map((line) => (
            <div className="deck-sys-row" key={line.name} title={line.detail}>
              <span className="deck-sys-dot deck-sys-dot-ok" />
              <span className="deck-sys-state">{line.state}</span>
            </div>
          ))}
        </details>
      ) : null}
    </section>
  );
}

/**
 * NOW mode (ADHD gap 3, owner 2026-11-01): ONE card on the whole window. The
 * Inbox's header, groups, wakes, relay and drops are not rendered at all while
 * it is up -- not dimmed, gone -- and main hides the needs-you chip and the tray
 * balloons for the run (deck verb `now-mode`). The card is nextActionLine's
 * pick of what is left (deck/now-mode.ts), so the order is the Inbox's own.
 *
 * Enter = the recommended answer, 1-4 = the other options, L = later (the same
 * 4 h snooze as the card's own Later), Esc = back to the full Inbox.
 */
function NowStage({
  cards,
  state,
  nowMs,
  onAnswer,
  onLater,
  onExit,
}: {
  cards: DeckDecision[];
  state: NowState;
  nowMs: number;
  onAnswer: (id: string, choice: string) => void;
  onLater: (id: string) => void;
  onExit: () => void;
}) {
  const card = nowCurrent(cards, state);
  const queue = useMemo(() => nowQueue(cards, state), [cards, state]);
  const counter = nowCounter(cards, state);
  const primary = card ? primaryChoice(card) : null;
  const options = card ? nowOptions(card) : [];
  const why = card ? nowWhy(card) : '';
  const payload = card ? nowPayload(card) : null;
  const batch = nowBatch(queue, card);
  const source = card ? decisionSource(card) : '';
  const isCredential = card?.kind === 'credential';

  // The latest handlers in a ref, so the key listener is installed ONCE and a
  // re-render between keydowns can never answer the previous card.
  const live = useRef({ card, onAnswer, onLater, onExit });
  useEffect(() => {
    live.current = { card, onAnswer, onLater, onExit };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // Typing in the credential field is typing, not a verb (Esc still leaves).
      if (event.key !== 'Escape' && target && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Enter on a focused small button is that button's click, not the big one.
      if (event.key === 'Enter' && target && target.closest('button, a, [role="button"]')) return;
      if (event.repeat) return;
      const intent = nowKeyIntent(event.key, live.current.card, {
        ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey,
      });
      if (!intent) return;
      event.preventDefault();
      if (intent.type === 'exit') live.current.onExit();
      else if (intent.type === 'later') live.current.onLater(intent.id);
      else live.current.onAnswer(intent.id, intent.choice);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className="deck deck-now" aria-label="Now: one card at a time">
      <header className="deck-now-bar">
        <span className="deck-now-kicker">Now</span>
        <span className="deck-now-count" aria-live="polite">{counter.label}</span>
        <button className="deck-btn deck-btn-xs deck-now-exit" title="Back to the full Inbox (Esc)" onClick={onExit}>
          Exit Now <kbd>Esc</kbd>
        </button>
      </header>
      {card ? (
        // key: a new card is a new node, so it slides in and never inherits the
        // last card's field or focus.
        <article className="deck-now-card" key={card.id} data-now-id={card.id}>
          <div className="deck-now-meta">
            <span className="deck-urgency-dot" style={{ background: urgencyTone(card.urgency) }} />
            {source ? <span>{source}</span> : null}
            <time>{formatAge(card.createdAt, nowMs)}</time>
          </div>
          <h1 className="deck-now-title" title={card.title}>{clampTitle(plainAsk(card), 200)}</h1>
          {why ? <p className="deck-now-why" title={card.summary}>{why}</p> : null}
          {payload ? (
            <details className="deck-now-payload" open>
              <summary>{payload.heading}</summary>
              <div className="deck-now-payload-body">{payload.body}</div>
            </details>
          ) : null}
          {isCredential ? (
            <div className="deck-now-credential"><CredentialRow card={card} /></div>
          ) : (
            <>
              {primary ? (
                <button
                  className="deck-btn deck-btn-primary deck-now-primary"
                  title={`Answer "${primary.label}" (Enter)`}
                  onClick={() => onAnswer(card.id, primary.key)}
                >
                  {primary.label} <kbd>Enter</kbd>
                </button>
              ) : (
                <button
                  className="deck-btn deck-btn-primary deck-now-primary"
                  title="This card has no answer button; open it in its own answer window"
                  onClick={() => void bridgeDeck()?.action('popout-card', card.id)}
                >
                  Open answer window
                </button>
              )}
              {options.length > 0 ? (
                <div className="deck-now-options">
                  {options.map((o) => (
                    <button
                      key={o.key}
                      className="deck-btn deck-btn-xs"
                      title={o.hotkey ? `Answer "${o.label}" (${o.hotkey})` : `Answer "${o.label}"`}
                      onClick={() => onAnswer(card.id, o.key)}
                    >
                      {o.hotkey ? <kbd>{o.hotkey}</kbd> : null} {o.label}
                    </button>
                  ))}
                </div>
              ) : null}
              {batch ? (
                <div className="deck-now-batch">
                  <span className="deck-now-batch-label">
                    {batch.cards.length} {batch.agent} PRs could not clear — same call for each
                  </span>
                  <div className="deck-now-batch-actions">
                    {batch.keys.take ? (
                      <button className="deck-btn deck-btn-xs" onClick={() => batch.cards.forEach((c) => onAnswer(c.id, batch.keys.take))}>
                        I&apos;ll take all {batch.cards.length}
                      </button>
                    ) : null}
                    {batch.keys.park ? (
                      <button className="deck-btn deck-btn-xs" onClick={() => batch.cards.forEach((c) => onAnswer(c.id, batch.keys.park))}>
                        Park all {batch.cards.length}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          )}
          <button
            className="deck-btn deck-btn-xs deck-now-later"
            title="Off the needs-you strip for 4 hours; still open in the Inbox (L)"
            onClick={() => onLater(card.id)}
          >
            <kbd>L</kbd> Later
          </button>
        </article>
      ) : (
        <article className="deck-now-card deck-now-done">
          <h1 className="deck-now-title">{counter.total > 0 ? 'That was the last one.' : 'Nothing waiting.'}</h1>
          <p className="deck-now-why">{counter.label}</p>
          <button className="deck-btn deck-btn-primary deck-now-primary" onClick={onExit}>
            Back to the Inbox <kbd>Esc</kbd>
          </button>
        </article>
      )}
    </main>
  );
}

/**
 * The Console's two content panes, sharing ONE deck-state subscription.
 *
 * `inbox` is decisions, wakes and the agents' messages — what the bell, the tray badge and
 * the taskbar overlay open. `characters` is bodies: who is on the stage, the spawn chips and
 * the installed/market roster. They were one scroll until 2026-09-20; the owner's word for it
 * was "mixed", and the rail already separates NOW from PRESENCE.
 *
 * A view PROP, not a second component: the subscription below is ~80 lines of getState plus
 * the deck-state push, and two copies of it would drift or double-subscribe.
 */
export function Deck({ view = 'inbox' }: { view?: 'inbox' | 'characters' } = {}) {
  const isCharacters = view === 'characters';
  // The deck-state subscription lives in deck/use-deck-state.ts: the Space pane renders
  // the same feed, and two copies would drift.
  const [state, setState] = useDeckState();
  const [nowMs, setNowMs] = useState(() => Date.now());
  // The card to show: ?card=<id> on load (console / aither://cards/?card=),
  // then every 'deck:focus-card' main sends (openInbox(cardId)).
  const [focusCard, setFocusCard] = useState<{ id: string; nonce: number } | null>(() => {
    const id = typeof window !== 'undefined' ? cardFocusParam(window.location.search) : null;
    return id ? { id, nonce: 1 } : null;
  });
  const answering = useRef<Set<string>>(new Set());
  // NOW mode: one card full-window. `?mode=now` (tray / palette door) opens
  // straight into it; the cards arrive with the first deck-state push.
  const [now, dispatchNow] = useReducer(nowReducer, undefined, (): NowState =>
    (view === 'inbox' && typeof window !== 'undefined' && nowModeParam(window.location.search)
      ? nowReducer(NOW_IDLE, { type: 'enter', cards: [] })
      : NOW_IDLE));
  // The per-agent DIRECT chat (owner ask 2026-08-25): one open conversation at
  // a time, anchored on the agent's most recent #agents message — the relay
  // thread under it IS the conversation (no per-agent channels exist).
  const [chatTarget, setChatTarget] = useState<string | null>(null);
  const [chatLinks, setChatLinks] = useState<{ threadUrl?: string; dmUrl?: string }>({});
  // The fairy's click lands in an effect declared before openChat exists.
  const openChatRef = useRef<((agent: string) => void) | null>(null);
  const [chatRootId, setChatRootId] = useState<string | null>(null);
  const [chatRows, setChatRows] = useState<RelayRow[]>([]);
  // Drop-to-avatar (2026-08-29): the drag state + the verdict list. The
  // verdicts are LOCAL to this panel (the relay feed is where the agent
  // conversation continues — main posts the notice there itself).
  // Wake actions: the daemon's answer per job (an inline line under the row)
  // and the names with a mutation in flight, so a second click is ignored here
  // rather than relying on the daemon's 409 as the first line of defence.
  const [wakeNotes, setWakeNotes] = useState<Record<string, string>>({});
  const [wakePending, setWakePending] = useState<Set<string>>(() => new Set());
  const [dragOver, setDragOver] = useState(false);
  const [drops, setDrops] = useState<DropVerdict[]>([]);
  const [dropBusy, setDropBusy] = useState(false);
  // The File behind each drop row, so "Share this" can act on the ORIGINAL
  // after the ingest verdict is in (the renderer never sees a path).
  const dropFilesRef = useRef<Map<string, File>>(new Map());

  /** Route one dropped File through main's MIME router; the verdict lands in
   *  the drop list (and, on success, main speaks it + posts it to #agents). */
  const handleDrop = useCallback((files: FileList | null) => {
    if (!files || files.length === 0 || dropBusy) return;
    const file = files[0]; // one at a time — sequential is honest about time
    dropFilesRef.current.set(file.name, file);
    if (dropFilesRef.current.size > 12) {
      const oldest = dropFilesRef.current.keys().next().value;
      if (oldest !== undefined) dropFilesRef.current.delete(oldest);
    }
    setDropBusy(true);
    setDrops((current) => [
      { ok: false, name: file.name, reason: 'processing…' },
      ...current,
    ].slice(0, 12));
    void bridgeFileDropped(file).then((verdict) => {
      setDrops((current) => [
        verdict,
        ...current.filter((d) => d.name !== file.name),
      ].slice(0, 12));
    }).finally(() => setDropBusy(false));
  }, [dropBusy]);

  const handleShare = useCallback((name: string | undefined) => {
    const file = name ? dropFilesRef.current.get(name) : undefined;
    if (!file || dropBusy) return;
    setDropBusy(true);
    setDrops((current) => [
      { ok: false, name: file.name, reason: 'proposing a share…' },
      ...current.filter((d) => d.name !== file.name),
    ].slice(0, 12));
    void bridgeFileShare(file).then((verdict) => {
      setDrops((current) => [
        { ...verdict, name: verdict.name ?? file.name },
        ...current.filter((d) => d.name !== file.name),
      ].slice(0, 12));
    }).finally(() => setDropBusy(false));
  }, [dropBusy]);

  useEffect(() => {
    if (!bridgeDeck()) return;
    const tick = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, []);

  // "Browse models" opens the deck at the TOP (quick actions first — the
  // 2026-08-25 ordering fix), but the Models & market section sits below
  // notifications and system awareness, so the button read as dead
  // (owner, 2026-08-27). Main sends scroll-to-section on that action;
  // scroll the section into view here.
  // A d-xxxx link inside card text: the same focus path main's 'deck:focus-card'
  // takes, so the linked card opens (and scrolls into view) in its slot.
  const focusCardById = useCallback((id: string) => {
    setFocusCard((current) => ({ id, nonce: (current?.nonce ?? 0) + 1 }));
  }, []);

  // Click a companion fairy (orb-window chatWithAgent -> main openAgentChat): the
  // chat with THAT agent opens here, with its thread and Discord DM one click away.
  useEffect(() => {
    return bridgeSubscribe((event) => {
      if (event.type !== 'deck:open-chat' || typeof event.agent !== 'string' || !event.agent) return;
      const agent = event.agent;
      openChatRef.current?.(agent);
      setChatLinks({
        threadUrl: typeof event.threadUrl === 'string' ? event.threadUrl : '',
        dmUrl: typeof event.dmUrl === 'string' ? event.dmUrl : '',
      });
      window.setTimeout(() => {
        document.querySelector(`[aria-label="Chat with ${CSS.escape(agent)}"]`)?.scrollIntoView({ block: 'start' });
      }, 50);
    });
  }, []);

  useEffect(() => {
    return bridgeSubscribe((event) => {
      if (event.type !== 'deck:focus-card' || typeof event.id !== 'string') return;
      const id = event.id;
      setFocusCard((current) => ({ id, nonce: (current?.nonce ?? 0) + 1 }));
      document.querySelector('[aria-label="Needs you"]')?.scrollIntoView({ block: 'start' });
    });
  }, []);

  useEffect(() => {
    return bridgeSubscribe((event) => {
      if (event.type !== 'scroll-to-section') return;
      const label =
        event.section === 'models' ? 'Models and market' : String(event.section ?? '');
      if (!label) return;
      const el = document.querySelector(`[aria-label="${label}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleAnswer = useCallback((id: string, choice: string) => {
    if (answering.current.has(id)) return; // one click per card per render
    answering.current.add(id);
    // Optimistic removal — the watcher will confirm (or correct) on the next
    // deck-state push, so a slow awask spawn cannot make the button lie.
    let removed: DeckDecision | undefined;
    setState((current) => {
      removed = current.decisions.find((c) => c.id === id) ?? removed;
      return {
        ...current,
        decisions: current.decisions.filter((c) => c.id !== id),
        openCount: Math.max(0, current.openCount - 1),
      };
    });
    void bridgeDeck()?.answer(id, choice).then((result) => {
      answering.current.delete(id);
      // Pending = the owner is signing in the approve window; the card is still
      // OPEN, so put it back until the watcher sees the signed answer land.
      if (result && typeof result === 'object' && result.pending && removed) {
        const card = removed;
        setState((current) =>
          current.decisions.some((c) => c.id === id)
            ? current
            : { ...current, decisions: [...current.decisions, card], openCount: current.openCount + 1 },
        );
      }
    });
  }, [setState]);

  const runAction = useCallback((name: string, arg?: string) => {
    void bridgeDeck()?.action(name, arg);
  }, []);

  /** Fire one wake verb and SAY what came back. `run` answers 202 with a pid
   *  long before the wake finishes — reporting that as plain success would be
   *  the lie this line exists to prevent. */
  const handleWakeAction = useCallback((verb: 'enable' | 'disable' | 'run' | 'investigate', name: string) => {
    setWakePending((current) => {
      if (current.has(name)) return current;
      const next = new Set(current);
      next.add(name);
      return next;
    });
    void bridgeDeck()
      ?.action(`wake-${verb}`, name)
      .then((result) => {
        const note = verb === 'investigate'
          ? wakeInvestigateMessage(result as WakeInvestigateResult | boolean | null)
          : wakeActionMessage(verb, result as WakeActionResult | boolean | null);
        setWakeNotes((current) => ({ ...current, [name]: note }));
      })
      .catch(() => {
        setWakeNotes((current) => ({ ...current, [name]: `${verb} failed: the desk did not answer` }));
      })
      .finally(() => {
        setWakePending((current) => {
          const next = new Set(current);
          next.delete(name);
          return next;
        });
      });
  }, []);

  /** Open the per-agent DIRECT chat: the relay thread under the agent's most
   *  recent #agents message IS the conversation (no per-agent channels
   *  exist; the group chat is #agents itself). Falls back to the agent's own
   *  feed messages when it has no thread yet. */
  const openChat = useCallback((agent: string) => {
    setChatTarget(agent);
    setChatLinks({});
    const agentRows = state.relay
      .filter((row) => row.agent && (row.author === agent || row.author.startsWith(`${agent}+`)))
      .sort((a, b) => b.at - a.at);
    const newest = agentRows[0] ?? null;
    const rootId = newest?.id ?? null;
    setChatRootId(rootId);
    setChatRows(newest ? [newest] : []);
    if (rootId) {
      void bridgeDeck()
        ?.relayThread(rootId)
        .then((rows) => setChatRows(rows.length > 0 ? rows : [newest]))
        .catch(() => {});
    }
  }, [state.relay]);

  useEffect(() => {
    openChatRef.current = openChat;
  }, [openChat]);

  /** Send one message in the open direct chat: a thread-reply when an anchor
   *  message exists, else a plain channel post mentioning the agent (the
   *  agent's next message becomes the anchor on refresh). */
  const sendChat = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !chatTarget) return;
    setChatRows((rows) => [
      ...rows,
      {
        channel: state.relayChannel,
        author: 'you',
        text: trimmed,
        at: Math.floor(Date.now() / 1000),
        id: null,
        threadId: chatRootId,
        replyCount: 0,
        agent: false,
      },
    ]);
    if (chatRootId) {
      runAction(
        'relay-thread-reply',
        JSON.stringify({ channel: state.relayChannel, messageId: chatRootId, text: trimmed }),
      );
      // The relay accepts asynchronously — refetch the thread once the post
      // has had time to land, so the agent's reply appears here too.
      window.setTimeout(() => {
        void bridgeDeck()
          ?.relayThread(chatRootId)
          .then((rows) => setChatRows(rows))
          .catch(() => {});
      }, 800);
    } else {
      runAction('relay-post', `@${chatTarget} ${trimmed}`);
    }
  }, [chatRootId, chatTarget, runAction, state.relayChannel]);

  // Needs-you pinned first, FYI collapsed below.
  const split = splitFlipper(state);

  // Now mode reads the SAME list the Needs-you section ranks (split.flipper).
  const nowCards = useRef<DeckDecision[]>(split.flipper);
  useEffect(() => {
    nowCards.current = split.flipper;
  });
  const flipperKey = split.flipper.map((c) => c.id).join('|');
  useEffect(() => {
    dispatchNow({ type: 'sync', cards: split.flipper });
    // split.flipper is derived from flipperKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flipperKey]);
  useEffect(() => {
    if (isCharacters) return undefined;
    return bridgeSubscribe((event) => {
      if (event.type !== 'deck:now-mode') return;
      dispatchNow({ type: 'enter', cards: nowCards.current });
    });
  }, [isCharacters]);
  // Main hides the needs-you chip and the tray balloons while a run is up; the
  // flag expires on its own there, so a crashed renderer cannot leave it set.
  useEffect(() => {
    if (now.active) void bridgeDeck()?.action('now-mode', 'on');
  }, [now.active, now.handled.length]);
  useEffect(() => {
    if (!now.active) return undefined;
    return () => { void bridgeDeck()?.action('now-mode', 'off'); };
  }, [now.active]);
  const enterNow = useCallback(() => dispatchNow({ type: 'enter', cards: nowCards.current }), []);
  const exitNow = useCallback(() => dispatchNow({ type: 'exit' }), []);
  const nowAnswer = useCallback((id: string, choice: string) => {
    dispatchNow({ type: 'handled', id });
    handleAnswer(id, choice);
  }, [handleAnswer]);
  const nowLater = useCallback((id: string) => {
    dispatchNow({ type: 'handled', id });
    void bridgeDeck()?.action('card-later', id);
  }, []);

  if (!isCharacters && now.active) {
    return (
      <NowStage
        cards={split.flipper}
        state={now}
        nowMs={nowMs}
        onAnswer={nowAnswer}
        onLater={nowLater}
        onExit={exitNow}
      />
    );
  }

  return (
    <main
      className="deck"
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        handleDrop(event.dataTransfer.files);
      }}
    >
      {dragOver ? (
        <div className="deck-drop-overlay">
          <div className="deck-drop-overlay-box">
            <strong>Drop on Aither</strong>
            <span>I'll look at it, or put it in the knowledge base</span>
          </div>
        </div>
      ) : null}
      <header className="deck-header">
        <span className="deck-header-icon"><DeskIcon /></span>
        <h1 className="deck-title">Inbox</h1>
        <span className={`deck-count ${state.openCount > 0 ? 'deck-count-live' : ''}`}>
          {state.openCount > 0 ? `1 of ${state.openCount} waiting` : 'all clear'}
          {fyiOnlyCount(state) > 0 ? ` · ${fyiOnlyCount(state)} FYI` : ''}
          {(state.endedCount ?? 0) > 0 ? ` · ${state.endedCount} from ended sessions` : ''}
        </span>
        {!isCharacters ? (
          <button
            className="deck-btn deck-btn-xs deck-now-enter"
            title="Now: one card at a time, full window (Enter answers, Esc returns here)"
            disabled={split.flipper.length === 0}
            onClick={enterNow}
          >
            Now
          </button>
        ) : null}
        {!isCharacters && state.spaceAvailable ? (
          <a
            className="deck-space-link"
            href={SPACE_NEXT_LINK}
            title="The same asks as glowing objects on the systems they concern"
            onClick={(event) => {
              event.preventDefault();
              void bridgeDeck()?.action('space', SPACE_NEXT_LINK);
            }}
          >
            See in Space
          </a>
        ) : null}
        <button
          className="deck-close"
          aria-label="Close panel"
          title="Close the inbox (the bell, the tray badge and the console's Inbox tab reopen it)"
          onClick={() => bridgeDeck()?.close()}
        >
          <CloseIcon />
        </button>
      </header>

      <div className="deck-body">
        {/* Drop-to-avatar inbox: newest first. The verdict line is the whole
            feedback — images/audio get a description/transcript, docs get
            chunk/entity counts, failures get the reason. */}
        {/* The Characters tab is BODIES only. Until 2026-10-03 it rendered the whole inbox
            (drops, decisions, wakes, relay) above the avatars -- the owner opened Characters
            and got the Inbox. Every inbox section below is gated on !isCharacters. */}
        {!isCharacters && drops.length > 0 ? (
          <section className="deck-section" aria-label="Drops">
            <h2 className="deck-section-head">
              <span className="deck-section-icon"><DeskIcon /></span>
              Drops
            </h2>
            {drops.map((drop, index) => (
              <div className={`deck-drop-row ${drop.ok ? 'deck-drop-ok' : 'deck-drop-err'}`} key={`${drop.name}-${index}`}>
                <span className="deck-drop-kind">
                  {drop.ok ? (drop.kind ?? 'file') : '✗'}
                </span>
                <span className="deck-drop-text">
                  <strong>{drop.name}</strong>
                  {drop.summary ? <span>{drop.summary}</span> : null}
                  {drop.reason ? <span className="deck-drop-reason">{drop.reason}</span> : null}
                </span>
                {drop.kind !== 'share' && drop.name && dropFilesRef.current.has(drop.name) && !dropBusy ? (
                  <button
                    type="button"
                    className="deck-btn deck-drop-share"
                    title="Propose sharing the original file (a platform disk waits on your decision card)"
                    onClick={() => handleShare(drop.name)}
                  >
                    Share this
                  </button>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}
        {/* CONSOLIDATED 2026-09-13 (owner: "notifications in the middle of this
            desk menu wtf"). This pane IS the inbox: what needs an answer first,
            then what the agents are saying, then the room. The launchers that
            used to sit above it are console panes and tray items now; the
            avatar controls moved to the avatar's own right-click menu. */}
        {!isCharacters ? (<>
        <NeedsYouSection
          cards={split.flipper}
          fyi={split.fyi}
          openCount={state.openCount}
          nowMs={nowMs}
          onAnswer={handleAnswer}
          onPopout={(id) => runAction('popout-card', id)}
          onPopupAll={() => runAction('popup')}
          onSpace={state.spaceAvailable ? (link) => void bridgeDeck()?.action('space', link) : undefined}
          focus={focusCard}
          onFocusCard={focusCardById}
        />

        <WakesSection
          wakes={state.wakes}
          nowMs={nowMs}
          notes={wakeNotes}
          pending={wakePending}
          onAction={handleWakeAction}
        />

        <RelaySection
          relay={state.relay}
          channel={state.relayChannel}
          nowMs={nowMs}
          onPost={(text) => runAction('relay-post', text)}
        />

        <SystemSection />

        {/* The Atlas program-manager board (Genesis /atlas/issues/board via
            the gateway MCP door): counts per stage, the issue rows with PR and
            thread links, and the owner digest verb. Fails soft like System. */}
        <AtlasSection />
        </>) : null}

        <section className="deck-section" aria-label="Avatars" hidden={!isCharacters}>
          <h2 className="deck-section-head">
            <span className="deck-section-icon"><DeskIcon /></span>
            Avatars
          </h2>
          <p className="deck-empty">
            Fleet: {state.agents.length} agents on the roster · {state.characters.length} characters installed
          </p>
          {state.slots.length === 0 ? (
            <p className="deck-empty">Just the default character on screen.</p>
          ) : (
            state.slots.map((slot) => (
              <div className="deck-row deck-row-static" key={slot.slotId}>
                <FairyMark agent={slot.agent} />
                {/* The label ellipsizes in CSS; the title keeps the full name one
                    hover away instead of truncating it with no way to read it. */}
                <span
                  className="deck-row-label"
                  title={slot.agent ? `${slot.agent} — ${slot.name}` : slot.name}
                >
                  {slot.agent ? `${slot.agent} — ${slot.name}` : slot.name}
                </span>
                {slot.agent ? (
                  <button
                    className="deck-icon-btn"
                    title={`Chat with ${slot.agent} — the conversation lives as the relay thread under this agent's messages`}
                    onClick={() => openChat(slot.agent)}
                  >
                    <ChatIcon />
                  </button>
                ) : null}
                <button
                  className="deck-icon-btn"
                  title="Detach to own window"
                  onClick={() => runAction('detach-slot', slot.slotId)}
                >
                  <DetachIcon />
                </button>
                <button
                  className="deck-icon-btn deck-icon-btn-danger"
                  title="Remove avatar"
                  onClick={() => runAction('remove-slot', slot.slotId)}
                >
                  <TrashIcon />
                </button>
              </div>
            ))
          )}
          <p className="deck-empty">Add an agent's avatar to the scene:</p>
          {/* No 12-chip cap: the roster is 13 and chips wrap, so the cap only ever
              hid the LAST agent (viviane) behind a "+1 more" badge for no reason. */}
          <div className="deck-chips">
            {state.agents.map((agent) => (
              <button
                key={agent}
                className="deck-chip"
                title={state.agentCharacters[agent]
                  ? `Spawn ${agent} (avatar: ${state.agentCharacters[agent]})`
                  : `Spawn ${agent}`}
                onClick={() => runAction('spawn-agent', agent)}
              >
                {agent}
                {state.agentCharacters[agent] ? (
                  <span className="deck-chip-avatar"> · {state.agentCharacters[agent]}</span>
                ) : null}
              </button>
            ))}
          </div>
        </section>

        {chatTarget ? (
          <AgentChatPane
            agent={chatTarget}
            rows={chatRows}
            nowMs={nowMs}
            onSend={sendChat}
            onClose={() => { setChatTarget(null); setChatLinks({}); }}
            links={chatLinks}
          />
        ) : null}

        {isCharacters ? (
          <ModelsMarketSection
            characters={state.characters}
            characterModels={state.characterModels ?? {}}
            activeCharacter={state.activeCharacter}
            agentCharacters={state.agentCharacters}
            onAction={runAction}
          />
        ) : null}

      </div>

      {!isCharacters ? (
        <footer className="deck-footer">
          inbox · {state.openCount} waiting · {state.relay.length} in {state.relayChannel}
        </footer>
      ) : null}
    </main>
  );
}
