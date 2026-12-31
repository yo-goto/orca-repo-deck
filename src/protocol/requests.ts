import type {
  AgentTarget,
  Branch,
  ChangeGroup,
  ChangedFile,
  CopyHashForm,
  CopyPathInput,
  DiffCandidate,
  DiffImages,
  DiffStyles,
  FileCommit,
  FileEntry,
  GraphCommit,
  GrepResult,
  OpenOutcome,
  PrOutcome,
  PrFile,
  RemoveWorktreeOutcome,
  RepoStatus,
  RevisionOutcome,
  RevocationsOutcome,
  RevokeOutcome,
  SkippedRepo,
  TextDigest,
  UndoOutcome,
  WriteOutcome,
} from './protocol';
import type { Revocation, TrustScope } from './trust';

declare module 'orca' {
  interface PluginPanelEvents {
    'trust.changed': { paths: readonly string[] };
    /** A file waits to be taken with `explorer.take`. */
    'explorer.requested': Record<string, never>;
  }
  interface PluginRequests {
    /**
     * Every repo of the workspace with its status. With `defer`, the answer is the list alone: `repos` holds the
     * statuses read before (of the repos still listed) and `pending` the paths to read with `repo.status`, those
     * not read before first. Without it, `pending` is empty.
     */
    'repos.list': {
      input: { defer?: boolean } | undefined;
      output: {
        root: string;
        source: string;
        workspacePath: string;
        workspaceId?: string;
        blocked: '' | 'no-trusted-dirs' | 'root-untrusted';
        repos: readonly RepoStatus[];
        skipped: readonly SkippedRepo[];
        pending: readonly string[];
        tookMs: number;
      };
    };
    /** The repos and the skipped ones inside one folder of the workspace, found again without scanning the rest. */
    'repos.rescan': {
      input: { folder: string };
      output: { repos: readonly RepoStatus[]; skipped: readonly SkippedRepo[] };
    };
    /** The active workspace alone, without scanning its repos. */
    'workspace.active': {
      output: { workspaceId?: string };
    };
    /** One repo of the last scan, read again: after a write, instead of rescanning all of them. */
    'repo.status': {
      input: { path: string };
      output: RepoStatus;
    };
    /**
     * Several repos of the last scan read at once, the status bar left for `statusBar.refresh`: a scan reads many,
     * and Orca limits how many requests a panel sends in a while. A repo that is refused is left out of the answer.
     */
    'repo.statuses': {
      input: { paths: readonly string[] };
      output: { statuses: readonly RepoStatus[] };
    };
    /** The status bar, from the repos read so far: at the end of a scan read one repo at a time. */
    'statusBar.refresh': {
      output: Record<string, never>;
    };
    /** The worktrees of one repo found again: those new to the list, those gone from disk, those not trusted. */
    'repo.worktrees': {
      input: { path: string };
      output: { added: readonly RepoStatus[]; removed: readonly string[]; skipped: readonly SkippedRepo[] };
    };
    'repo.files': {
      input: { path: string };
      output: { files: readonly ChangedFile[]; total: number };
    };
    /** `ignored` holds the ignored files and folders (trailing `/`, not read inside) when `showIgnored` is set, else none. */
    'repo.tree': {
      input: { path: string; showIgnored: boolean };
      output: { paths: readonly string[]; dirs: readonly string[]; ignored: readonly string[]; total: number };
    };
    /** The direct entries of an ignored folder (`dir` ends with `/`), folders with a trailing `/`, read when it is opened. */
    'repo.ignoredChildren': {
      input: { path: string; dir: string; limit?: number };
      output: { entries: readonly string[]; truncated: boolean };
    };
    /** Files holding every word of `query` (fixed strings, case ignored), optionally only under `paths`. */
    'repo.grep': {
      input: { path: string; query: string; paths?: readonly string[] };
      output: GrepResult;
    };
    'file.open': {
      input: { repoPath: string; file: string };
      output: OpenOutcome;
    };
    /** Opens an HTML file of the repo rendered, in a browser tab of its workspace. */
    'file.render': {
      input: { repoPath: string; file: string };
      output: OpenOutcome;
    };
    /** Asks the panel to point a file out in Explorer. Kept until a panel takes it: one may not be open yet. */
    'explorer.show': {
      input: { repoPath: string; file: string };
      output: Record<string, never>;
    };
    'explorer.take': {
      output: { target?: { repoPath: string; file: string } };
    };
    'file.reveal': {
      input: { repoPath: string; file: string };
      output: OpenOutcome;
    };
    'agents.targets': {
      output: { agents: readonly AgentTarget[]; chats: number };
    };
    'file.sendToAgent': {
      input: { repoPath: string; file: string; terminalId: string };
      output: { accepted: boolean };
    };
    /** Writes to .git (remote refs): only on an explicit user action. One repo per request. */
    'repo.fetch': {
      input: { path: string };
      output: WriteOutcome;
    };
    'file.diff': {
      input: { path: string; file: string; changeGroup: ChangeGroup };
      output: { diff: string; truncated: boolean; images?: DiffImages; styles?: DiffStyles };
    };
    /** The changed files of the focused workspace with this text, and how to lay out their diff. */
    'file.diff.find': {
      input: TextDigest;
      output: {
        candidates: readonly DiffCandidate[];
        layout: 'auto' | 'split' | 'unified';
        view: 'text' | 'rendered';
        splitMinWidth: number;
        mathHighlight: boolean;
        diagramHighlight: boolean;
        foldInBlock: boolean;
      };
    };
    /**
     * Writes `.repo-deck/<file-name>.gitdiff` (excluded via `.git/info/exclude`; same file name = tab reused) and opens it in the center tab.
     * With `hash` shows the diff of the file in that commit (`origFile` for renames), otherwise that of the working tree.
     */
    'file.diff.open': {
      input: {
        path: string;
        file: string;
        changeGroup: ChangeGroup;
        engine?: 'native' | 'plugin';
        hash?: string;
        origFile?: string;
      };
      output: OpenOutcome;
    };
    /** Appends a folder to the trustedDirs setting: only on an explicit user action. */
    'trust.add': {
      input: { path: string; restore?: Revocation };
      output: WriteOutcome;
    };
    /** The stored revocation rules (the revokedTrust setting), whether or not the scan finds their targets. */
    'trust.revocations': {
      output: RevocationsOutcome;
    };
    'trust.revoke': {
      input: { path: string; scope: TrustScope };
      output: RevokeOutcome;
    };
    /** Writes the index (git add / git reset): only on an explicit user action. */
    'file.stage': {
      input: { path: string; files: readonly string[]; op: 'stage' | 'unstage' };
      output: WriteOutcome;
    };
    /** Discards the working-tree changes (git restore) or deletes the untracked files (git clean): only on an explicit user action. */
    'file.discard': {
      input: { path: string; files: readonly string[]; changeGroup: ChangeGroup };
      output: WriteOutcome;
    };
    /** Commits the staged changes (runs the repo's hooks): only on an explicit user action. */
    'repo.commit': {
      input: { path: string; message: string };
      output: WriteOutcome;
    };
    /**
     * Removes the last commit and leaves its changes staged (`reset --soft`). Refused for the first commit and
     * for merges. Rewrites history: only on an explicit user action.
     */
    'repo.undoCommit': {
      input: { path: string };
      output: UndoOutcome;
    };
    /** Creates an empty file or a folder (and the folders in between): only on an explicit user action. */
    'file.create': {
      input: { path: string; file: string; kind: 'file' | 'dir' };
      output: WriteOutcome;
    };
    /** Selects a file, a folder or (empty `file`) the repository in its parent folder in Finder. macOS only. */
    'file.revealInFinder': {
      input: { path: string; file: string };
      output: WriteOutcome;
    };
    /** Puts the absolute path, or the path from the repository root or from the workspace (`.` for the root), on the clipboard. macOS only. */
    'file.copyPath': {
      input: CopyPathInput;
      output: WriteOutcome;
    };
    /** The apps (from the `openApps` setting) the repository can be opened with, the ones whose marker exists first. */
    'app.list': {
      input: { path: string };
      output: { apps: readonly { name: string }[] };
    };
    /** Opens the repository with a configured app (`open -a`, nothing else is ever run): only on an explicit user action. */
    'app.open': {
      input: { path: string; name: string };
      output: WriteOutcome;
    };
    /** Moves a file or a folder to the system Trash, never deleting it for good: only on an explicit user action. */
    'file.trash': {
      input: { path: string; file: string };
      output: WriteOutcome;
    };
    /**
     * Removes a linked worktree (`git worktree remove`, never forced: git refuses local changes, untracked files and
     * a lock). With `deleteBranch`, then deletes its branch only if merged (`git branch -d`, tried from each other
     * worktree). Refuses the main worktree. Only on an explicit user action.
     */
    'worktree.remove': {
      input: { path: string; deleteBranch: boolean };
      output: RemoveWorktreeOutcome;
    };
    'repo.branches': { input: { path: string }; output: { branches: readonly Branch[] } };
    /** Writes to .git (changes the branch): only on an explicit user action. */
    'repo.switch': {
      input: { path: string; branch: string; remote: boolean };
      output: { ok: boolean; message: string };
    };
    'file.log': {
      input: { path: string; file: string };
      output: { commits: readonly FileCommit[]; truncated: boolean };
    };
    // `file` is the path before `before` (the path at HEAD without it); the answer is the next older commit of the file.
    'file.revision': {
      input: { path: string; file: string; before?: string };
      output: RevisionOutcome;
    };
    'repo.graph': {
      input: { path: string; limit: number; remotes: boolean; branch?: string };
      output: { commits: readonly GraphCommit[]; head?: string; hasMore: boolean };
    };
    'commit.detail': {
      input: { path: string; hash: string };
      output: { body: string; files: readonly FileEntry[] };
    };
    /** Puts the full hash of a commit of the repository, or its first 7 characters, on the clipboard. macOS only. */
    'commit.copyHash': {
      input: { path: string; hash: string; form: CopyHashForm };
      output: WriteOutcome;
    };
    'commit.diff': {
      input: { path: string; hash: string; file: string; origFile?: string };
      output: { diff: string; truncated: boolean };
    };
    'repo.open': { input: { path: string }; output: OpenOutcome };
    /** Opens the description of a pull request as Markdown in the editor. */
    'pr.description.open': { input: { path: string; number: number }; output: OpenOutcome };
    /** Opens the base diff of one PR file in the existing diff editor. `base` and `head` are the PR's commits. */
    'pr.diff.open': {
      /** `thread`: the review thread to scroll to. */
      input: { path: string; number: number; base: string; head: string; file: string; thread?: string };
      output: OpenOutcome;
    };
    'pr.local.files': {
      input: { path: string; base: string };
      output: { files: readonly PrFile[] };
    };
    'pr.local.diff.open': {
      input: { path: string; base: string; number: number; file: string };
      output: OpenOutcome;
    };
    /** Writes to GitHub: marks one PR file as viewed or not, only on an explicit user action. */
    'pr.file.viewed': {
      input: { path: string; url: string; id: string; file: string; viewed: boolean };
      output: WriteOutcome;
    };
    /** The pull request of the checked-out branch, read with `gh` (read-only, network). */
    'repo.pr': { input: { path: string }; output: PrOutcome };
  }
}
