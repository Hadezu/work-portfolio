import {
  createDirectory, DirectoryError, LIMITS, makeBackup, requireRole, ROLES, transition, validId,
  type DirectoryCommand, type DirectoryState, type Role,
} from './model';

const workspaceLab = 'destination-directory';
const workspaceRun = 'destination-directory-workspace-v1';
const sessionLab = 'destination-directory-session';
const sessionPrefix = 'directory-session:';

const now = () => Math.floor(Date.now() / 1000);
const cutoff = () => now() - LIMITS.lifetime;
const bytes = (value: string) => new TextEncoder().encode(value);
const hex = (value: Uint8Array) => Array.from(value, byte => byte.toString(16).padStart(2, '0')).join('');
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(value))));
export const isSecret = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

interface Replay { actor: string; id: string; fingerprint: string }
interface WorkspaceReport {
  directory: DirectoryState;
  keyHashes: Record<Role, string>;
  replays: Replay[];
}
interface StoredWorkspace {
  id: string;
  expiresAt: number | null;
  report: string;
  data: WorkspaceReport;
}
interface Session {
  workspaceId: string;
  runId: string;
  role: Role;
}

function encode(data: WorkspaceReport) {
  const report = JSON.stringify(data);
  if (bytes(report).length > LIMITS.workspaceBytes ||
      bytes(JSON.stringify(makeBackup(data.directory))).length > LIMITS.backupBytes) {
    throw new DirectoryError(422, 'limit_reached');
  }
  return report;
}

async function parseSessionToken(cookie: string | null) {
  if (!cookie) return null;
  const [workspaceId, token, extra] = cookie.split('.');
  if (!validId(workspaceId) || !isSecret(token) || extra !== undefined) return null;
  return {workspaceId, runId: sessionPrefix + await digest(token)};
}

export function workspaceView(workspace: StoredWorkspace) {
  return {id: workspace.id, expiresAt: workspace.expiresAt, ...workspace.data.directory};
}

export class DirectoryRepository {
  readonly durable: boolean;
  private readonly table: 'demo_runs' | 'destination_directory_records';

  constructor(private readonly db: D1Database, mode?: string) {
    if (mode !== undefined && mode !== 'demo' && mode !== 'durable') throw new Error('Invalid directory storage mode');
    this.durable = mode === 'durable';
    this.table = this.durable ? 'destination_directory_records' : 'demo_runs';
  }

  private prepare(query: string) {
    // Replace a fixed literal with one of two hard-coded table names. Other values are bound.
    return this.db.prepare(query.replaceAll('directory_records', this.table));
  }

  private workspaceCutoff() {
    return this.durable ? 0 : cutoff();
  }

  private expiry(createdAt: number) {
    return this.durable ? null : createdAt + LIMITS.lifetime;
  }

  async workspace(id: string) {
    const row = await this.prepare(
      'SELECT report,created_at FROM directory_records WHERE session_id=? AND run_id=? AND lab=? AND created_at>?',
    ).bind(id, workspaceRun, workspaceLab, this.workspaceCutoff()).first<{report: string; created_at: number}>();
    if (!row) throw new DirectoryError(404, 'not_found');
    return {id, expiresAt: this.expiry(row.created_at), report: row.report, data: JSON.parse(row.report) as WorkspaceReport};
  }

  async create(backup?: Parameters<typeof createDirectory>[0]) {
    const id = crypto.randomUUID();
    const keys = {editor: secret(), reviewer: secret(), publisher: secret()};
    const [editor, reviewer, publisher] = await Promise.all(ROLES.map(role => digest(keys[role])));
    const data = {directory: createDirectory(backup), keyHashes: {editor, reviewer, publisher}, replays: []};
    const createdAt = now();
    const result = await this.prepare(
      'INSERT INTO directory_records (session_id,run_id,lab,report,created_at) VALUES (?,?,?,?,?)',
    ).bind(id, workspaceRun, workspaceLab, encode(data), createdAt).run();
    if (result.meta.changes !== 1) throw new Error('Directory workspace insert failed');
    return {id, keys, expiresAt: this.expiry(createdAt)};
  }

  async session(cookie: string | null): Promise<Session | null> {
    const token = await parseSessionToken(cookie);
    if (!token) return null;
    const row = await this.prepare(
      'SELECT report FROM directory_records WHERE session_id=? AND run_id=? AND lab=? AND created_at>?',
    ).bind(token.workspaceId, token.runId, sessionLab, cutoff()).first<{report: string}>();
    if (!row) return null;
    const {role} = JSON.parse(row.report) as {role: Role};
    return ROLES.includes(role) ? {...token, role} : null;
  }

  async authenticate(cookie: string | null, id: string) {
    const session = await this.session(cookie);
    if (!session) throw new DirectoryError(401, 'sign_in_required');
    if (session.workspaceId !== id) throw new DirectoryError(403, 'workspace_forbidden');
    return session;
  }

