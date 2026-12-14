import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile as execFileCb } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { SwarmError } from '../src/shared/errors.js'
import { WorkspaceManager } from '../src/host/workspace-manager.js'

const execFile = promisify(execFileCb)

async function git(args, cwd) {
  const { stdout } = await execFile('git', args, { cwd, windowsHide: true })
  return stdout.trim()
}

async function createTempGitRepo() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-git-'))
  await git(['init'], root)
  await git(['config', 'user.email', 'test@example.com'], root)
  await git(['config', 'user.name', 'Swarm Test'], root)
  await fs.mkdir(path.join(root, 'packages', 'app'), { recursive: true })
  await fs.writeFile(path.join(root, 'README.md'), '# hello\n', 'utf8')
  await fs.writeFile(path.join(root, 'packages', 'app', 'index.js'), 'export const x = 1\n', 'utf8')
  await git(['add', '.'], root)
  await git(['commit', '-m', 'initial commit'], root)
  return root
}

test('WorkspaceManager inherit, share (git worktree + subdir + dirty warning + cleanup), and branch (clone + cleanup)', async () => {
  const repoRoot = await createTempGitRepo()
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-wsdata-'))

  try {
    const manager = new WorkspaceManager({ dataDir, allowNonGitCopy: true })
    const subCwd = path.join(repoRoot, 'packages', 'app')

    // 1. inherit mode
    const inh = await manager.prepareWorkspace({
      rootSessionId: 'sess-inherit',
      workerName: 'reader',
      baseCwd: subCwd,
      mode: 'inherit',
    })
    assert.equal(inh.workspaceMode, 'inherit')
    assert.equal(inh.workspacePath, path.resolve(subCwd))
    assert.equal(inh.ownedPath, null)
    assert.equal(inh.isGit, true)

    const inhClean = await manager.cleanupWorkspace({ name: 'reader', ...inh })
    assert.equal(inhClean.cleaned, false)

    // 2. share mode (git worktree) preserves relative subdir
    const shared = await manager.prepareWorkspace({
      rootSessionId: 'sess-share-001',
      workerName: 'author',
      baseCwd: subCwd,
      mode: 'share',
    })
    assert.equal(shared.workspaceMode, 'share')
    assert.equal(shared.isGit, true)
    assert.ok(shared.ownedPath && shared.ownedPath.startsWith(path.resolve(dataDir)))
    assert.equal(shared.workspacePath, path.join(shared.ownedPath, 'packages', 'app'))
    assert.match(shared.branchName, /^swarm\/sess-sha\/author/)

    // Make dirty change inside worktree so cleanupWorkspace reports warning
    await fs.writeFile(path.join(shared.workspacePath, 'dirty.txt'), 'uncommitted\n', 'utf8')
    const shareClean = await manager.cleanupWorkspace({ name: 'author', ...shared })
    assert.equal(shareClean.cleaned, true)
    assert.ok(shareClean.warning && shareClean.warning.includes('uncommitted changes'))
    await assert.rejects(() => fs.access(shared.ownedPath))

    // 3. branch mode (independent local clone) with unmerged commit warning
    const branched = await manager.prepareWorkspace({
      rootSessionId: 'sess-branch-001',
      workerName: 'cloner',
      baseCwd: repoRoot,
      mode: 'branch',
    })
    assert.equal(branched.workspaceMode, 'branch')
    assert.equal(branched.isGit, true)
    assert.match(branched.branchName, /^swarm\/sess-bra\/cloner/)

    await git(['config', 'user.email', 'worker@example.com'], branched.ownedPath)
    await git(['config', 'user.name', 'Worker'], branched.ownedPath)
    await fs.writeFile(path.join(branched.ownedPath, 'feature.txt'), 'new feature\n', 'utf8')
    await git(['add', 'feature.txt'], branched.ownedPath)
    await git(['commit', '-m', 'worker feature commit'], branched.ownedPath)

    // Also advance main repo HEAD after clone to ensure unmerged commit detection still works!
    await fs.writeFile(path.join(repoRoot, 'main-advance.txt'), 'main moved\n', 'utf8')
    await git(['add', 'main-advance.txt'], repoRoot)
    await git(['commit', '-m', 'main moved forward'], repoRoot)

    const branchClean = await manager.cleanupWorkspace({ name: 'cloner', ...branched })
    assert.equal(branchClean.cleaned, true)
    assert.ok(
      branchClean.warning && branchClean.warning.includes('unmerged commits'),
      `expected unmerged commits warning even when main repo moved forward, got: ${branchClean.warning}`,
    )
    await assert.rejects(() => fs.access(branched.ownedPath))
  } finally {
    await fs.rm(repoRoot, { recursive: true, force: true })
    await fs.rm(dataDir, { recursive: true, force: true })
  }
})

test('WorkspaceManager non-git copy fallback and allowNonGitCopy=false rejection', async () => {
  const nonGitDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-nongit-'))
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-wsdata2-'))

  try {
    await fs.writeFile(path.join(nonGitDir, 'hello.txt'), 'world', 'utf8')
    await fs.mkdir(path.join(nonGitDir, 'node_modules', 'pkg'), { recursive: true })
    await fs.writeFile(path.join(nonGitDir, 'node_modules', 'pkg', 'index.js'), 'skip me', 'utf8')

    // Copy allowed
    const allowMgr = new WorkspaceManager({ dataDir, allowNonGitCopy: true })
    const ws = await allowMgr.prepareWorkspace({
      rootSessionId: 'sess-nongit',
      workerName: 'copier',
      baseCwd: nonGitDir,
      mode: 'share',
    })
    assert.equal(ws.isGit, false)
    assert.equal(await fs.readFile(path.join(ws.workspacePath, 'hello.txt'), 'utf8'), 'world')
    // node_modules must be excluded
    await assert.rejects(() => fs.access(path.join(ws.workspacePath, 'node_modules')))

    const cleaned = await allowMgr.cleanupWorkspace({ name: 'copier', ...ws })
    assert.equal(cleaned.cleaned, true)
    await assert.rejects(() => fs.access(ws.ownedPath))

    // Copy disabled -> throws SWARM_WORKSPACE_ERROR
    const denyMgr = new WorkspaceManager({ dataDir, allowNonGitCopy: false })
    await assert.rejects(
      () => denyMgr.prepareWorkspace({
        rootSessionId: 'sess-nongit',
        workerName: 'copier',
        baseCwd: nonGitDir,
        mode: 'branch',
      }),
      (err) => err instanceof SwarmError && err.code === 'SWARM_WORKSPACE_ERROR',
    )

    // Pre-aborted signal propagates AbortError
    const ac = new AbortController()
    ac.abort()
    await assert.rejects(
      () => allowMgr.prepareWorkspace({
        rootSessionId: 'sess-abort',
        workerName: 'aborted',
        baseCwd: nonGitDir,
        mode: 'inherit',
        signal: ac.signal,
      }),
      (err) => err.name === 'AbortError',
    )
  } finally {
    await fs.rm(nonGitDir, { recursive: true, force: true })
    await fs.rm(dataDir, { recursive: true, force: true })
  }
})