  async login(id: string, key: string, cookie: string | null) {
    let workspace;
    try {
      workspace = await this.workspace(id);
    } catch (error) {
      if (error instanceof DirectoryError && error.status === 404) throw new DirectoryError(401, 'invalid_key');
      throw error;
    }
    const hash = await digest(key);
    const role = ROLES.find(candidate => workspace.data.keyHashes[candidate] === hash);
    if (!role) throw new DirectoryError(401, 'invalid_key');

    const token = secret();
    const tokenRun = sessionPrefix + await digest(token);
    const prior = await this.session(cookie);
    const staleBefore = cutoff();
    const floor = this.workspaceCutoff();
    const report = JSON.stringify({role});
    const timestamp = workspace.expiresAt === null ? now() : workspace.expiresAt - LIMITS.lifetime;
    if (prior?.workspaceId === id) {
      const updated = await this.prepare(
        'UPDATE directory_records SET run_id=?,report=?,created_at=? WHERE session_id=? AND run_id=? AND lab=? AND created_at>?' +
        ' AND EXISTS (SELECT 1 FROM directory_records WHERE session_id=? AND run_id=? AND lab=? AND created_at>?)',
      ).bind(tokenRun, report, timestamp, id, prior.runId, sessionLab, staleBefore,
        id, workspaceRun, workspaceLab, floor).run();
      if (updated.meta.changes !== 1) throw new DirectoryError(409, 'session_changed');
    } else {
      if (this.durable) {
        await this.prepare('DELETE FROM directory_records WHERE session_id=? AND lab=? AND created_at<=?')
          .bind(id, sessionLab, staleBefore).run();
      }
      const inserted = await this.prepare(
        'INSERT INTO directory_records (session_id,run_id,lab,report,created_at) SELECT ?,?,?,?,?' +
        ' WHERE EXISTS (SELECT 1 FROM directory_records WHERE session_id=? AND run_id=? AND lab=? AND created_at>?)' +
        ' AND (SELECT count(*) FROM directory_records WHERE session_id=? AND lab=? AND created_at>?) < ?',
      ).bind(id, tokenRun, sessionLab, report, timestamp,
        id, workspaceRun, workspaceLab, floor, id, sessionLab, staleBefore, LIMITS.sessions).run();
      if (inserted.meta.changes !== 1) throw new DirectoryError(422, 'limit_reached');
    }
    return {token: id + '.' + token, role, maxAge: Math.max(0, timestamp + LIMITS.lifetime - now())};
  }

  async logout(cookie: string | null) {
    const token = await parseSessionToken(cookie);
    if (token) {
      await this.prepare('DELETE FROM directory_records WHERE session_id=? AND run_id=? AND lab=?')
        .bind(token.workspaceId, token.runId, sessionLab).run();
    }
  }

  async mutate(session: Session, command: DirectoryCommand) {
    requireRole(session.role, command.action);
    const fingerprint = await digest(JSON.stringify(command));
    const replay = (workspace: StoredWorkspace) => {
      const match = workspace.data.replays.find(item => item.actor === session.runId && item.id === command.operationId);
      if (match && match.fingerprint !== fingerprint) throw new DirectoryError(409, 'operation_conflict');
      return Boolean(match);
    };

    const workspace = await this.workspace(session.workspaceId);
    if (replay(workspace)) return {replayed: true, version: workspace.data.directory.version};
    const directory = transition(workspace.data.directory, session.role, command);
    const replays = [...workspace.data.replays, {actor: session.runId, id: command.operationId, fingerprint}].slice(-LIMITS.replays);
    // Effect and replay receipt commit together. Logging out before this statement invalidates the write.
    const result = await this.prepare(
      'UPDATE directory_records SET report=? WHERE session_id=? AND run_id=? AND lab=? AND created_at>? AND report=?' +
      ' AND EXISTS (SELECT 1 FROM directory_records WHERE session_id=? AND run_id=? AND lab=? AND created_at>?)',
    ).bind(encode({...workspace.data, directory, replays}),
      workspace.id, workspaceRun, workspaceLab, this.workspaceCutoff(), workspace.report,
      session.workspaceId, session.runId, sessionLab, cutoff()).run();
    if (result.meta.changes === 1) return {replayed: false, version: directory.version};

    const liveSession = await this.prepare(
      'SELECT 1 AS active FROM directory_records WHERE session_id=? AND run_id=? AND lab=? AND created_at>?',
    ).bind(session.workspaceId, session.runId, sessionLab, cutoff()).first<{active: number}>();
    if (!liveSession) throw new DirectoryError(401, 'sign_in_required');
    const latest = await this.workspace(workspace.id);
    if (replay(latest)) return {replayed: true, version: latest.data.directory.version};
    throw new DirectoryError(409, 'stale_version');
  }
}
