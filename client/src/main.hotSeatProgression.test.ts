import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { GameState } from '@shared/types/GameState'
import type { PlayerAction } from '@shared/types/PlayerAction'
import type { HotSeatProgressionReceipt } from './client/hotSeatProgression'
import type { FieldOrder } from './client/fieldOrder'
import type { VerifiedDeploymentDescriptor } from './client/verifiedDeployment'
import type { RematchInfo } from './client/GameClient'
import type { GameTool } from './webmcp/gameTools'
import { clearSession, readSession, writeSession } from './lib/sessionDescriptor'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

const seams = vi.hoisted(() => ({
  clients: [] as Array<Record<string, unknown>>,
  verifiedControllers: [] as Array<Record<string, unknown>>,
  verifiedControllerSeeds: [] as number[],
  verifiedControllerPolicies: [] as number[],
  verifiedControllerTuples: [] as Array<{ contractVersion: number; engineVersion: number; rulesetVersion: number }>,
  hotSeatConstructorArgs: [] as unknown[],
  networkConstructorArgs: [] as unknown[][],
  gameEngineArgs: [] as unknown[][],
  onLobbyReady: null as null | ((config: Record<string, unknown>) => Promise<void>),
  onQuit: null as null | (() => void),
  onRestart: null as null | (() => void),
  onVerifiedRetry: null as null | (() => void),
  onVerifiedChallengeRetry: null as null | (() => void),
  onVerifiedContinueCasual: null as null | (() => void),
  onVerifiedReturnToBattery: null as null | (() => void),
  onVerifiedChallengeReturn: null as null | (() => void),
  onVerifiedNextOrder: null as null | (() => void),
  onBuy: null as null | ((purchase: Record<string, unknown>, tankId?: string) => void),
  onNextRound: null as null | (() => void),
  onTouchPower: null as null | ((delta: number) => void),
  onWeaponSelect: null as null | ((weapon: GameState['tanks'][number]['selectedWeapon']) => void),
  inputAction: null as null | ((action: PlayerAction) => boolean | void),
  inputSetWeapons: [] as GameState['tanks'][number]['selectedWeapon'][],
  rawInputStepAngle: null as null | ((delta: number) => void),
  inputPowerCaps: [] as number[],
  useActualGameEngine: false,
  useActualInputHandler: false,
  useActualAiPlan: false,
  useActualOrientationGate: false,
  rendererEvents: null as null | { onExplosion?: (radius: number, impact: unknown) => void },
  rendererPrimedStates: [] as GameState[],
  aimGuideUpdates: [] as Array<{ visible: boolean; gravity: number | undefined }>,
  rendererConstructed: 0,
  setupFailureStage: null as null | 'renderer' | 'renderer-events' | 'input-attach' | 'subscription' | 'start',
  setupFailure: null as Error | null,
  setupFailureBeforeThrow: null as null | (() => void),
  rendererResets: 0,
  inputDetaches: 0,
  unsubscribes: 0,
  rendererAnimating: false,
  terminalImpactNotifies: 0,
  recorded: [] as Array<{ matchId: string; won: boolean }>,
  recordedVerifiedFires: [] as Array<{ angle: number; power: number }>,
  completedVerified: 0,
  completedChallenges: 0,
  challengeOptions: [] as Array<Record<string, unknown>>,
  challengeState: { status: 'idle' } as Record<string, unknown>,
  challengeHud: [] as unknown[],
  challengeReportReadiness: [] as boolean[],
  coachEligibility: [] as unknown[],
  retriedVerified: 0,
  retriedChallenges: 0,
  continuedVerified: 0,
  returnedVerified: 0,
  verifiedDeployment: { status: 'idle' } as Record<string, unknown>,
  progressionReceipts: [] as Array<Record<string, unknown>>,
  verifiedProgressionReceipts: [] as Array<Record<string, unknown>>,
  verifiedHudStates: [] as Array<Record<string, unknown> | null>,
  quickOperations: [] as Array<Record<string, unknown> | null>,
  terminalReplayModes: [] as Array<'same-scenario' | null>,
  publicSeedChallenges: [] as Array<{ descriptor: Record<string, unknown>; url: string } | null>,
  verifiedPresentationEvents: [] as Array<'budget' | 'order'>,
  hudUpdates: [] as unknown[][],
  pageRecoveryStates: [] as Array<'pending' | 'failed' | null>,
  pageRecoveryProjectionOrder: [] as string[],
  hudFrames: [] as Array<{
    phase: GameState['phase']; winner: string | null; activePlayerId: string; isFiring: boolean
  }>,
  rendererFrames: [] as Array<{ phase: GameState['phase']; winner: string | null }>,
  forwardedActions: [] as Array<Record<string, unknown>>,
  aiPlan: null as null | { weapon: string; angle: number; power: number; buy?: string },
  flashMessages: [] as string[],
  firstSalvoBriefingOpen: false,
  hudImpactCues: [] as unknown[],
  rendererImpactCue: null as unknown,
  fieldOrderHudStates: [] as Array<Record<string, unknown> | null>,
  practiceFieldOrderHudStates: [] as Array<Record<string, unknown> | null>,
  liveMatchDiagnosticsProviders: [] as Array<() => unknown>,
  liveMatchDiagnosticsSettings: [] as Array<(() => unknown) | null>,
  anonymousHandoffs: 0,
  accountSignInShows: 0,
  lobbyShows: 0,
  lobbyHides: 0,
  leaveBattleConsole: (): void | Promise<void> => undefined,
  lobbyShowOptions: [] as unknown[],
  lobbyRecovery: null as null | { message: string; retry: () => void },
  lobbyLaunchFailures: [] as string[],
  launchFocusSnapshot: { key: 'initiating-control' } as unknown,
  restoredLaunchFocus: [] as unknown[],
  hudDestroys: 0,
  accountRevalidations: 0,
  revalidateAccountIdentity: (): Promise<boolean> => Promise.resolve(true),
  accountAnonymous: false,
  accountAuthenticated: false,
  onAccountAuthenticationChange: null as null | ((identityChanged: boolean) => void),
  onProgressionSignIn: null as null | (() => void),
  record: (_result: { matchId: string; won: boolean }): Promise<HotSeatProgressionReceipt | null> => Promise.resolve({
    prior: { progressionVersion: 1 as const, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500 },
    current: { progressionVersion: 1 as const, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500 },
  }),
  completeVerified: (): Promise<Record<string, unknown> | null> => Promise.resolve(null),
}))

vi.mock('@shared/engine/GameEngine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/engine/GameEngine')>()
  return {
    GameEngine: class {
      constructor(...args: ConstructorParameters<typeof actual.GameEngine>) {
        seams.gameEngineArgs.push(args)
        if (seams.useActualGameEngine) return new actual.GameEngine(...args)
      }
    },
  }
})
vi.mock('@shared/engine/AI', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/engine/AI')>()
  return {
    computeAiPlan: (...args: Parameters<typeof actual.computeAiPlan>) => (
      seams.useActualAiPlan ? actual.computeAiPlan(...args) : seams.aiPlan
    ),
  }
})
vi.mock('@shared/net/verifiedDuel', () => ({
  VerifiedDuelController: class VerifiedDuelController {
    static create(seed: number) {
      seams.verifiedControllerSeeds.push(seed)
      const controller = seams.verifiedControllers.shift()
      if (!controller) throw new Error('Missing verified controller fixture')
      return controller
    }
    static createForPolicy(seed: number, policy: number) {
      seams.verifiedControllerSeeds.push(seed)
      seams.verifiedControllerPolicies.push(policy)
      const controller = seams.verifiedControllers.shift()
      if (!controller) throw new Error('Missing verified controller fixture')
      return controller
    }
  },
  verifiedCpuPolicyForTuple: (tuple: { contractVersion: number; engineVersion: number; rulesetVersion: number }) => {
    seams.verifiedControllerTuples.push(tuple)
    if (tuple.contractVersion === 2 && tuple.engineVersion === 2 && tuple.rulesetVersion === 4) return 2
    if (tuple.contractVersion === 3 && tuple.engineVersion === 3 && tuple.rulesetVersion === 4) return 3
    throw new Error('unsupported_verified_replay_version')
  },
}))
vi.mock('./client/gameEngineOptions', () => ({ buildClientEngineOptions: (config: unknown) => config }))
vi.mock('./client/HotSeatClient', () => ({
  HotSeatClient: function HotSeatClient(controller: unknown) {
    seams.hotSeatConstructorArgs.push(controller)
    const client = seams.clients.shift()
    if (client) client.controller = controller
    return client
  },
}))
vi.mock('./client/VerifiedChallengeClient', () => ({
  VerifiedChallengeClient: function (options: Record<string, unknown>) {
    seams.challengeOptions.push(options)
    return seams.clients.shift()
  },
}))
vi.mock('./client/NetworkClient', () => ({
  NetworkClient: function NetworkClient(...args: unknown[]) {
    seams.networkConstructorArgs.push(args)
    return seams.clients.shift()
  },
}))
vi.mock('./lib/supabase', () => ({ supabase: {} }))
vi.mock('./renderer/selectClientBattlefield', () => ({ selectClientBattlefieldWorld: () => undefined }))
vi.mock('./renderer/aimGuidePresentation', () => ({
  resolveAimGuidePresentation: (
    _ownership: unknown,
    gravity: unknown,
  ) => ({ visible: true, gravity }),
}))
vi.mock('./input/inputGate', () => ({
  resolveActivePlayerOwnership: () => true,
  shouldAcceptLocalInput: () => true,
}))
vi.mock('./ui/OrientationGate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ui/OrientationGate')>()
  return {
    ...actual,
    mountOrientationGate: (...args: Parameters<typeof actual.mountOrientationGate>) => {
      if (seams.useActualOrientationGate) actual.mountOrientationGate(...args)
    },
  }
})
vi.mock('./ui/theme', () => ({ crtCssVars: () => ({}) }))
vi.mock('./ui/firstSalvoController', () => ({
  FirstSalvoController: class {
    replay() {}
    skip() {}
    startNewGame() {}
    stepFor(eligibility: unknown) { seams.coachEligibility.push(eligibility); return null }
  },
  canCommitFirstSalvoAction: () => true,
  isFirstSalvoForced: () => false,
  observeAndForwardFirstSalvoAction: (
    _controller: unknown,
    action: Record<string, unknown>,
    _eligibility: unknown,
    accepted: boolean,
    forward: (action: Record<string, unknown>) => void,
  ) => { if (accepted) forward(action) },
}))
vi.mock('./renderer/Renderer', () => ({
  Renderer: class {
    constructor() {
      seams.rendererConstructed += 1
      if (seams.setupFailureStage === 'renderer') throw seams.setupFailure
    }
    isAnimating() { return seams.rendererAnimating }
    isTerminalImpactAnimating() { return seams.rendererAnimating }
    currentImpactLearningCue() { return seams.rendererImpactCue }
    render(state: GameState) {
      seams.rendererFrames.push({ phase: state.phase, winner: state.winner })
    }
    reset() { seams.rendererResets += 1 }
    setAimGuide(visible: boolean, gravity?: number) {
      seams.aimGuideUpdates.push({ visible, gravity })
    }
    setEvents(events: { onExplosion?: (radius: number, impact: unknown) => void }) {
      if (seams.setupFailureStage === 'renderer-events') {
        seams.setupFailureBeforeThrow?.()
        throw seams.setupFailure
      }
      seams.rendererEvents = events
    }
    primeHistoricalImpactEvents(state: GameState) { seams.rendererPrimedStates.push(state) }
    toggleAimGuide() { return true }
  },
}))
vi.mock('./audio/AudioEngine', () => ({
  AudioEngine: class {
    aimTick() {}
    explosion() {}
    fizzle() {}
    hopTick() {}
    impact() {}
    launch() {}
    napalmStart() {}
    napalmStop() {}
    shieldUp() {}
    toggleMute() { return false }
    unlockOnGesture() {}
    wallContact() {}
    weaponCycle() {}
  },
}))
vi.mock('./input/InputHandler', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./input/InputHandler')>()
  return { InputHandler: class {
    private readonly delegate: InstanceType<typeof actual.InputHandler> | null
    constructor(
      canvas: HTMLCanvasElement,
      onAction: (action: PlayerAction) => boolean | void,
      options?: ConstructorParameters<typeof actual.InputHandler>[2],
    ) {
      seams.inputAction = onAction
      this.delegate = seams.useActualInputHandler
        ? new actual.InputHandler(canvas, onAction, options)
        : null
      seams.rawInputStepAngle = (delta) => this.delegate?.stepAngle(delta)
    }
    attach() {
      if (seams.setupFailureStage === 'input-attach') throw seams.setupFailure
    }
    detach() { seams.inputDetaches += 1 }
    nextWeapon() {}
    setActiveTankScreenPos() {}
    setAim(angle: number, power: number) { this.delegate?.setAim(angle, power) }
    setDirectAimEnabled() {}
    setPowerCap(powerCap: number) {
      seams.inputPowerCaps.push(powerCap)
      this.delegate?.setPowerCap(powerCap)
    }
    setWeapon(weapon: GameState['tanks'][number]['selectedWeapon']) { seams.inputSetWeapons.push(weapon) }
    stepAngle(delta: number) { this.delegate?.stepAngle(delta) }
    stepMove() {}
    stepPower(delta: number) { this.delegate?.stepPower(delta) }
    triggerFire() {}
  } }
})
vi.mock('./ui/HUD', () => ({
  HUD: class {
    destroy() { seams.hudDestroys += 1; return Promise.resolve() }
    flashMessage(message: string) { seams.flashMessages.push(message) }
    hideEndScreens() {}
    isPaused() { return false }
    isFirstSalvoBriefingOpen() { return seams.firstSalvoBriefingOpen }
    leaveBattleConsole() { return seams.leaveBattleConsole() }
    onBuy(callback: (purchase: Record<string, unknown>, tankId?: string) => void) { seams.onBuy = callback }
    onFirstSalvoReplay() {}
    onFirstSalvoSkip() {}
    onMove() {}
    onNextRound(callback: () => void) { seams.onNextRound = callback }
    onPauseChange() {}
    onProgressionSignIn(callback: () => void) { seams.onProgressionSignIn = callback }
    onPrimaryAction() {}
    onQuickChat() {}
    onQuit(callback: () => void) { seams.onQuit = callback }
    onRestart(callback: () => void) { seams.onRestart = callback }
    onVerifiedRetry(callback: () => void) { seams.onVerifiedRetry = callback }
    onVerifiedContinueCasual(callback: () => void) { seams.onVerifiedContinueCasual = callback }
    onVerifiedReturnToBattery(callback: () => void) { seams.onVerifiedReturnToBattery = callback }
    onVerifiedNextOrder(callback: () => void) { seams.onVerifiedNextOrder = callback }
    onTouchAngle() {}
    onTouchPower(callback: (delta: number) => void) { seams.onTouchPower = callback }
    onTouchWeapon() {}
    onWeaponSelect(callback: NonNullable<typeof seams.onWeaponSelect>) { seams.onWeaponSelect = callback }
    setProgressionReceipt(receipt: Record<string, unknown>) {
      seams.progressionReceipts.push(receipt)
    }
    setVerifiedProgressionReceipt(receipt: Record<string, unknown>) {
      seams.verifiedProgressionReceipts.push(receipt)
    }
    setVerifiedDeployment(state: Record<string, unknown> | null) {
      seams.verifiedHudStates.push(state)
      if (state && 'humanSalvos' in state) seams.verifiedPresentationEvents.push('budget')
    }
    setVerifiedChallenge(state: unknown, options?: { reportReady?: boolean }) {
      seams.challengeHud.push(state)
      seams.challengeReportReadiness.push(options?.reportReady ?? true)
    }
    onVerifiedChallengeRetry(callback: () => void) { seams.onVerifiedChallengeRetry = callback }
    onVerifiedChallengeReturn(callback: () => void) { seams.onVerifiedChallengeReturn = callback }
    setImpactLearningCue(cue: unknown) { seams.hudImpactCues.push(cue) }
    setFieldOrder(state: Record<string, unknown> | null) {
      seams.fieldOrderHudStates.push(state)
      if (state) seams.verifiedPresentationEvents.push('order')
    }
    setPracticeFieldOrder(state: Record<string, unknown> | null) {
      seams.practiceFieldOrderHudStates.push(state)
    }
    setLiveMatchDiagnostics(provider: (() => unknown) | null) {
      seams.liveMatchDiagnosticsSettings.push(provider)
      if (provider) seams.liveMatchDiagnosticsProviders.push(provider)
    }
    notifyTerminalImpactComplete() { seams.terminalImpactNotifies += 1 }
    setAnonymousProgressionHandoff() { seams.anonymousHandoffs += 1 }
    setArmsLevel() {}
    setQuickOperation(operation: Record<string, unknown> | null) { seams.quickOperations.push(operation) }
    setTerminalReplayMode(mode: 'same-scenario' | null) { seams.terminalReplayModes.push(mode) }
    setPublicSeedChallenge(challenge: { descriptor: Record<string, unknown>; url: string } | null) {
      seams.publicSeedChallenges.push(challenge)
    }
    setConnection() {}
    setPageRecovery(state: 'pending' | 'failed' | null) {
      seams.pageRecoveryStates.push(state)
      seams.pageRecoveryProjectionOrder.push(`recovery:${String(state)}`)
    }
    setFirstSalvoStep() {}
    setQuickChatEnabled() {}
    setTurnWatch() {}
    showQuickChat() {}
    update(...args: unknown[]) {
      seams.hudUpdates.push(args)
      seams.pageRecoveryProjectionOrder.push(`update:${args[2] === false ? 'blocked' : 'enabled'}`)
      const state = args[0] as GameState
      seams.hudFrames.push({
        phase: state.phase,
        winner: state.winner,
        activePlayerId: state.activePlayerId,
        isFiring: args[1] === true,
      })
    }
  },
}))
vi.mock('./ui/Lobby', () => ({
  Lobby: class {
    constructor(_root: HTMLElement, onReady: (config: Record<string, unknown>) => Promise<void>) {
      seams.onLobbyReady = onReady
    }
    hide() { seams.lobbyHides += 1 }
    show(options?: unknown) {
      seams.lobbyShows += 1
      seams.lobbyShowOptions.push(options)
    }
    captureLaunchFocus() { return seams.launchFocusSnapshot }
    restoreLaunchFocus(snapshot: unknown) { seams.restoredLaunchFocus.push(snapshot) }
    showLaunchFailure(message: string) { seams.lobbyLaunchFailures.push(message) }
    showNetworkRecovery(message: string, retry: () => void) {
      seams.lobbyShows += 1
      seams.lobbyRecovery = { message, retry }
    }
    isAccountAnonymous() { return seams.accountAnonymous }
    isAccountAuthenticated() { return seams.accountAuthenticated }
    onAccountAuthenticationChange(callback: (identityChanged: boolean) => void) {
      seams.onAccountAuthenticationChange = callback
    }
    get verifiedDeployment() { return seams.verifiedDeployment }
    get verifiedChallenge() { return seams.challengeState }
    recordVerifiedChallengeFire() { return true }
    completeVerifiedChallenge() {
      seams.completedChallenges++
      seams.challengeState = { status: 'completion-pending' }
      return Promise.resolve(seams.challengeState)
    }
    refreshVerifiedDeploymentDeadline() { return seams.verifiedDeployment }
    recordVerifiedDeploymentFire(fire: { angle: number; power: number }) {
      seams.recordedVerifiedFires.push(fire)
      return true
    }
    completeVerifiedDeployment() {
      seams.completedVerified += 1
      return seams.completeVerified()
    }
    retryVerifiedDeploymentCompletion() {
      seams.retriedVerified += 1
      return Promise.resolve(null)
    }
    retryVerifiedChallengeCompletion() {
      seams.retriedChallenges += 1
      return Promise.resolve(seams.challengeState)
    }
    continueVerifiedDeploymentCasually() {
      seams.continuedVerified += 1
      seams.verifiedDeployment = { status: 'casual' }
      return true
    }
    returnVerifiedDeploymentToBattery() {
      if (seams.verifiedDeployment.status !== 'expired'
        && seams.verifiedDeployment.status !== 'verified') return false
      seams.returnedVerified += 1
      seams.verifiedDeployment = { status: 'idle' }
      return true
    }
    showAccountSignIn() { seams.accountSignInShows += 1 }
    refreshAccount() { return Promise.resolve() }
    revalidateAccountIdentity() {
      seams.accountRevalidations += 1
      return seams.revalidateAccountIdentity()
    }
    recordHotSeatMatch(result: { matchId: string; won: boolean }) {
      seams.recorded.push(result)
      return seams.record(result)
    }
  },
}))

function gameState(options: { firstAi?: boolean; winner?: string | null } = {}): GameState {
  return {
    phase: 'GAME_OVER',
    winner: options.winner ?? 'p1',
    activePlayerId: 'p1',
    turn: 4,
    projectiles: [],
    explosions: [],
    terrain: new Uint8Array(800 * 500),
    terrainVersion: 1,
    tanks: [
      {
        id: 'p1',
        ai: options.firstAi ? 'medium' : undefined,
        angle: 45,
        power: 50,
        selectedWeapon: 'baby_missile',
        x: 100,
        y: 300,
        alive: true,
      },
      {
        id: 'p2',
        angle: 135,
        power: 50,
        selectedWeapon: 'baby_missile',
        x: 700,
        y: 300,
        alive: false,
      },
    ],
  } as unknown as GameState
}

const verifiedDescriptor = {
  sessionId: '00000000-0000-4000-8000-000000000061',
  expiresAt: '2026-08-12T13:30:00.000Z',
  contractVersion: 2,
  engineVersion: 2,
  rulesetVersion: 4,
  limits: {
    humanSalvos: 6,
    cpuSalvos: 6,
    angle: { min: 0, max: 180 },
    power: { min: 0, max: 100 },
  },
  config: {
    seed: 17,
    options: {
      maxPlayers: 2,
      maxWind: 6,
      gravity: 0.15,
      walls: 'open',
      hazards: 'none',
      rounds: 1,
      interestRate: 0,
      suddenDeathTurn: 0,
      armsLevel: 0,
      starterWeaponFalloff: 'decisive',
      teamMode: false,
      players: [
        { name: 'Ranger', color: '#e8554d' },
        { name: 'CPU 1', color: '#3f78b8', ai: 'hard' },
      ],
    },
  },
} as const

const verifiedReceipt = {
  result: {
    sessionId: verifiedDescriptor.sessionId,
    won: true,
    outcome: 'win',
    verifiedXp: 200,
  },
  progression: {
    evidence: 'verified_replay_v2',
    prior: {
      evidence: 'verified_replay_v2', progressionVersion: 1,
      matchesPlayed: 0, wins: 0, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500,
    },
    current: {
      evidence: 'verified_replay_v2', progressionVersion: 1,
      matchesPlayed: 1, wins: 1, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500,
    },
  },
} as const

function verifiedConfig(
  transcript: ReadonlyArray<{ angle: number; power: number }> = [],
  fieldOrder: FieldOrder = {
    id: 'first-strike', title: 'First Strike',
    instruction: 'Damage the CPU within your first three salvos.',
    progress: { salvosRemaining: 3 }, result: null,
  },
  descriptor: VerifiedDeploymentDescriptor = verifiedDescriptor,
) {
  return {
    mode: 'hotseat',
    players: descriptor.config.options.players,
    playerNames: ['Ranger', 'CPU 1'],
    settings: {
      seed: descriptor.config.seed,
      maxWind: 6,
      gravity: 0.15,
      walls: 'open',
      hazards: 'none',
      rounds: 1,
      interestRate: 0,
      suddenDeathTurn: 0,
      armsLevel: 0,
      teamMode: false,
      rulesetVersion: 4,
    },
    verifiedDeployment: {
      descriptor,
      transcript,
      fieldOrder,
    },
  }
}

function liveVerifiedState(): GameState {
  const state = gameState()
  state.phase = 'PLAYER_TURN'
  state.winner = null
  state.tanks[1]!.alive = true
  state.tanks[1]!.ai = 'hard'
  return state
}

function fakeVerifiedController(state: GameState, damageOnHumanSalvo?: number) {
  const commitments: Array<{ angle: number; power: number }> = []
  const settledHumanDamage: number[] = []
  const applyCasualAction = vi.fn(() => true)
  const applyHumanAction = vi.fn((action: Record<string, unknown>): boolean => {
    const human = state.tanks[0]!
    if (action.type === 'set_angle' && Number.isInteger(action.angle)) {
      human.angle = action.angle as number
      return true
    }
    if (action.type === 'set_power' && Number.isInteger(action.power)) {
      human.power = action.power as number
      return true
    }
    if (action.type !== 'fire' || state.phase !== 'PLAYER_TURN') return false
    commitments.push({ angle: human.angle, power: human.power })
    const damage = commitments.length === damageOnHumanSalvo ? 15 : 0
    if (damage > 0) state.tanks[1]!.health -= damage
    settledHumanDamage.push(damage)
    state.phase = 'FIRING'
    return true
  })
  const controller = {
    engine: { getState: () => state, applyAction: applyCasualAction },
    complete: false,
    get transcript() { return commitments.map((entry) => ({ ...entry })) },
    get settledHumanDamage() { return [...settledHumanDamage] },
    applyHumanAction,
    tick: vi.fn(() => { state.phase = 'PLAYER_TURN' }),
    result: vi.fn(() => ({
      outcome: 'human_win', winnerId: 'p1', reason: 'terminal',
      humanSalvos: commitments.length, cpuSalvos: commitments.length,
    })),
  }
  return controller
}

function fakeClient(
  initial: GameState,
  gravity = 0.15,
  onSendAction?: (action: Record<string, unknown>) => void,
) {
  let listener: ((state: GameState) => void) | null = null
  let rematchListener: ((info: RematchInfo) => void) | null = null
  return {
    controller: null as null | { applyHumanAction?: (action: Record<string, unknown>) => boolean },
    emit(state: GameState) { listener?.(state) },
    emitRematch(info: RematchInfo) { rematchListener?.(info) },
    getEffectiveGravity: vi.fn(() => gravity),
    getState: () => initial,
    isFiring: false,
    invalidatePendingCommands: vi.fn(),
    initialize: async () => undefined,
    onStateChange(next: (state: GameState) => void) {
      if (seams.setupFailureStage === 'subscription') throw seams.setupFailure
      listener = next
      return () => { seams.unsubscribes += 1; listener = null }
    },
    onRematch(next: (info: RematchInfo) => void) {
      rematchListener = next
      return () => { if (rematchListener === next) rematchListener = null }
    },
    sendAction(action: Record<string, unknown>) {
      seams.forwardedActions.push(action)
      onSendAction?.(action)
      if (this.controller?.applyHumanAction) this.controller.applyHumanAction(action)
      else (this.controller as { applyAction?: (value: Record<string, unknown>) => boolean } | null)
        ?.applyAction?.(action)
    },
    start: vi.fn(() => {
      if (seams.setupFailureStage === 'start') throw seams.setupFailure
    }),
    stop: vi.fn(),
  }
}

function mountDom(): void {
  document.body.innerHTML = `
    <div id="app">
      <div id="stage"><canvas id="game"></canvas><div id="game-overlay"></div><div id="battle-rail"></div></div>
      <div id="hud"></div>
      <div id="modal-layer"></div>
    </div>
    <div id="lobby"></div>
    <div id="portrait-warn" hidden>
      <button id="portrait-launch" type="button">Enter fullscreen landscape</button>
      <p id="portrait-warn-status"></p>
    </div>`
}

function expectBattleSurface(): void {
  const battle = document.querySelector<HTMLElement>('#app')!
  const pregame = document.querySelector<HTMLElement>('#lobby')!
  expect(battle.hidden).toBe(false)
  expect(battle.inert).toBe(false)
  expect(pregame.hidden).toBe(true)
}

function expectPregameSurface(): void {
  const battle = document.querySelector<HTMLElement>('#app')!
  const pregame = document.querySelector<HTMLElement>('#lobby')!
  expect(battle.hidden).toBe(true)
  expect(battle.inert).toBe(true)
  expect(pregame.hidden).toBe(false)
  expect(pregame.inert).toBe(false)
  expect(pregame.hasAttribute('aria-busy')).toBe(false)
}

async function localBotPreparationFixture(options: {
  restockSucceeds: boolean
  fallbackUsable?: boolean
}) {
  const { GameEngine } = await vi.importActual<typeof import('@shared/engine/GameEngine')>(
    '@shared/engine/GameEngine',
  )
  const engine = new GameEngine({
    maxPlayers: 2,
    seed: 0x5eed1234,
    armsLevel: 1,
    players: [
      { name: 'Ranger', color: '#e8554d' },
      { name: 'CPU 1', color: '#3f78b8', ai: 'hard' },
    ],
  })
  const state = engine.getState()
  const human = state.tanks[0]
  const bot = state.tanks[1]
  if (!human || !bot) throw new Error('Expected local CPU fixture tanks')
  state.activePlayerId = bot.id
  state.turn = 1
  human.health = 100
  for (const slot of Object.values(bot.inventory)) {
    if (!slot.unlimited) slot.count = 0
  }
  if (options.fallbackUsable === false) {
    bot.inventory.baby_missile.unlimited = false
    bot.inventory.baby_missile.count = 0
  }
  bot.credits = 20_000

  const client = fakeClient(state, 0.15, (action) => {
    if (action.type === 'buy' && action.weapon === 'nuke' && !options.restockSucceeds) return
    engine.applyAction(action as unknown as PlayerAction)
  })
  return { client, engine, state, bot }
}

async function realDefaultArmsBotFixture() {
  const { GameEngine } = await vi.importActual<typeof import('@shared/engine/GameEngine')>(
    '@shared/engine/GameEngine',
  )
  const { HotSeatClient } = await vi.importActual<typeof import('./client/HotSeatClient')>(
    './client/HotSeatClient',
  )
  const engine = new GameEngine({
    maxPlayers: 2,
    seed: 0x5eed1234,
    players: [
      { name: 'Ranger', color: '#e8554d' },
      { name: 'CPU 1', color: '#3f78b8', ai: 'hard' },
    ],
  })
  const state = engine.getState()
  const human = state.tanks[0]
  const bot = state.tanks[1]
  if (!human || !bot) throw new Error('Expected real local CPU fixture tanks')
  state.activePlayerId = bot.id
  state.turn = 1
  human.health = 100
  for (const slot of Object.values(bot.inventory)) {
    if (!slot.unlimited) slot.count = 0
  }
  bot.credits = 20_000
  return { client: new HotSeatClient(engine), engine, state, bot }
}

function tickEngineToRest(engine: { getState(): GameState; tick(): void }): void {
  let ticks = 0
  while (['FIRING', 'RESOLVING'].includes(engine.getState().phase) && ticks < 100_000) {
    engine.tick()
    ticks += 1
  }
  expect(ticks).toBeLessThan(100_000)
}

describe('production hot-seat progression composition', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  beforeEach(() => {
    vi.resetModules()
    seams.clients.length = 0
    seams.verifiedControllers.length = 0
    seams.verifiedControllerSeeds.length = 0
    seams.verifiedControllerPolicies.length = 0
    seams.verifiedControllerTuples.length = 0
    seams.hotSeatConstructorArgs.length = 0
    seams.networkConstructorArgs.length = 0
    seams.gameEngineArgs.length = 0
    seams.onLobbyReady = null
    seams.onQuit = null
    seams.onRestart = null
    seams.onVerifiedRetry = null
    seams.onVerifiedChallengeRetry = null
    seams.onVerifiedContinueCasual = null
    seams.onVerifiedReturnToBattery = null
    seams.onVerifiedNextOrder = null
    seams.onBuy = null
    seams.onNextRound = null
    seams.onTouchPower = null
    seams.onWeaponSelect = null
    seams.inputAction = null
    seams.inputSetWeapons.length = 0
    seams.rawInputStepAngle = null
    seams.inputPowerCaps.length = 0
    seams.useActualGameEngine = false
    seams.useActualInputHandler = false
    seams.useActualAiPlan = false
    seams.useActualOrientationGate = false
    seams.rendererEvents = null
    seams.rendererPrimedStates.length = 0
    seams.aimGuideUpdates.length = 0
    seams.rendererConstructed = 0
    seams.setupFailureStage = null
    seams.setupFailure = null
    seams.setupFailureBeforeThrow = null
    seams.rendererResets = 0
    seams.inputDetaches = 0
    seams.unsubscribes = 0
    seams.rendererAnimating = false
    seams.terminalImpactNotifies = 0
    seams.recorded.length = 0
    seams.recordedVerifiedFires.length = 0
    seams.completedVerified = 0
    seams.completedChallenges = 0
    seams.challengeOptions.length = 0
    seams.challengeHud.length = 0
    seams.coachEligibility.length = 0
    seams.challengeState = { status: 'idle' }
    seams.challengeReportReadiness.length = 0
    seams.retriedVerified = 0
    seams.retriedChallenges = 0
    seams.continuedVerified = 0
    seams.returnedVerified = 0
    seams.verifiedDeployment = { status: 'idle' }
    seams.progressionReceipts.length = 0
    seams.verifiedProgressionReceipts.length = 0
    seams.verifiedHudStates.length = 0
    seams.quickOperations.length = 0
    seams.publicSeedChallenges.length = 0
    seams.verifiedPresentationEvents.length = 0
    seams.hudUpdates.length = 0
    seams.pageRecoveryStates.length = 0
    seams.pageRecoveryProjectionOrder.length = 0
    seams.hudFrames.length = 0
    seams.rendererFrames.length = 0
    seams.forwardedActions.length = 0
    seams.aiPlan = null
    seams.flashMessages.length = 0
    seams.firstSalvoBriefingOpen = false
    seams.hudImpactCues.length = 0
    seams.rendererImpactCue = null
    seams.fieldOrderHudStates.length = 0
    seams.practiceFieldOrderHudStates.length = 0
    seams.liveMatchDiagnosticsProviders.length = 0
    seams.liveMatchDiagnosticsSettings.length = 0
    seams.anonymousHandoffs = 0
    seams.accountSignInShows = 0
    seams.lobbyShows = 0
    seams.lobbyHides = 0
    seams.leaveBattleConsole = () => undefined
    seams.lobbyShowOptions.length = 0
    seams.lobbyRecovery = null
    seams.lobbyLaunchFailures.length = 0
    seams.launchFocusSnapshot = { key: 'initiating-control' }
    seams.restoredLaunchFocus.length = 0
    seams.hudDestroys = 0
    seams.accountRevalidations = 0
    seams.revalidateAccountIdentity = () => Promise.resolve(true)
    seams.accountAnonymous = false
    seams.accountAuthenticated = false
    seams.onAccountAuthenticationChange = null
    seams.onProgressionSignIn = null
    seams.record = () => Promise.resolve({
      prior: { progressionVersion: 1 as const, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500 },
      current: { progressionVersion: 1 as const, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500 },
    })
    seams.completeVerified = () => Promise.resolve(verifiedReceipt)
    clearSession()
    window.history.replaceState({}, '', '/')
    mountDom()
  })

  it('synchronizes the local weapon cursor only after authoritative selection acceptance', async () => {
    const listeners = vi.spyOn(window, 'addEventListener')
    onTestFinished(() => {
      for (const [type, listener, options] of listeners.mock.calls) window.removeEventListener(type, listener, options)
      listeners.mockRestore()
    })
    const state = liveVerifiedState()
    state.tanks[0]!.selectedWeapon = 'shield'
    const client = fakeClient(state, 0.15, (action) => {
      if (action.type === 'select_weapon' && action.weapon === 'napalm') {
        state.tanks[0]!.selectedWeapon = 'napalm'
      }
    })
    seams.clients.push(client)
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [] })
    seams.inputSetWeapons.length = 0

    seams.onWeaponSelect!('missile')
    expect(seams.forwardedActions.at(-1)).toEqual({ type: 'select_weapon', weapon: 'missile' })
    expect(state.tanks[0]!.selectedWeapon).toBe('shield')
    expect(seams.inputSetWeapons).toEqual([])

    seams.onWeaponSelect!('napalm')
    expect(seams.forwardedActions.at(-1)).toEqual({ type: 'select_weapon', weapon: 'napalm' })
    expect(state.tanks[0]!.selectedWeapon).toBe('napalm')
    expect(seams.inputSetWeapons).toEqual(['napalm'])
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    await Promise.resolve()
  })

  it('reports authoritative weapon rejection and acceptance through the InputHandler callback', async () => {
    const listeners = vi.spyOn(window, 'addEventListener')
    onTestFinished(() => {
      for (const [type, listener, options] of listeners.mock.calls) window.removeEventListener(type, listener, options)
      listeners.mockRestore()
    })
    const state = liveVerifiedState()
    state.tanks[0]!.selectedWeapon = 'shield'
    const client = fakeClient(state, 0.15, (action) => {
      if (action.type === 'select_weapon' && action.weapon === 'napalm') {
        state.tanks[0]!.selectedWeapon = 'napalm'
      }
    })
    seams.clients.push(client)
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [] })

    expect(seams.inputAction!({ type: 'select_weapon', weapon: 'missile' })).toBe(false)
    expect(seams.forwardedActions.at(-1)).toEqual({ type: 'select_weapon', weapon: 'missile' })
    expect(state.tanks[0]!.selectedWeapon).toBe('shield')

    expect(seams.inputAction!({ type: 'select_weapon', weapon: 'napalm' })).toBe(true)
    expect(seams.forwardedActions.at(-1)).toEqual({ type: 'select_weapon', weapon: 'napalm' })
    expect(state.tanks[0]!.selectedWeapon).toBe('napalm')
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    await Promise.resolve()
  })

  it('retains one match owner across persisted-page cycles and blocks input until recovery settles', async () => {
    const state = liveVerifiedState()
    let finishRestore!: (ready: boolean) => void
    const restore = new Promise<boolean>((resolve) => { finishRestore = resolve })
    const client = Object.assign(fakeClient(state), {
      suspendForPageCache: vi.fn(),
      recoverAfterPageRestore: vi.fn(() => restore),
      setFastForward: vi.fn(),
    })
    seams.clients.push(client)
    seams.useActualInputHandler = true
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [] })
    if (!seams.inputAction) throw new Error('Expected input wiring')

    seams.inputAction({ type: 'fire' })
    expect(seams.forwardedActions).toHaveLength(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    seams.pageRecoveryProjectionOrder.length = 0
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    expect(seams.pageRecoveryProjectionOrder.slice(0, 2)).toEqual([
      'recovery:pending',
      'update:blocked',
    ])
    seams.inputAction({ type: 'fire' })
    seams.onBuy?.({ weapon: 'missile' })
    seams.onNextRound?.()
    seams.rawInputStepAngle?.(1)
    seams.rawInputStepAngle?.(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    seams.inputAction({ type: 'fire' })

    expect(client.suspendForPageCache).toHaveBeenCalledOnce()
    expect(client.recoverAfterPageRestore).toHaveBeenCalledOnce()
    expect(seams.forwardedActions).toHaveLength(1)
    expect(client.stop).not.toHaveBeenCalled()
    expect(seams.inputDetaches).toBe(0)
    expect(seams.unsubscribes).toBe(0)
    expect(seams.rendererResets).toBe(0)
    expect(seams.hudDestroys).toBe(0)
    expect(client.setFastForward).toHaveBeenCalledTimes(2)
    expect(client.setFastForward).toHaveBeenNthCalledWith(1, true)
    expect(client.setFastForward).toHaveBeenNthCalledWith(2, false)
    expect(seams.hudUpdates.at(-1)?.[2]).toBe(false)
    expect(seams.pageRecoveryStates.at(-1)).toBe('pending')

    finishRestore(true)
    await restore
    await Promise.resolve()
    seams.inputAction({ type: 'fire' })
    seams.rawInputStepAngle?.(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    expect(seams.forwardedActions).toHaveLength(3)
    expect(seams.forwardedActions.filter((action) => action.type === 'set_angle')).toEqual([
      { type: 'set_angle', angle: 46 },
    ])
    expect(client.setFastForward).toHaveBeenLastCalledWith(true)
    expect(seams.pageRecoveryStates.at(-1)).toBeNull()
    expect(seams.pageRecoveryProjectionOrder.slice(-2)).toEqual([
      'update:enabled',
      'recovery:null',
    ])

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await Promise.resolve()
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
    expect(seams.hudDestroys).toBe(1)
  })

  it('blocks verified deployment completion retry while account recovery is pending or failed', async () => {
    const account = deferred<boolean>()
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state)
    const client = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(client)
    seams.verifiedDeployment = {
      status: 'retryable', descriptor: verifiedDescriptor, transcript: [{ angle: 45, power: 50 }],
      deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: false, canComplete: true },
    }
    seams.revalidateAccountIdentity = () => {
      seams.accountRevalidations += 1
      return account.promise
    }
    await import('./main')
    await seams.onLobbyReady!(verifiedConfig([{ angle: 45, power: 50 }]))
    if (!seams.onVerifiedRetry) throw new Error('Expected verified retry wiring')

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    seams.onVerifiedRetry()
    expect(seams.retriedVerified).toBe(0)

    account.resolve(false)
    await account.promise
    await Promise.resolve()
    seams.onVerifiedRetry()
    expect(seams.retriedVerified).toBe(0)
    expect(seams.pageRecoveryStates.at(-1)).toBe('failed')
  })

  it('allows one same-account challenge completion retry only after account recovery succeeds', async () => {
    const account = deferred<boolean>()
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null })
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'retryable', descriptor, transcript: [{ angle: 32, power: 100 }] }
    seams.clients.push(client)
    seams.revalidateAccountIdentity = () => {
      seams.accountRevalidations += 1
      return account.promise
    }
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [], verifiedChallenge: { descriptor, transcript: [] } })
    if (!seams.onVerifiedChallengeRetry) throw new Error('Expected challenge retry wiring')

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    seams.onVerifiedChallengeRetry()
    expect(seams.retriedChallenges).toBe(0)

    account.resolve(true)
    await account.promise
    await Promise.resolve()
    await Promise.resolve()
    seams.onVerifiedChallengeRetry()
    expect(seams.retriedChallenges).toBe(1)
  })

  it('keeps a verified page frozen when authoritative account revalidation fails', async () => {
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null })
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [] }
    seams.revalidateAccountIdentity = () => Promise.resolve(false)
    seams.clients.push(client)
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [], verifiedChallenge: { descriptor, transcript: [] } })
    if (!seams.inputAction) throw new Error('Expected input wiring')

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await Promise.resolve()
    await Promise.resolve()
    seams.inputAction({ type: 'fire' })

    expect(seams.accountRevalidations).toBeGreaterThan(0)
    expect(seams.forwardedActions).toEqual([])
    expect(seams.completedChallenges).toBe(0)
    expect(seams.hudDestroys).toBe(0)

    seams.onQuit?.()
    await Promise.resolve()
    await Promise.resolve()
    expect(seams.pageRecoveryStates.at(-1)).toBeNull()
  })

  it('pauses CQ1 payoff frames during restore and resumes one same-account pending report', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null as null | Record<string, unknown> })
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [{ angle: 32, power: 100 }] }
    seams.rendererAnimating = true
    seams.clients.push(client)
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [], verifiedChallenge: { descriptor, transcript: [] } })

    client.terminalResult = { terminal: 'objective_cleared', humanSalvos: 1 }
    client.emit(state)
    await Promise.resolve()
    expect(seams.completedChallenges).toBe(1)
    expect(seams.challengeReportReadiness.at(-1)).toBe(false)
    const rendersBeforeHide = seams.rendererFrames.length

    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    seams.rendererAnimating = false
    frames.shift()?.(0)
    expect(seams.rendererFrames).toHaveLength(rendersBeforeHide)
    expect(seams.challengeReportReadiness.at(-1)).toBe(false)

    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await Promise.resolve()
    await Promise.resolve()
    frames.shift()?.(16)

    expect(seams.accountRevalidations).toBeGreaterThan(0)
    expect(seams.completedChallenges).toBe(1)
    expect(seams.challengeReportReadiness.at(-1)).toBe(true)
  })

  it('uses retained challenge execution and completes its objective once before ordinary game over', async () => {
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null as null | Record<string, unknown> })
    seams.clients.push(client)
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [{ angle: 32, power: 100 }] }
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [{ angle: 32, power: 100 }] } })
    expect(seams.completedChallenges).toBe(0)
    client.terminalResult = { terminal: 'objective_cleared', humanSalvos: 1 }
    client.emit(state); client.emit(state)
    await Promise.resolve()
    expect(seams.challengeOptions).toHaveLength(1)
    expect(seams.hotSeatConstructorArgs).toHaveLength(0)
    expect(seams.completedChallenges).toBe(1)
    expect(seams.completedVerified).toBe(0)
    expect(seams.recorded).toHaveLength(0)
    expect(seams.terminalReplayModes.at(-1)).toBeNull()
    expect(seams.publicSeedChallenges.at(-1)).toBeNull()
    expect(seams.challengeHud.at(-1)).toMatchObject({ result: { terminal: 'objective_cleared' } })
    expect(state.phase).toBe('PLAYER_TURN')
  })

  it('submits a live CQ1 result immediately but waits for renderer payoff completion before opening its report', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null as null | Record<string, unknown> })
    seams.clients.push(client)
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [{ angle: 32, power: 100 }] }
    seams.rendererAnimating = true
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [{ angle: 32, power: 100 }] } })

    client.terminalResult = { terminal: 'objective_cleared', humanSalvos: 1 }
    client.emit(state)
    await Promise.resolve()
    expect(seams.completedChallenges).toBe(1)
    expect(seams.challengeReportReadiness.at(-1)).toBe(false)
    expect(seams.hudUpdates.at(-1)?.[2]).toBe(false)
    expect(frames).toHaveLength(1)

    seams.rendererAnimating = false
    frames.shift()?.(0)
    expect(seams.challengeReportReadiness.at(-1)).toBe(true)
  })

  it('releases a CQ1 report after the finite renderer-payoff safety ceiling', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null as null | Record<string, unknown> })
    seams.clients.push(client)
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [{ angle: 32, power: 100 }] }
    seams.rendererAnimating = true
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [{ angle: 32, power: 100 }] } })

    client.terminalResult = { terminal: 'objective_cleared', humanSalvos: 1 }
    client.emit(state)
    await Promise.resolve()
    expect(seams.challengeReportReadiness.at(-1)).toBe(false)

    for (let frame = 0; frame < 82; frame += 1) {
      const callback = frames.shift()
      expect(callback).toBeDefined()
      callback?.(frame)
    }
    expect(frames).toHaveLength(0)
    expect(seams.challengeReportReadiness.at(-1)).toBe(true)
  })

  it('uses exactly one presentation frame as the no-impact fallback for a live CQ1 result', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null as null | Record<string, unknown> })
    seams.clients.push(client)
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [{ angle: 32, power: 100 }] }
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [{ angle: 32, power: 100 }] } })

    client.terminalResult = { terminal: 'objective_cleared', humanSalvos: 1 }
    client.emit(state)
    await Promise.resolve()
    expect(seams.completedChallenges).toBe(1)
    expect(seams.challengeReportReadiness.at(-1)).toBe(false)
    expect(frames).toHaveLength(1)

    frames.shift()?.(0)
    expect(seams.challengeReportReadiness.at(-1)).toBe(true)
    expect(frames).toHaveLength(0)
  })

  it('drops a queued CQ1 payoff frame after its match generation retires', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null as null | Record<string, unknown> })
    seams.clients.push(client)
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [{ angle: 32, power: 100 }] }
    seams.rendererAnimating = true
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [{ angle: 32, power: 100 }] } })

    client.terminalResult = { terminal: 'objective_cleared', humanSalvos: 1 }
    client.emit(state)
    await Promise.resolve()
    expect(frames).toHaveLength(1)
    const renderedBeforeRetirement = seams.rendererFrames.length

    seams.onQuit!()
    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    const readinessUpdatesAfterRetirement = seams.challengeReportReadiness.length
    frames.shift()?.(0)
    expect(seams.rendererFrames).toHaveLength(renderedBeforeRetirement)
    expect(seams.challengeReportReadiness).toHaveLength(readinessUpdatesAfterRetirement)
  })

  it('presents a restored CQ1 receipt without replaying its payoff or issuing a new completion request', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), {
      terminalResult: { terminal: 'objective_cleared', humanSalvos: 1 },
    })
    seams.clients.push(client)
    const descriptor = { accountId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222', expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'completed', descriptor, receipt: { disposition: 'awarded' } }
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [{ angle: 32, power: 100 }] } })

    expect(seams.rendererPrimedStates).toEqual([state])
    expect(seams.completedChallenges).toBe(0)
    expect(seams.challengeReportReadiness.at(-1)).toBe(true)
    expect(frames).toHaveLength(0)
  })

  it.each(['restart', 'account-change', 'return'] as const)('returns a challenge to preparation on %s without reusing admission', async (event) => {
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null })
    seams.clients.push(client)
    const descriptor = { expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [] }
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [] } })
    expectBattleSurface()
    client.emit(state)
    expect(seams.coachEligibility).toHaveLength(0)
    const priorShows = seams.lobbyShows
    if (event === 'restart') seams.onRestart!()
    else if (event === 'return') seams.onVerifiedChallengeReturn!()
    else seams.onAccountAuthenticationChange!(true)
    await vi.waitFor(() => expect(seams.lobbyShows).toBe(priorShows + 1))
    expect(client.stop).toHaveBeenCalledOnce()
    expect(seams.challengeOptions).toHaveLength(1)
    expect(seams.completedChallenges).toBe(0)
    expect(seams.recorded).toHaveLength(0)
    expect(seams.lobbyShowOptions.at(-1)).toEqual({ focusVerifiedChallenge: true })
    expectPregameSurface()
  })

  it('freezes challenge input when its admission expires while the battlefield stays open', async () => {
    const state = liveVerifiedState()
    const client = Object.assign(fakeClient(state), { terminalResult: null })
    seams.clients.push(client)
    const descriptor = { expiresAt: '2099-01-01T00:00:00Z', limits: { power: { max: 100 } } }
    seams.challengeState = { status: 'active', descriptor, transcript: [] }
    await import('./main')
    await seams.onLobbyReady!({ mode: 'hotseat', players: [{ name: 'Ranger' }, { name: 'CPU', ai: 'hard' }],
      settings: { seed: 42 }, verifiedChallenge: { descriptor, transcript: [] } })
    client.emit(state)
    seams.inputAction!({ type: 'set_angle', angle: 32 })
    expect(seams.forwardedActions).toContainEqual({ type: 'set_angle', angle: 32 })
    seams.forwardedActions.length = 0
    descriptor.expiresAt = '2000-01-01T00:00:00Z'
    seams.inputAction!({ type: 'fire' })
    expect(seams.forwardedActions).toHaveLength(0)
    expect(seams.completedChallenges).toBe(0)
  })

  it('fires the planned weapon only after local preparation creates usable ammo — AC-068', async () => {
    const { client, engine, state, bot } = await localBotPreparationFixture({ restockSucceeds: true })
    const startingTurn = state.turn
    seams.aiPlan = { weapon: 'nuke', buy: 'nuke', angle: 120, power: 70 }
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [{ name: 'Ranger' }, { name: 'CPU 1', ai: 'hard' }],
      settings: { seed: 0x5eed1234, armsLevel: 1 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    vi.useFakeTimers()
    client.emit(state)
    vi.advanceTimersByTime(600)
    expect(bot.inventory.nuke.count).toBeGreaterThan(0)
    vi.advanceTimersByTime(550)
    expect(state.phase).toBe('FIRING')
    tickEngineToRest(engine)

    expect(state.turn).toBe(startingTurn + 1)
    expect(seams.forwardedActions).toEqual([
      { type: 'buy', weapon: 'nuke' },
      { type: 'select_weapon', weapon: 'nuke' },
      { type: 'set_angle', angle: 120 },
      { type: 'set_power', power: 70 },
      { type: 'fire' },
    ])
    expect(seams.flashMessages).toEqual([])
    vi.useRealTimers()
  })

  it('uses the engine full-tier default for a real omitted-arms CPU restock and turn — AC-067', async () => {
    seams.useActualAiPlan = true
    const { client, engine, state, bot } = await realDefaultArmsBotFixture()
    const startingTurn = state.turn
    const forwarded: PlayerAction[] = []
    const sendAction = client.sendAction.bind(client)
    vi.spyOn(client, 'sendAction').mockImplementation((action) => {
      forwarded.push(action)
      sendAction(action)
    })
    seams.clients.push(client as unknown as Record<string, unknown>)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')

    vi.useFakeTimers()
    await seams.onLobbyReady({
      mode: 'hotseat',
      players: [{ name: 'Ranger' }, { name: 'CPU 1', ai: 'hard' }],
      settings: { seed: 0x5eed1234 },
    })
    await vi.advanceTimersByTimeAsync(600)
    expect(bot.inventory.nuke.count).toBe(1)
    await vi.advanceTimersByTimeAsync(550)
    expect(state.phase).toBe('FIRING')
    client.stop()
    tickEngineToRest(engine)

    expect(state.turn).toBe(startingTurn + 1)
    expect(forwarded).toEqual([
      { type: 'buy', weapon: 'nuke' },
      { type: 'select_weapon', weapon: 'nuke' },
      expect.objectContaining({ type: 'set_angle' }),
      expect.objectContaining({ type: 'set_power' }),
      { type: 'fire' },
    ])
  })

  it('does not run a prepared local attack after in-place state mutation reaches a later turn for the same CPU seat — AC-068', async () => {
    const { client, state } = await localBotPreparationFixture({ restockSucceeds: true })
    seams.aiPlan = { weapon: 'nuke', buy: 'nuke', angle: 120, power: 70 }
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [{ name: 'Ranger' }, { name: 'CPU 1', ai: 'hard' }],
      settings: { seed: 0x5eed1234, armsLevel: 1 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    vi.useFakeTimers()
    client.emit(state)
    vi.advanceTimersByTime(600)
    state.turn += 2
    vi.advanceTimersByTime(550)

    expect(seams.forwardedActions.some((action) => action.type === 'fire')).toBe(false)
    expect(seams.flashMessages).toEqual([])
    vi.useRealTimers()
  })

  it('rechecks prepared ammo immediately before the local attack timer fires — AC-068', async () => {
    const { client, state, bot } = await localBotPreparationFixture({ restockSucceeds: true })
    seams.aiPlan = { weapon: 'nuke', buy: 'nuke', angle: 120, power: 70 }
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [{ name: 'Ranger' }, { name: 'CPU 1', ai: 'hard' }],
      settings: { seed: 0x5eed1234, armsLevel: 1 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    vi.useFakeTimers()
    client.emit(state)
    vi.advanceTimersByTime(600)
    bot.inventory.nuke.count = 0
    vi.advanceTimersByTime(550)

    expect(state.phase).toBe('PLAYER_TURN')
    expect(seams.forwardedActions.some((action) => action.type === 'fire')).toBe(false)
    expect(seams.flashMessages).toEqual(['CPU has no usable ammunition — reload to continue.'])
    vi.useRealTimers()
  })

  it('falls back visibly and advances after local preparation leaves planned ammo unusable — AC-065/068', async () => {
    const { client, engine, state, bot } = await localBotPreparationFixture({ restockSucceeds: false })
    const startingTurn = state.turn
    seams.aiPlan = { weapon: 'nuke', buy: 'nuke', angle: 120, power: 70 }
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [{ name: 'Ranger' }, { name: 'CPU 1', ai: 'hard' }],
      settings: { seed: 0x5eed1234, armsLevel: 1 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    vi.useFakeTimers()
    client.emit(state)
    vi.advanceTimersByTime(600)
    expect(bot.inventory.nuke.count).toBe(0)
    vi.advanceTimersByTime(550)
    expect(state.phase).toBe('FIRING')
    tickEngineToRest(engine)

    expect(state.turn).toBe(startingTurn + 1)
    expect(seams.forwardedActions).toEqual([
      { type: 'buy', weapon: 'nuke' },
      { type: 'select_weapon', weapon: 'baby_missile' },
      { type: 'set_angle', angle: 120 },
      { type: 'set_power', power: 70 },
      { type: 'fire' },
    ])
    expect(seams.flashMessages).toEqual(['CPU restock failed — using Baby Missile.'])
    vi.useRealTimers()
  })

  it('stops visibly without attacking when local preparation and fallback ammo are both unusable — AC-068', async () => {
    const { client, state } = await localBotPreparationFixture({
      restockSucceeds: false,
      fallbackUsable: false,
    })
    const startingTurn = state.turn
    seams.aiPlan = { weapon: 'nuke', buy: 'nuke', angle: 120, power: 70 }
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [{ name: 'Ranger' }, { name: 'CPU 1', ai: 'hard' }],
      settings: { seed: 0x5eed1234, armsLevel: 1 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    vi.useFakeTimers()
    client.emit(state)
    vi.advanceTimersByTime(1_150)

    expect(state.turn).toBe(startingTurn)
    expect(state.phase).toBe('PLAYER_TURN')
    expect(seams.forwardedActions).toEqual([{ type: 'buy', weapon: 'nuke' }])
    expect(seams.flashMessages).toEqual(['CPU has no usable ammunition — reload to continue.'])
    vi.useRealTimers()
  })

  it('forwards the active client gravity to the aim guide for local, network, and verified entry paths', async () => {
    const stateAtD09Boundary = liveVerifiedState()
    Object.assign(stateAtD09Boundary, { round: 2, turn: 6 })
    const local = fakeClient(stateAtD09Boundary, 0.15)
    const network = fakeClient(stateAtD09Boundary, 0.15)
    const verifiedState = liveVerifiedState()
    const verified = fakeClient(verifiedState, 0.15)
    const controller = fakeVerifiedController(verifiedState)
    seams.clients.push(local, network)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')

    seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      settings: { seed: 42, gravity: 0.15, rounds: 3, suddenDeathTurn: 2 },
    })
    await vi.waitFor(() => expect(local.start).toHaveBeenCalledOnce())
    local.emit(stateAtD09Boundary)
    expect(local.getEffectiveGravity).toHaveBeenCalled()
    expect(seams.aimGuideUpdates.at(-1)).toEqual({ visible: true, gravity: 0.15 })

    seams.onLobbyReady({
      mode: 'network',
      roomId: 'gravity-room',
      playerId: 'p1',
      players: [],
      playerNames: [],
      settings: { seed: 42, gravity: 0.15, rounds: 3, suddenDeathTurn: 2 },
    })
    await vi.waitFor(() => expect(network.start).toHaveBeenCalledOnce())
    network.emit(stateAtD09Boundary)
    expect(network.getEffectiveGravity).toHaveBeenCalled()
    expect(seams.aimGuideUpdates.at(-1)).toEqual({ visible: true, gravity: 0.15 })

    seams.verifiedControllers.push(controller)
    seams.clients.push(verified)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [],
      deadline: { remainingMs: 120_000, warning: 'five-minutes', acceptsInput: true, canComplete: true },
    }
    seams.onLobbyReady(verifiedConfig())
    await vi.waitFor(() => expect(verified.start).toHaveBeenCalledOnce())
    verified.emit(verifiedState)
    expect(verified.getEffectiveGravity).toHaveBeenCalled()
    expect(seams.aimGuideUpdates.at(-1)).toEqual({ visible: true, gravity: 0.15 })
  })

  it('stops an unadopted network candidate when initialization rejects after acquiring a resource', async () => {
    let rejectInitialization!: (reason: unknown) => void
    let activeResources = 0
    const candidate = fakeClient(gameState())
    candidate.initialize = vi.fn(() => {
      activeResources += 1
      return new Promise<undefined>((_resolve, reject) => { rejectInitialization = reject })
    })
    candidate.stop = vi.fn(() => { activeResources -= 1 })
    seams.clients.push(candidate)
    const { createClient } = await import('./main')
    const failure = new Error('initial channel setup failed')
    const pending = createClient({ mode: 'network', roomId: 'candidate', playerId: 'p1', players: [], playerNames: [] })
    const rejection = expect(pending).rejects.toBe(failure)
    await vi.waitFor(() => expect(candidate.initialize).toHaveBeenCalledOnce())
    expect(activeResources).toBe(1)
    rejectInitialization(failure)
    await rejection

    expect(candidate.stop).toHaveBeenCalledOnce()
    expect(activeResources).toBe(0)
    expect(candidate.start).not.toHaveBeenCalled()
    expect(seams.rendererConstructed).toBe(0)
    expect(seams.inputAction).toBeNull()
  })

  it('keeps preparation visible and busy until deferred acquisition commits the battle surface', async () => {
    let resolveInitialization!: () => void
    const candidate = fakeClient(gameState())
    candidate.initialize = vi.fn(() => new Promise<undefined>((resolve) => {
      resolveInitialization = () => resolve(undefined)
    }))
    seams.clients.push(candidate)

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    const launch = seams.onLobbyReady({
      mode: 'network', roomId: 'deferred', playerId: 'p1', players: [], playerNames: [],
    })
    await vi.waitFor(() => expect(candidate.initialize).toHaveBeenCalledOnce())

    const battle = document.querySelector<HTMLElement>('#app')!
    const pregame = document.querySelector<HTMLElement>('#lobby')!
    expect(pregame.hidden).toBe(false)
    expect(pregame.inert).toBe(true)
    expect(pregame.getAttribute('aria-busy')).toBe('true')
    expect(battle.hidden).toBe(true)
    expect(battle.inert).toBe(true)

    resolveInitialization()
    await launch

    expect(candidate.start).toHaveBeenCalledOnce()
    expectBattleSurface()
    expect(seams.lobbyHides).toBe(1)
  })

  it('keeps the portrait gate out of pregame and applies it through launching and battle only', async () => {
    let resolveInitialization!: () => void
    let syncOrientation!: () => void
    const candidate = fakeClient(gameState())
    candidate.initialize = vi.fn(() => new Promise<undefined>((resolve) => {
      resolveInitialization = () => resolve(undefined)
    }))
    seams.clients.push(candidate)
    seams.useActualOrientationGate = true
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      media: '(orientation: portrait) and (max-width: 480px)',
      onchange: null,
      addEventListener: vi.fn((_event: string, listener: () => void) => { syncOrientation = listener }),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    })))

    await import('./main')
    if (!seams.onLobbyReady || !seams.onQuit) throw new Error('Expected lifecycle wiring')
    const gate = document.querySelector<HTMLElement>('#portrait-warn')!
    expect(gate.hidden).toBe(true)

    const launch = seams.onLobbyReady({
      mode: 'network', roomId: 'portrait', playerId: 'p1', players: [], playerNames: [],
    })
    await vi.waitFor(() => expect(candidate.initialize).toHaveBeenCalledOnce())
    syncOrientation()
    await vi.waitFor(() => expect(gate.hidden).toBe(false))
    expect(document.querySelector<HTMLElement>('#lobby')!.getAttribute('aria-busy')).toBe('true')

    resolveInitialization()
    await launch
    syncOrientation()
    await vi.waitFor(() => expect(gate.hidden).toBe(false))
    expect(document.querySelector<HTMLElement>('#app')!.inert).toBe(true)

    seams.onQuit()
    await vi.waitFor(() => expect(candidate.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(document.querySelector<HTMLElement>('#lobby')!.inert).toBe(false))
    syncOrientation()
    await vi.waitFor(() => expect(gate.hidden).toBe(true))
    expectPregameSurface()
  })

  it('cleans a rejected old factory candidate without disturbing a newer Lobby match', async () => {
    let rejectInitialization!: (reason: unknown) => void
    let oldResources = 0
    const older = fakeClient(gameState())
    older.initialize = vi.fn(() => {
      oldResources += 1
      return new Promise<undefined>((_resolve, reject) => { rejectInitialization = reject })
    })
    older.stop = vi.fn(() => { oldResources -= 1 })
    const newer = fakeClient(gameState())
    seams.clients.push(older, newer)
    const { createClient } = await import('./main')
    const failure = new Error('old candidate initialization failed')
    const pending = createClient({ mode: 'network', roomId: 'old', playerId: 'p1', players: [], playerNames: [] })
    const rejection = expect(pending).rejects.toBe(failure)
    await vi.waitFor(() => expect(older.initialize).toHaveBeenCalledOnce())
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'network', roomId: 'new', playerId: 'p2', players: [], playerNames: [] })
    await vi.waitFor(() => expect(newer.start).toHaveBeenCalledOnce())
    const activeInput = seams.inputAction
    const activeRenderer = seams.rendererEvents
    const lobbyShows = seams.lobbyShows
    const lobbyHides = seams.lobbyHides
    const hudUpdates = seams.hudUpdates.length
    rejectInitialization(failure)
    await rejection

    expect(older.stop).toHaveBeenCalledOnce()
    expect(oldResources).toBe(0)
    expect(older.start).not.toHaveBeenCalled()
    expect(newer.stop).not.toHaveBeenCalled()
    expect(seams.inputAction).toBe(activeInput)
    expect(seams.rendererEvents).toBe(activeRenderer)
    expect(seams.rendererConstructed).toBe(1)
    expect(seams.rendererResets).toBe(0)
    expect(seams.lobbyShows).toBe(lobbyShows)
    expect(seams.lobbyHides).toBe(lobbyHides)
    newer.emit(gameState())
    expect(seams.hudUpdates.length).toBeGreaterThan(hudUpdates)
  })

  it('shows an actionable Lobby retry for the current network initialization failure', async () => {
    const timedOut = fakeClient(gameState())
    const retryClient = fakeClient(gameState())
    const timeout = new Error('Game recovery timed out. Return to Online and try joining again.')
    timedOut.initialize = vi.fn(async () => { throw timeout })
    seams.clients.push(timedOut, retryClient)

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    const config = {
      mode: 'network', roomId: 'successor-room', roomCode: 'NEXT', playerId: 'player-1',
      players: [{ id: 'player-1', name: 'Ranger', color: '#e8554d' }], playerNames: ['Ranger'],
    }
    writeSession({ roomId: config.roomId, roomCode: config.roomCode, playerId: config.playerId })
    await seams.onLobbyReady(config)

    expect(seams.lobbyRecovery?.message).toBe(timeout.message)
    expect(timedOut.stop).toHaveBeenCalledOnce()
    expect(retryClient.start).not.toHaveBeenCalled()
    expect(seams.lobbyLaunchFailures).toEqual([])
    expect(seams.restoredLaunchFocus).toContain(seams.launchFocusSnapshot)
    expectPregameSurface()

    seams.lobbyRecovery?.retry()
    await vi.waitFor(() => expect(retryClient.start).toHaveBeenCalledOnce())
    expectBattleSurface()
    expect(seams.networkConstructorArgs.at(-1)?.slice(1, 3)).toEqual([
      config.roomId,
      config.playerId,
    ])
    expect(readSession()).toEqual({
      roomId: 'successor-room', roomCode: 'NEXT', playerId: 'player-1',
    })
  })

  it('retires a late asynchronous network start after a newer start owns the match', async () => {
    let finishFirst!: () => void
    let finishSecond!: () => void
    const first = fakeClient(gameState())
    const second = fakeClient(gameState())
    first.initialize = vi.fn(() => new Promise<undefined>((resolve) => {
      finishFirst = () => resolve(undefined)
    }))
    second.initialize = vi.fn(() => new Promise<undefined>((resolve) => {
      finishSecond = () => resolve(undefined)
    }))
    seams.clients.push(first, second)

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'network', roomId: 'first', playerId: 'p1', players: [] })
    await vi.waitFor(() => expect(first.initialize).toHaveBeenCalledOnce())
    seams.onLobbyReady({ mode: 'network', roomId: 'second', playerId: 'p2', players: [] })
    await vi.waitFor(() => expect(second.initialize).toHaveBeenCalledOnce())

    finishSecond()
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    finishFirst()
    await vi.waitFor(() => expect(first.stop).toHaveBeenCalledOnce())

    expect(first.start).not.toHaveBeenCalled()
    expect(second.stop).not.toHaveBeenCalled()
    expect(seams.rendererConstructed).toBe(1)
    expect(seams.lobbyHides).toBe(1)
  })

  it('signals an explicit network Quit once, while replacement teardown does not leave — RL-02/07', async () => {
    const first = { ...fakeClient(liveVerifiedState()), leaveRoom: vi.fn(async () => undefined) }
    const second = { ...fakeClient(liveVerifiedState()), leaveRoom: vi.fn(async () => undefined) }
    seams.clients.push(first, second)
    await import('./main')
    seams.onLobbyReady?.({ mode: 'network', roomId: 'first', playerId: 'p1', players: [] })
    await vi.waitFor(() => expect(first.start).toHaveBeenCalledOnce())
    seams.onLobbyReady?.({ mode: 'network', roomId: 'second', playerId: 'p2', players: [] })
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    expect(first.stop).toHaveBeenCalledOnce()
    expect(first.leaveRoom).not.toHaveBeenCalled()
    seams.onQuit?.()
    await vi.waitFor(() => expect(second.stop).toHaveBeenCalledOnce())
    expect(second.leaveRoom).toHaveBeenCalledOnce()
    expect(second.leaveRoom.mock.invocationCallOrder[0]).toBeLessThan(second.stop.mock.invocationCallOrder[0]!)
  })

  it('writes only the public successor descriptor when a finished network match rematches', async () => {
    const finished = fakeClient(gameState())
    const successor = fakeClient(liveVerifiedState())
    let resolveSuccessorInitialization!: () => void
    successor.initialize = vi.fn(() => new Promise<undefined>((resolve) => {
      resolveSuccessorInitialization = () => resolve(undefined)
    }))
    seams.clients.push(finished, successor)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'network', roomId: 'finished-room', roomCode: 'OLDR', playerId: 'player-1', players: [],
    })
    await vi.waitFor(() => expect(finished.start).toHaveBeenCalledOnce())

    // NetworkClient clears the old GAME_OVER descriptor before it emits its rematch callback.
    writeSession({ roomId: 'finished-room', roomCode: 'OLDR', playerId: 'player-1' })
    clearSession()
    expect(readSession()).toBeNull()

    finished.emitRematch({
      roomId: 'successor-room', code: 'NEXT', seed: 91,
      options: { maxPlayers: 2, maxWind: 6, gravity: 0.15, rounds: 1 },
      players: [
        { id: 'player-1', name: 'Ranger', color: '#e8554d' },
        { id: 'player-2', name: 'Scout', color: '#3f78b8' },
      ],
    })

    // Persist before the successor is initialized: a failed initializer must
    // leave the admitted room available for the Lobby's existing retry path.
    expect(readSession()).toEqual({
      roomId: 'successor-room', roomCode: 'NEXT', playerId: 'player-1',
    })
    await vi.waitFor(() => expect(successor.initialize).toHaveBeenCalledOnce())
    expect(successor.start).not.toHaveBeenCalled()
    resolveSuccessorInitialization()
    await vi.waitFor(() => expect(successor.start).toHaveBeenCalledOnce())
    expect(readSession()).toEqual({
      roomId: 'successor-room', roomCode: 'NEXT', playerId: 'player-1',
    })
    expect(localStorage.getItem('singedterra:session')).not.toContain('token')
  })

  it('does not let a retired match callback replace the newer session descriptor', async () => {
    const older = fakeClient(gameState())
    const newer = fakeClient(liveVerifiedState())
    const staleSuccessor = fakeClient(liveVerifiedState())
    seams.clients.push(older, newer, staleSuccessor)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'network', roomId: 'older-room', roomCode: 'OLD', playerId: 'older-player', players: [] })
    await vi.waitFor(() => expect(older.start).toHaveBeenCalledOnce())
    seams.onLobbyReady({ mode: 'network', roomId: 'newer-room', roomCode: 'LIVE', playerId: 'newer-player', players: [] })
    await vi.waitFor(() => expect(newer.start).toHaveBeenCalledOnce())
    writeSession({ roomId: 'newer-room', roomCode: 'LIVE', playerId: 'newer-player' })

    older.emitRematch({
      roomId: 'stale-successor', code: 'STALE', seed: 92,
      options: { maxPlayers: 2, maxWind: 6, gravity: 0.15, rounds: 1 },
      players: [
        { id: 'older-player', name: 'Ranger', color: '#e8554d' },
        { id: 'player-2', name: 'Scout', color: '#3f78b8' },
      ],
    })
    await Promise.resolve()
    await Promise.resolve()

    expect(newer.stop).not.toHaveBeenCalled()
    expect(staleSuccessor.start).not.toHaveBeenCalled()
    expect(readSession()).toEqual({ roomId: 'newer-room', roomCode: 'LIVE', playerId: 'newer-player' })
  })

  it('keeps each start bound to its own asynchronous teardown generation', async () => {
    const leaveResolvers: Array<() => void> = []
    seams.leaveBattleConsole = () => new Promise<void>((resolve) => {
      leaveResolvers.push(resolve)
    })
    const newer = fakeClient(gameState())
    seams.clients.push(newer)

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'hotseat', players: [], quickOperation: { id: 'older' } })
    seams.onLobbyReady({ mode: 'hotseat', players: [], quickOperation: { id: 'newer' } })
    await vi.waitFor(() => expect(leaveResolvers).toHaveLength(2))

    leaveResolvers[1]!()
    await vi.waitFor(() => expect(newer.start).toHaveBeenCalledOnce())
    leaveResolvers[0]!()
    await new Promise<void>((resolve) => { setTimeout(resolve, 0) })

    expect(seams.lobbyHides).toBe(1)
    expect(seams.quickOperations).toEqual([{ id: 'newer' }])
    expect(seams.rendererConstructed).toBe(1)
    expect(seams.rendererResets).toBe(0)
    expect(newer.stop).not.toHaveBeenCalled()
  })

  it('owns renderer resources only for an active game generation', async () => {
    await import('./main')
    if (!seams.onLobbyReady || !seams.onQuit) throw new Error('Expected lobby wiring')
    expect(seams.rendererConstructed).toBe(0)

    const first = fakeClient(gameState())
    seams.clients.push(first)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(first.start).toHaveBeenCalledOnce())
    expect(seams.rendererConstructed).toBe(1)

    seams.onQuit()
    await vi.waitFor(() => expect(first.stop).toHaveBeenCalledOnce())
    expect(seams.rendererConstructed).toBe(1)

    const second = fakeClient(gameState())
    seams.clients.push(second)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    expect(seams.rendererConstructed).toBe(2)
  })

  it('requests visible lobby focus after an ordinary match quit', async () => {
    await import('./main')
    if (!seams.onLobbyReady || !seams.onQuit) throw new Error('Expected lobby wiring')
    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    seams.onQuit()

    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(seams.lobbyShowOptions.at(-1)).toEqual({ focusLobby: true }))
  })

  it('owns the state subscription before start can synchronously emit its first snapshot', async () => {
    const first = gameState({ winner: 'p2' })
    const client = fakeClient(first)
    client.start.mockImplementation(() => {
      client.emit(first)
      seams.onQuit?.()
    })
    seams.clients.push(client)

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'hotseat', players: [] })

    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    expect(seams.hudFrames[0]).toEqual({
      phase: first.phase,
      winner: first.winner,
      activePlayerId: first.activePlayerId,
      isFiring: false,
    })
    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    expect(seams.unsubscribes).toBe(1)
  })

  it.each([
    { stage: 'renderer', rendererResets: 0, inputDetaches: 0, unsubscribes: 0 },
    { stage: 'renderer-events', rendererResets: 1, inputDetaches: 0, unsubscribes: 0 },
    { stage: 'input-attach', rendererResets: 1, inputDetaches: 1, unsubscribes: 0 },
    { stage: 'subscription', rendererResets: 1, inputDetaches: 1, unsubscribes: 0 },
    { stage: 'start', rendererResets: 1, inputDetaches: 1, unsubscribes: 1 },
  ] as const)('rolls back acquired resources once when $stage aborts setup', async ({
    stage, rendererResets, inputDetaches, unsubscribes,
  }) => {
    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.setupFailureStage = stage
    const setupFailure = new Error(`${stage} setup failed`)
    seams.setupFailure = setupFailure

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    const failure = seams.onLobbyReady({ mode: 'hotseat', players: [] })

    await expect(failure).resolves.toBeUndefined()
    expect(client.stop).toHaveBeenCalledOnce()
    expect(seams.rendererResets).toBe(rendererResets)
    expect(seams.inputDetaches).toBe(inputDetaches)
    expect(seams.unsubscribes).toBe(unsubscribes)
    expect(client.start).toHaveBeenCalledTimes(stage === 'start' ? 1 : 0)
    expect(seams.lobbyRecovery).toBeNull()
    expect(seams.lobbyLaunchFailures).toContain(setupFailure.message)
    expect(seams.restoredLaunchFocus).toContain(seams.launchFocusSnapshot)
    expectPregameSurface()
  })

  it('keeps a post-acquisition network setup failure with the local preparation owner', async () => {
    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.setupFailureStage = 'renderer'
    const setupFailure = new Error('network renderer setup failed')
    seams.setupFailure = setupFailure

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    await seams.onLobbyReady({
      mode: 'network', roomId: 'acquired', playerId: 'p1', players: [], playerNames: [],
    })

    expect(client.stop).toHaveBeenCalledOnce()
    expect(seams.lobbyRecovery).toBeNull()
    expect(seams.lobbyLaunchFailures).toContain(setupFailure.message)
    expect(seams.restoredLaunchFocus).toContain(seams.launchFocusSnapshot)
    expectPregameSurface()
  })

  it('does not let a stale setup failure retire the newer match generation', async () => {
    const older = fakeClient(gameState())
    const newer = fakeClient(gameState({ winner: 'p2' }))
    seams.clients.push(older)
    seams.setupFailureStage = 'renderer-events'
    const setupFailure = new Error('renderer-events setup failed')
    seams.setupFailure = setupFailure

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.setupFailureBeforeThrow = () => {
      seams.setupFailureStage = null
      seams.clients.push(newer)
      void seams.onLobbyReady?.({ mode: 'hotseat', players: [] })
    }
    const staleFailure = seams.onLobbyReady({ mode: 'hotseat', players: [] })

    await expect(staleFailure).resolves.toBeUndefined()
    await vi.waitFor(() => expect(newer.start).toHaveBeenCalledOnce())
    expect(older.stop).toHaveBeenCalledOnce()
    expect(seams.rendererResets).toBe(1)
    expect(newer.stop).not.toHaveBeenCalled()
    expectBattleSurface()
    const frames = seams.hudFrames.length
    newer.emit(gameState({ winner: 'p2' }))
    expect(seams.hudFrames.length).toBeGreaterThan(frames)
  })

  it('keeps WebMCP readings and controls inside ordinary local practice across match replacements', async () => {
    const registered = new Map<string, GameTool>()
    Object.defineProperty(document, 'modelContext', {
      configurable: true,
      value: { async registerTool(tool: GameTool) { registered.set(tool.name, tool) } },
    })
    onTestFinished(() => { Reflect.deleteProperty(document, 'modelContext') })
    const state = liveVerifiedState()
    state.round = 1
    const local = fakeClient(state), rematch = fakeClient(state), manual = fakeClient(state)
    const imported = fakeClient(state), network = fakeClient(state)
    seams.accountAuthenticated = true
    seams.clients.push(local, rematch, manual, imported, network)
    await import('./main')
    const read = () => registered.get('singedterra_state')!.execute({})
    const quickOperation = { id: 'crosswind-range', title: 'Crosswind Range', briefing: 'Practice' }
    const launch = document.createElement('button')
    launch.dataset.localPracticeLaunch = ''
    Object.defineProperty(launch, 'checkVisibility', { value: () => true })
    launch.onclick = () => { void seams.onLobbyReady!({ mode: 'hotseat', players: [], quickOperation }) }
    document.getElementById('lobby')!.append(launch)
    registered.get('singedterra_action')!.execute({ action: 'start_practice' })
    await vi.waitFor(() => expect(read()).toMatchObject({ surface: 'battle', round: 1, actor: 'player' }))
    local.emit(gameState({ winner: 'p1' }))
    expect(seams.recorded).toHaveLength(0)
    seams.onRestart!()
    await vi.waitFor(() => expect(rematch.start).toHaveBeenCalledOnce())
    rematch.emit(gameState({ winner: 'p1' }))
    expect(seams.recorded).toHaveLength(0)

    const restricted = { surface: 'battle', availableActions: [] }
    const verifyRestricted = () => {
      expectBattleSurface()
      expect(read()).toEqual(restricted)
      expect(() => registered.get('singedterra_action')!.execute({ action: 'fire' })).toThrow(/unavailable/i)
    }
    await seams.onLobbyReady!({ mode: 'hotseat', players: [], quickOperation })
    verifyRestricted()
    manual.emit(gameState({ winner: 'p1' }))
    expect(seams.recorded).toHaveLength(1)
    await seams.onLobbyReady!({
      mode: 'hotseat', players: [], quickOperation,
      publicSeedChallenge: { version: 'ST1', tag: 'CW', operationId: 'crosswind-range', seed: 42, origin: 'imported-public-challenge' },
    })
    verifyRestricted()
    await seams.onLobbyReady!({ mode: 'network', players: [], playerNames: [], roomId: 'private-room', playerId: 'p1', quickOperation })
    verifyRestricted()
    seams.verifiedControllers.push(fakeVerifiedController(state))
    seams.clients.push(fakeClient(state))
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [],
      deadline: { remainingMs: 120_000, warning: 'five-minutes', acceptsInput: true, canComplete: true },
    }
    await seams.onLobbyReady!({ ...verifiedConfig(), quickOperation })
    verifyRestricted()
  })

  it('projects Quick Duel operation identity only from the explicitly local launch config', async () => {
    seams.clients.push(fakeClient(liveVerifiedState()), fakeClient(liveVerifiedState()))
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')

    seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      quickOperation: {
        id: 'caldera-run',
        title: 'Caldera Run',
        briefing: 'Lava terrain turns every crater into a positional risk.',
      },
    })
    await vi.waitFor(() => expect(seams.quickOperations).toHaveLength(1))
    seams.onLobbyReady({ mode: 'hotseat', players: [] })

    await vi.waitFor(() => expect(seams.quickOperations).toEqual([
      {
        id: 'caldera-run',
        title: 'Caldera Run',
        briefing: 'Lava terrain turns every crater into a positional risk.',
      },
      null,
    ]))
  })

  it.each([
    ['human win', 'p1', 'achieved'],
    ['CPU win', 'p2', 'missed'],
    ['draw', null, 'missed'],
  ] as const)('reduces the Last Light practice objective from the actual %s terminal state once', async (
    _label,
    winner,
    expectedStatus,
  ) => {
    const opening = liveVerifiedState()
    const client = fakeClient(opening)
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')

    await seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      settings: { seed: 0x1234abcd, rounds: 3, suddenDeathTurn: 12, battlefieldWorld: 'ember-dusk' },
      quickOperation: {
        id: 'last-light-siege',
        title: 'Last Light Siege',
        briefing: 'A best-of-three duel that tightens into sudden death.',
        practiceObjective: { contentVersion: 1, fieldOrderId: 'hold-the-field' },
      },
    })
    const terminal = gameState({ winner })
    terminal.winner = winner
    terminal.tanks[1]!.ai = 'medium'
    client.emit(terminal)
    const resolved = seams.practiceFieldOrderHudStates.at(-1)
    client.emit(terminal)

    expect(resolved).toMatchObject({
      id: 'hold-the-field',
      result: { status: expectedStatus },
    })
    expect(seams.practiceFieldOrderHudStates.at(-1)).toBe(resolved)
    expect(seams.fieldOrderHudStates.filter(Boolean)).toHaveLength(0)
    expect(seams.verifiedHudStates.filter(Boolean)).toHaveLength(0)
  })

  it('credits a P04 opening shot only after accepted fire settles to human totalDamage', async () => {
    const opening = liveVerifiedState()
    opening.tanks[0]!.totalDamage = 0
    const openingX = opening.tanks[0]!.x
    const client = fakeClient(opening, undefined, (action) => {
      if (action.type !== 'fire') return
      opening.tanks[0]!.x = openingX + 16
      opening.phase = 'FIRING'
    })
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected P04 practice lobby wiring')

    await seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      settings: { seed: 42, walls: 'wrap' },
      quickOperation: {
        id: 'crosswind-corridor',
        title: 'Crosswind Corridor',
        briefing: 'Wraparound walls turn the wind into a ranging lesson.',
        practiceObjective: { contentVersion: 2, fieldOrderId: 'first-strike', seed: 42 },
      },
    })
    client.emit(opening)
    if (!seams.inputAction) throw new Error('Expected P04 practice input wiring')
    seams.inputAction({ type: 'fire' })

    expect(seams.practiceFieldOrderHudStates.at(-1)).toMatchObject({
      id: 'first-strike',
      result: null,
    })

    opening.phase = 'PLAYER_TURN'
    opening.activePlayerId = opening.tanks[1]!.id
    opening.tanks[0]!.totalDamage += 13
    client.emit(opening)

    expect(seams.practiceFieldOrderHudStates.at(-1)).toMatchObject({
      id: 'first-strike',
      result: { status: 'achieved', achievedOnSalvo: 1 },
    })
  })

  it('restarts a P04 challenge on the same seed with fresh local evidence', async () => {
    const firstOpening = liveVerifiedState()
    firstOpening.tanks[0]!.totalDamage = 0
    const first = fakeClient(firstOpening, undefined, (action) => {
      if (action.type === 'fire') firstOpening.phase = 'FIRING'
    })
    const secondOpening = liveVerifiedState()
    secondOpening.tanks[0]!.totalDamage = 0
    const second = fakeClient(secondOpening)
    seams.clients.push(first, second)
    await import('./main')
    if (!seams.onLobbyReady || !seams.onRestart) throw new Error('Expected P04 lobby and restart wiring')
    const config = {
      mode: 'hotseat',
      players: [],
      settings: { seed: 42, walls: 'wrap' },
      quickOperation: {
        id: 'crosswind-range',
        title: 'Crosswind Range',
        briefing: 'Wraparound walls turn shifting wind into a ranging test.',
        practiceObjective: { contentVersion: 2, fieldOrderId: 'first-strike', seed: 42 },
      },
    }

    await seams.onLobbyReady(config)
    first.emit(firstOpening)
    if (!seams.inputAction) throw new Error('Expected P04 input wiring')
    seams.inputAction({ type: 'fire' })
    firstOpening.phase = 'PLAYER_TURN'
    firstOpening.activePlayerId = firstOpening.tanks[1]!.id
    firstOpening.tanks[0]!.totalDamage = 11
    first.emit(firstOpening)
    const completed = seams.practiceFieldOrderHudStates.at(-1)

    seams.onRestart()
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    second.emit(secondOpening)
    const restarted = seams.practiceFieldOrderHudStates.at(-1)

    expect(completed).toMatchObject({ result: { status: 'achieved', achievedOnSalvo: 1 } })
    expect(restarted).toMatchObject({
      id: 'first-strike',
      progress: { salvosRemaining: 3 },
      result: null,
    })
    expect(restarted).not.toBe(completed)
    expect(seams.gameEngineArgs.map(([options]) => options)).toEqual([config, config])
    expect(seams.quickOperations).toEqual([config.quickOperation, config.quickOperation])
  })

  it('restarts Last Light with the same config and seed but a fresh unresolved objective', async () => {
    const first = fakeClient(liveVerifiedState())
    const second = fakeClient(liveVerifiedState())
    seams.clients.push(first, second)
    await import('./main')
    if (!seams.onLobbyReady || !seams.onRestart) throw new Error('Expected lobby and restart wiring')
    const config = {
      mode: 'hotseat',
      players: [],
      settings: { seed: 0x1234abcd, rounds: 3, suddenDeathTurn: 12, battlefieldWorld: 'ember-dusk' },
      quickOperation: {
        id: 'last-light-siege',
        title: 'Last Light Siege',
        briefing: 'A best-of-three duel that tightens into sudden death.',
        practiceObjective: { contentVersion: 1, fieldOrderId: 'hold-the-field' },
      },
    }

    await seams.onLobbyReady(config)
    first.emit(gameState({ winner: 'p1' }))
    const completed = seams.practiceFieldOrderHudStates.at(-1)
    seams.onRestart()
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    second.emit(liveVerifiedState())
    const restarted = seams.practiceFieldOrderHudStates.at(-1)

    expect(completed).toMatchObject({ result: { status: 'achieved' } })
    expect(restarted).toMatchObject({ id: 'hold-the-field', result: null })
    expect(restarted).not.toBe(completed)
    expect(seams.gameEngineArgs.map(([options]) => options)).toEqual([config, config])
    expect(seams.quickOperations).toEqual([config.quickOperation, config.quickOperation])
  })

  it('retains an imported challenge across restart without casual recording or anonymous conversion', async () => {
    const first = fakeClient(liveVerifiedState())
    const second = fakeClient(liveVerifiedState())
    seams.clients.push(first, second)
    seams.accountAnonymous = true
    await import('./main')
    if (!seams.onLobbyReady || !seams.onRestart) throw new Error('Expected seed challenge lifecycle wiring')
    const config = {
      mode: 'hotseat',
      players: [],
      settings: { seed: 42, rounds: 3, suddenDeathTurn: 12, battlefieldWorld: 'ember-dusk' },
      quickOperation: {
        id: 'last-light-siege', title: 'Last Light Siege',
        briefing: 'A best-of-three duel that tightens into sudden death.',
        practiceObjective: { contentVersion: 1, fieldOrderId: 'hold-the-field' },
      },
      publicSeedChallenge: {
        version: 'ST1', tag: 'LL', operationId: 'last-light-siege', seed: 42,
        origin: 'imported-public-challenge',
      },
    }

    await seams.onLobbyReady(config)
    first.emit(gameState({ winner: 'p1' }))
    await Promise.resolve()
    seams.onRestart()
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    second.emit(gameState({ winner: 'p1' }))
    await Promise.resolve()

    expect(seams.gameEngineArgs.map(([options]) => options)).toEqual([config, config])
    expect(seams.recorded).toEqual([])
    expect(seams.anonymousHandoffs).toBe(0)
    const shares = seams.publicSeedChallenges.filter((value) => value !== null)
    expect(shares.map(({ url }) => url)).toEqual([
      'http://localhost:3000/#challenge=ST1-LL-16',
      'http://localhost:3000/#challenge=ST1-LL-16',
    ])
    expect(shares.map(({ descriptor }) => descriptor.origin))
      .toEqual(['imported-public-challenge', 'imported-public-challenge'])
  })

  it('keeps locally selected supported practice progression while exposing its canonical share link', async () => {
    const client = fakeClient(liveVerifiedState())
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected local seed challenge wiring')
    await seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      settings: { seed: 42, walls: 'wrap', battlefieldWorld: 'glassstorm-expanse', rounds: 3 },
      quickOperation: {
        id: 'crosswind-range', title: 'Crosswind Range',
        briefing: 'Wraparound walls turn shifting wind into a ranging test.',
        practiceObjective: { contentVersion: 2, fieldOrderId: 'first-strike', seed: 42 },
      },
      publicSeedChallenge: {
        version: 'ST1', tag: 'CW', operationId: 'crosswind-range', seed: 42,
        origin: 'local-selection',
      },
    })
    client.emit(gameState({ winner: 'p1' }))
    await vi.waitFor(() => expect(seams.recorded).toHaveLength(1))

    const shares = seams.publicSeedChallenges.filter((value) => value !== null)
    expect(shares.map(({ url }) => url)).toEqual([
      'http://localhost:3000/#challenge=ST1-CW-16',
    ])
    expect(shares[0]?.descriptor.origin).toBe('local-selection')
    expect(seams.anonymousHandoffs).toBe(0)
  })

  it('restarts an ordinary local match with the exact same config and admits same-scenario copy', async () => {
    const first = fakeClient(liveVerifiedState())
    const second = fakeClient(liveVerifiedState())
    seams.clients.push(first, second)
    await import('./main')
    if (!seams.onLobbyReady || !seams.onRestart) throw new Error('Expected lobby and restart wiring')
    const config = {
      mode: 'hotseat',
      players: [],
      settings: { seed: 0x1234abcd, rounds: 3 },
    }

    await seams.onLobbyReady(config)
    seams.onRestart()
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())

    expect(seams.gameEngineArgs.map(([options]) => options)).toEqual([config, config])
    expect(seams.terminalReplayModes.slice(-2)).toEqual(['same-scenario', 'same-scenario'])
  })

  it('keeps network restart as the existing rematch request without same-scenario copy', async () => {
    const network = { ...fakeClient(liveVerifiedState()), requestRematch: vi.fn() }
    seams.clients.push(network)
    await import('./main')
    if (!seams.onLobbyReady || !seams.onRestart) throw new Error('Expected lobby and restart wiring')

    await seams.onLobbyReady({
      mode: 'network', roomId: 'p11-room', playerId: 'p1', players: [],
      publicSeedChallenge: {
        version: 'ST1', tag: 'LL', operationId: 'last-light-siege', seed: 42,
        origin: 'imported-public-challenge',
      },
    })
    await vi.waitFor(() => expect(network.start).toHaveBeenCalledOnce())
    seams.onRestart()

    expect(network.requestRematch).toHaveBeenCalledOnce()
    expect(seams.terminalReplayModes.at(-1)).toBeNull()
    expect(seams.publicSeedChallenges.filter(Boolean)).toEqual([])
  })

  it('forwards one real Fire and presents its submit, flight, resolution, and CPU handoff frames', async () => {
    const state = liveVerifiedState()
    const client = fakeClient(state)
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(state)
    if (!seams.inputAction) throw new Error('Expected input wiring')

    seams.inputAction({ type: 'fire' })
    client.isFiring = true
    client.emit(state)
    state.phase = 'FIRING'
    client.emit(state)
    state.phase = 'RESOLVING'
    client.isFiring = false
    client.emit(state)
    state.phase = 'PLAYER_TURN'
    state.activePlayerId = state.tanks[1]!.id
    client.emit(state)

    expect(seams.forwardedActions).toEqual([{ type: 'fire' }])
    expect(seams.hudFrames.slice(-5).map(({ phase }) => phase))
      .toEqual(['PLAYER_TURN', 'PLAYER_TURN', 'FIRING', 'RESOLVING', 'PLAYER_TURN'])
    expect(seams.hudFrames.at(-4)?.isFiring).toBe(true)
    expect(seams.hudFrames.at(-1)?.activePlayerId).toBe(state.tanks[1]!.id)
  })

  it('refreshes the human power cap after Battery purchase, seat handoff, and a new round', async () => {
    const state = liveVerifiedState()
    Object.assign(state, { round: 1, totalRounds: 3 })
    Object.assign(state.tanks[0]!, { powerCap: 100 })
    Object.assign(state.tanks[1]!, { powerCap: 100 })
    const client = fakeClient(state, undefined, (action) => {
      if (action.type === 'buy' && action.accessory === 'battery') {
        state.tanks[0]!.powerCap = 200
      }
      if (action.type === 'next_round') {
        state.round = 2
        state.phase = 'PLAYER_TURN'
        state.activePlayerId = state.tanks[0]!.id
      }
    })
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      settings: { rounds: 3, armsLevel: 2 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(state)
    expect(seams.inputPowerCaps.at(-1)).toBe(100)
    if (!seams.onBuy) throw new Error('Expected Armory wiring')

    seams.onBuy({ accessory: 'battery' }, state.tanks[0]!.id)
    expect(state.tanks[0]!.powerCap).toBe(200)
    expect(seams.inputPowerCaps.at(-1)).toBe(200)

    state.activePlayerId = state.tanks[1]!.id
    client.emit(state)
    expect(seams.inputPowerCaps.at(-1)).toBe(100)

    state.phase = 'ROUND_OVER'
    if (!seams.onNextRound) throw new Error('Expected next-round wiring')
    seams.onNextRound()
    expect(state.round).toBe(2)
    expect(seams.inputPowerCaps.at(-1)).toBe(200)
  })

  it('re-seeds real input aim when a new round keeps the same active seat and retained cap', async () => {
    seams.useActualInputHandler = true
    const state = liveVerifiedState()
    Object.assign(state, { round: 1, totalRounds: 3 })
    Object.assign(state.tanks[0]!, { power: 150, powerCap: 200 })
    const activePlayerId = state.activePlayerId
    const client = fakeClient(state, undefined, (action) => {
      if (action.type !== 'next_round') return
      state.round = 2
      state.phase = 'PLAYER_TURN'
      state.activePlayerId = activePlayerId
      state.tanks[0]!.power = 50
    })
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({
      mode: 'hotseat',
      players: [],
      settings: { rounds: 3, armsLevel: 2 },
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(state)
    if (!seams.onNextRound || !seams.onTouchPower) throw new Error('Expected round and power wiring')

    state.phase = 'ROUND_OVER'
    seams.onNextRound()
    client.emit(state)
    expect(state.activePlayerId).toBe(activePlayerId)
    expect(state.round).toBe(2)
    expect(state.tanks[0]!.power).toBe(50)
    expect(state.tanks[0]!.powerCap).toBe(200)

    seams.onTouchPower(-1)
    expect(seams.forwardedActions.filter((action) => action.type === 'set_power')).toEqual([
      { type: 'set_power', power: 49 },
    ])
  })

  it('keeps verified human input at the descriptor power maximum', async () => {
    const state = liveVerifiedState()
    state.tanks[0]!.powerCap = 200
    const controller = fakeVerifiedController(state)
    const client = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(client)
    seams.verifiedDeployment = {
      status: 'active',
      descriptor: verifiedDescriptor,
      transcript: [],
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')
    seams.onLobbyReady(verifiedConfig())
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    client.emit(state)
    expect(seams.inputPowerCaps.at(-1)).toBe(verifiedDescriptor.limits.power.max)
  })

  it('drops every combat command while the First Salvo briefing is open and resumes after entry', async () => {
    const state = liveVerifiedState()
    const client = fakeClient(state)
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(state)
    if (!seams.inputAction) throw new Error('Expected input wiring')
    const combatActions: PlayerAction[] = [
      { type: 'fire' },
      { type: 'set_angle', angle: 46 },
      { type: 'set_power', power: 51 },
      { type: 'move', delta: -12 },
      { type: 'move', delta: 12 },
      { type: 'select_weapon', weapon: 'missile' },
    ]

    seams.firstSalvoBriefingOpen = true
    for (const action of combatActions) seams.inputAction(action)
    expect(seams.forwardedActions).toEqual([])

    seams.firstSalvoBriefingOpen = false
    for (const action of combatActions) seams.inputAction(action)
    expect(seams.forwardedActions).toEqual(combatActions)
  })

  it('keeps the live snapshot provider absent when the exact diagnostics gate is missing', async () => {
    await import('./main')

    expect(seams.liveMatchDiagnosticsProviders).toEqual([])
  })

  it('keeps the live snapshot provider absent for an anonymous diagnostics query', async () => {
    window.history.replaceState({}, '', '/?diagnostics=1')

    await import('./main')

    expect(seams.liveMatchDiagnosticsProviders).toEqual([])
  })

  it('mounts and retires diagnostics with authenticated account changes', async () => {
    window.history.replaceState({}, '', '/?diagnostics=1')
    await import('./main')
    expect(seams.liveMatchDiagnosticsProviders).toEqual([])

    seams.accountAuthenticated = true
    seams.onAccountAuthenticationChange?.(true)
    expect(seams.liveMatchDiagnosticsProviders).toHaveLength(1)

    seams.accountAuthenticated = false
    seams.onAccountAuthenticationChange?.(true)
    expect(seams.liveMatchDiagnosticsSettings).toEqual([null, expect.any(Function), null])
  })

  it('invalidates only pending network commands when the account identity changes', async () => {
    const client = fakeClient(gameState())
    const seatToken = crypto.randomUUID()
    seams.clients.push(client)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Lobby start callback was not registered')
    await seams.onLobbyReady({
      mode: 'network', roomId: 'room-1', roomCode: 'ROOM', playerId: 'seat-a', token: seatToken,
      settings: { seed: 42, maxWind: 10, gravity: 0.15, rulesetVersion: 4, commandProtocolVersion: 2 },
      players: [
        { id: 'seat-a', name: 'Alice', color: '#e84d4d' },
        { id: 'seat-b', name: 'Bob', color: '#4d8ce8' },
      ],
      playerNames: ['Alice', 'Bob'],
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    seams.onAccountAuthenticationChange?.(false)
    expect(client.invalidatePendingCommands).not.toHaveBeenCalled()
    seams.onAccountAuthenticationChange?.(true)
    expect(client.invalidatePendingCommands).toHaveBeenCalledOnce()
    expect(client.stop).not.toHaveBeenCalled()
  })

  it('wires a diagnostics-gated live snapshot from the current battle without raw lobby identity', async () => {
    window.history.replaceState({}, '', '/?diagnostics=1')
    seams.accountAuthenticated = true
    const state = gameState()
    Object.assign(state, { phase: 'PLAYER_TURN', winner: null, round: 1, totalRounds: 3 })
    Object.assign(state.tanks[0]!, { alive: true, health: 88 })
    const client = fakeClient(state)
    seams.clients.push(client)

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Lobby start callback was not registered')
    seams.onLobbyReady({
      mode: 'hotseat',
      roomId: 'private-room',
      playerId: 'private-player',
      settings: { seed: 42, rounds: 3 },
      players: [],
    })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    expect(seams.liveMatchDiagnosticsProviders).toHaveLength(1)
    expect(seams.liveMatchDiagnosticsProviders[0]!()).toEqual({
      schemaVersion: 1,
      mode: 'hotseat',
      execution: 'casual',
      phase: 'PLAYER_TURN',
      round: 1,
      totalRounds: 3,
      turn: 4,
      activeSeat: { ordinal: 1, alive: true, health: 88 },
      input: 'ready',
      transport: 'not-applicable',
    })
  })

  it.each([
    ['fresh V2', 2, []],
    ['resumed V2', 2, [{ angle: 31, power: 62 }]],
    ['fresh V3', 3, []],
    ['resumed V3', 3, [{ angle: 31, power: 62 }]],
  ] as const)('restores %s through its exact tuple policy', async (_label, version, transcript) => {
    const descriptor: VerifiedDeploymentDescriptor = version === 2
      ? verifiedDescriptor
      : { ...verifiedDescriptor, contractVersion: 3, engineVersion: 3 }
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state)
    const client = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(client)
    seams.verifiedDeployment = {
      status: 'active', descriptor, transcript,
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')

    seams.onLobbyReady(verifiedConfig(transcript, undefined, descriptor))
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())

    expect(seams.verifiedControllerPolicies).toEqual([version])
    expect(seams.verifiedControllerTuples).toEqual([{
      contractVersion: version,
      engineVersion: version,
      rulesetVersion: 4,
    }])
    expect(controller.applyHumanAction).toHaveBeenCalledTimes(transcript.length * 3)
  })

  it('replays recovery through the shared controller, persists only accepted human fire, and submits one verified terminal result', async () => {
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state)
    const verifiedClient = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active',
      descriptor: verifiedDescriptor,
      transcript: [{ angle: 31, power: 62 }],
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')

    seams.onLobbyReady(verifiedConfig([{ angle: 31, power: 62 }]))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())
    if (!seams.inputAction) throw new Error('Expected verified input wiring')
    expect(seams.verifiedControllerSeeds).toEqual([17])
    expect(seams.verifiedControllerPolicies).toEqual([2])
    expect(seams.verifiedControllerTuples).toEqual([
      { contractVersion: 2, engineVersion: 2, rulesetVersion: 4 },
    ])
    expect(seams.hotSeatConstructorArgs).toEqual([controller])
    expect(controller.applyHumanAction.mock.calls.slice(0, 3).map(([action]) => action)).toEqual([
      { type: 'set_angle', angle: 31 },
      { type: 'set_power', power: 62 },
      { type: 'fire' },
    ])
    expect(controller.tick).toHaveBeenCalled()

    state.tanks[0]!.angle = 47
    state.tanks[0]!.power = 73
    state.phase = 'PLAYER_TURN'
    seams.inputAction({ type: 'select_weapon', weapon: 'heavy_shield' })
    expect(seams.recordedVerifiedFires).toEqual([])
    expect(controller.engine.applyAction).not.toHaveBeenCalled()
    seams.inputAction({ type: 'fire' })
    expect(seams.recordedVerifiedFires).toEqual([{ angle: 47, power: 73 }])

    controller.complete = true
    state.phase = 'GAME_OVER'
    state.winner = 'p1'
    verifiedClient.emit(state)
    verifiedClient.emit(state)
    await vi.waitFor(() => expect(seams.completedVerified).toBe(1))
    await vi.waitFor(() => expect(seams.verifiedProgressionReceipts).toEqual([verifiedReceipt]))
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({
      id: 'first-strike', result: { status: 'missed' },
    })
    expect(seams.recorded).toEqual([])
    expect(seams.progressionReceipts).toEqual([])
    seams.onQuit?.()
    expect(seams.fieldOrderHudStates.at(-1)).toBeNull()
  })

  it('returns only an accepted verified report to the Battery before a fresh descriptor-backed order starts', async () => {
    const firstState = liveVerifiedState()
    const firstController = fakeVerifiedController(firstState)
    const firstClient = fakeClient(firstState)
    seams.verifiedControllers.push(firstController)
    seams.clients.push(firstClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [{ angle: 45, power: 50 }],
      deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: true, canComplete: true },
    }
    seams.completeVerified = async () => {
      seams.verifiedDeployment = { status: 'verified', receipt: verifiedReceipt }
      return verifiedReceipt
    }
    await import('./main')
    if (!seams.onLobbyReady || !seams.onVerifiedNextOrder) throw new Error('Expected verified report wiring')
    seams.onLobbyReady(verifiedConfig([{ angle: 45, power: 50 }]))
    await vi.waitFor(() => expect(firstClient.start).toHaveBeenCalledOnce())

    firstController.complete = true
    firstState.phase = 'GAME_OVER'
    firstState.winner = 'p1'
    firstClient.emit(firstState)
    await vi.waitFor(() => expect(seams.verifiedProgressionReceipts).toEqual([verifiedReceipt]))

    const lobbyShowsBeforeHandoff = seams.lobbyShows
    seams.onVerifiedNextOrder()
    expect(seams.returnedVerified).toBe(1)
    await vi.waitFor(() => expect(firstClient.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(seams.lobbyShows).toBe(lobbyShowsBeforeHandoff + 1))
    expect(seams.lobbyShowOptions.at(-1)).toEqual({ focusVerifiedDeployment: true })
    expect(seams.fieldOrderHudStates.at(-1)).toBeNull()
    expectPregameSurface()

    seams.verifiedPresentationEvents.length = 0

    const freshDescriptor = {
      ...verifiedDescriptor,
      sessionId: '00000000-0000-4000-8000-000000000062',
      config: { ...verifiedDescriptor.config, seed: 42 },
    }
    const freshState = liveVerifiedState()
    const freshController = fakeVerifiedController(freshState)
    const freshClient = fakeClient(freshState)
    const freshOrder: FieldOrder = {
      id: 'fire-for-effect', title: 'Fire for Effect',
      instruction: 'Damage the CPU on two separate human salvos.',
      progress: { damagedSalvos: 0, requiredDamagedSalvos: 2 }, result: null,
    }
    seams.verifiedControllers.push(freshController)
    seams.clients.push(freshClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: freshDescriptor, transcript: [], fieldOrder: freshOrder,
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    seams.onLobbyReady({
      ...verifiedConfig([], freshOrder),
      settings: { ...verifiedConfig([], freshOrder).settings, seed: 42 },
      verifiedDeployment: { descriptor: freshDescriptor, transcript: [], fieldOrder: freshOrder },
    })
    await vi.waitFor(() => expect(freshClient.start).toHaveBeenCalledOnce())
    expectBattleSurface()
    freshClient.emit(freshState)

    expect(seams.verifiedControllerSeeds).toEqual([17, 42])
    expect(seams.verifiedControllerPolicies).toEqual([2, 2])
    expect(seams.verifiedControllerTuples).toEqual([
      { contractVersion: 2, engineVersion: 2, rulesetVersion: 4 },
      { contractVersion: 2, engineVersion: 2, rulesetVersion: 4 },
    ])
    expect(seams.verifiedHudStates.at(-1)).toMatchObject({
      status: 'active', humanSalvos: 0, cpuSalvos: 0, humanLimit: 6, cpuLimit: 6,
    })
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({ id: 'fire-for-effect' })
    expect(seams.verifiedPresentationEvents.slice(-2)).toEqual(['budget', 'order'])
  })

  it('rejects every non-accepted next-order callback without leaving the consumed match', async () => {
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state)
    const verifiedClient = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [{ angle: 45, power: 50 }],
      deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady || !seams.onVerifiedNextOrder || !seams.onQuit) {
      throw new Error('Expected verified report wiring')
    }
    seams.onLobbyReady(verifiedConfig([{ angle: 45, power: 50 }]))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())

    const rejectedStates = [
      { status: 'retryable', descriptor: verifiedDescriptor, transcript: [],
        deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: false, canComplete: true } },
      { status: 'failed' },
      { status: 'expired', descriptor: verifiedDescriptor, transcript: [],
        deadline: { remainingMs: 0, warning: 'expired', acceptsInput: false, canComplete: false } },
      { status: 'casual' },
      { status: 'verified', receipt: { ...verifiedReceipt, result: {
        ...verifiedReceipt.result, sessionId: '00000000-0000-4000-8000-000000000099',
      } } },
    ]
    for (const rejected of rejectedStates) {
      seams.verifiedDeployment = rejected
      seams.onVerifiedNextOrder()
    }
    expect(seams.returnedVerified).toBe(0)
    expect(verifiedClient.stop).not.toHaveBeenCalled()

    seams.onQuit()
    seams.verifiedDeployment = { status: 'verified', receipt: verifiedReceipt }
    seams.onVerifiedNextOrder()
    expect(seams.returnedVerified).toBe(0)
    expect(verifiedClient.stop).toHaveBeenCalledOnce()
  })

  it('keeps First Strike live through a third fired salvo and misses before later CPU damage can be credited', async () => {
    const state = liveVerifiedState()
    state.tanks[0]!.health = 100
    state.tanks[1]!.health = 100
    const controller = fakeVerifiedController(state)
    const verifiedClient = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active',
      descriptor: verifiedDescriptor,
      transcript: [{ angle: 31, power: 62 }, { angle: 42, power: 68 }],
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')
    seams.onLobbyReady(verifiedConfig(seams.verifiedDeployment.transcript as Array<{ angle: number; power: number }>))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())
    if (!seams.inputAction) throw new Error('Expected verified input wiring')

    seams.inputAction({ type: 'fire' })
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({
      id: 'first-strike', progress: { salvosRemaining: 0 }, result: null,
    })

    state.phase = 'PLAYER_TURN'
    state.activePlayerId = 'p2'
    verifiedClient.emit(state)
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({ id: 'first-strike', result: { status: 'missed' } })

    state.tanks[1]!.health = 82
    state.activePlayerId = 'p1'
    verifiedClient.emit(state)
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({ id: 'first-strike', result: { status: 'missed' } })
  })

  it('does not credit CPU-side damage while an early CPU response is in flight', async () => {
    const state = liveVerifiedState()
    state.tanks[0]!.health = 100
    state.tanks[1]!.health = 100
    const controller = fakeVerifiedController(state)
    const verifiedClient = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor,
      transcript: [{ angle: 31, power: 62 }],
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')
    seams.onLobbyReady(verifiedConfig(seams.verifiedDeployment.transcript as Array<{ angle: number; power: number }>))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())

    state.phase = 'FIRING'
    state.activePlayerId = 'p2'
    state.tanks[1]!.health = 82
    verifiedClient.emit(state)

    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({
      id: 'first-strike', progress: { salvosRemaining: 2 }, result: null,
    })
  })

  it('replays a resumed early hit before publishing First Strike so later salvos cannot erase it', async () => {
    const state = liveVerifiedState()
    state.tanks[0]!.health = 100
    state.tanks[1]!.health = 100
    const controller = fakeVerifiedController(state, 1)
    const verifiedClient = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active',
      descriptor: verifiedDescriptor,
      transcript: [
        { angle: 31, power: 62 }, { angle: 42, power: 68 },
        { angle: 51, power: 74 }, { angle: 59, power: 80 },
      ],
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')
    seams.onLobbyReady(verifiedConfig(seams.verifiedDeployment.transcript as Array<{ angle: number; power: number }>))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())
    verifiedClient.emit(state)

    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({
      id: 'first-strike', result: { status: 'achieved', achievedOnSalvo: 1 },
    })
  })

  it('retains the descriptor-bound order across resume facts and retires it only on account replacement', async () => {
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state, 1)
    const verifiedClient = fakeClient(state)
    const order: FieldOrder = {
      id: 'fire-for-effect', title: 'Fire for Effect',
      instruction: 'Damage the CPU on two separate human salvos.',
      progress: { damagedSalvos: 0, requiredDamagedSalvos: 2 }, result: null,
    }
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [{ angle: 31, power: 62 }],
      fieldOrder: order,
      deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady || !seams.onAccountAuthenticationChange) throw new Error('Expected lifecycle wiring')

    seams.onLobbyReady(verifiedConfig([{ angle: 31, power: 62 }], order))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())
    verifiedClient.emit(state)
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({
      id: 'fire-for-effect', progress: { damagedSalvos: 1, requiredDamagedSalvos: 2 }, result: null,
    })

    seams.onAccountAuthenticationChange(false)
    expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({ id: 'fire-for-effect' })
    seams.onAccountAuthenticationChange(true)
    expect(seams.fieldOrderHudStates.at(-1)).toBeNull()
  })

  it('maps retry and expiry freeze, then resumes input only after explicit casual conversion', async () => {
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state)
    const verifiedClient = fakeClient(state)
    const casualClient = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient, casualClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [],
      deadline: { remainingMs: 120_000, warning: 'five-minutes', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady(verifiedConfig())
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())
    expect(seams.rendererPrimedStates).toEqual([])
    if (!seams.inputAction || !seams.onVerifiedRetry || !seams.onVerifiedContinueCasual
      || !seams.onVerifiedReturnToBattery) throw new Error('Expected verified controls')

    seams.verifiedDeployment = {
      status: 'retryable', descriptor: verifiedDescriptor, transcript: [{ angle: 45, power: 50 }],
      deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: false, canComplete: true },
    }
    verifiedClient.emit(state)
    seams.onVerifiedRetry()
    expect(seams.retriedVerified).toBe(1)

    seams.verifiedDeployment = {
      status: 'expired', descriptor: verifiedDescriptor, transcript: [{ angle: 45, power: 50 }],
      deadline: { remainingMs: 0, warning: 'expired', acceptsInput: false, canComplete: false },
      choices: ['continue-casual', 'return-to-battery'],
    }
    verifiedClient.emit(state)
    expect(seams.fieldOrderHudStates.at(-1)).toBeNull()
    const acceptedBeforeExpiryChoice = controller.applyHumanAction.mock.calls.length
    seams.inputAction({ type: 'fire' })
    expect(controller.applyHumanAction).toHaveBeenCalledTimes(acceptedBeforeExpiryChoice)

    seams.onVerifiedContinueCasual()
    expect(seams.continuedVerified).toBe(1)
    seams.inputAction({ type: 'fire' })
    expect(controller.applyHumanAction).toHaveBeenCalledTimes(acceptedBeforeExpiryChoice)
    expect(controller.engine.applyAction).toHaveBeenCalledWith({ type: 'fire' })
    expect(casualClient.start).toHaveBeenCalledOnce()
    seams.onVerifiedReturnToBattery()
    expect(seams.returnedVerified).toBe(0)
  })

  it('returns an expired verified deployment through the pregame surface boundary', async () => {
    const state = liveVerifiedState()
    const controller = fakeVerifiedController(state)
    const client = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(client)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [],
      deadline: { remainingMs: 120_000, warning: 'five-minutes', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady || !seams.onVerifiedReturnToBattery) {
      throw new Error('Expected verified return wiring')
    }
    await seams.onLobbyReady(verifiedConfig())
    expectBattleSurface()

    seams.verifiedDeployment = {
      status: 'expired', descriptor: verifiedDescriptor, transcript: [],
      deadline: { remainingMs: 0, warning: 'expired', acceptsInput: false, canComplete: false },
      choices: ['continue-casual', 'return-to-battery'],
    }
    seams.onVerifiedReturnToBattery()

    expect(seams.returnedVerified).toBe(1)
    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expectPregameSurface())
  })

  it('passes the real verified input gate and renderer-admitted cue through one HUD update cycle', async () => {
    const state = liveVerifiedState()
    Object.assign(state, { phase: 'RESOLVING', round: 2, turn: 7 })
    const controller = fakeVerifiedController(state)
    const client = fakeClient(state)
    seams.verifiedControllers.push(controller)
    seams.clients.push(client)
    seams.verifiedDeployment = {
      status: 'expired', descriptor: verifiedDescriptor, transcript: [],
      deadline: { remainingMs: 0, warning: 'expired', acceptsInput: false, canComplete: false },
    }
    seams.rendererImpactCue = {
      readout: '84 PX LEFT OF CPU 1', correction: 'SHIFT IMPACT RIGHT',
      shooterId: 'p1', round: 2, turn: 7, explosionId: 9,
    }

    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')
    seams.onLobbyReady(verifiedConfig())
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(state)

    expect(seams.hudImpactCues.at(-1)).toEqual(seams.rendererImpactCue)
    expect(seams.hudUpdates.at(-1)?.[2]).toBe(false)
    expect(seams.hudUpdates.at(-1)?.[4]).toBe(false)

    state.phase = 'PLAYER_TURN'
    state.turn += 1
    seams.rendererImpactCue = null
    client.emit(state)
    expect(seams.hudImpactCues.at(-1)).toBeNull()
  })

  it('drops a verified completion receipt after account/game generation replacement', async () => {
    let resolveCompletion!: (receipt: Record<string, unknown>) => void
    seams.completeVerified = () => new Promise((resolve) => { resolveCompletion = resolve })
    const verifiedState = liveVerifiedState()
    const controller = fakeVerifiedController(verifiedState)
    const verifiedClient = fakeClient(verifiedState)
    seams.verifiedControllers.push(controller)
    seams.clients.push(verifiedClient)
    seams.verifiedDeployment = {
      status: 'active', descriptor: verifiedDescriptor, transcript: [{ angle: 45, power: 50 }],
      deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: true, canComplete: true },
    }
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected lobby wiring')
    seams.onLobbyReady(verifiedConfig([{ angle: 45, power: 50 }]))
    await vi.waitFor(() => expect(verifiedClient.start).toHaveBeenCalledOnce())
    controller.complete = true
    verifiedState.phase = 'GAME_OVER'
    verifiedClient.emit(verifiedState)
    await vi.waitFor(() => expect(seams.completedVerified).toBe(1))

    const replacement = fakeClient(gameState())
    seams.clients.push(replacement)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(replacement.start).toHaveBeenCalledOnce())
    resolveCompletion(verifiedReceipt)
    await Promise.resolve()
    expect(seams.verifiedProgressionReceipts).toEqual([])
  })

  it('signals terminal presentation only after the renderer reports the impact payoff complete', async () => {
    seams.rendererAnimating = true
    const terminal = fakeClient(gameState())
    seams.clients.push(terminal)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Expected renderer wiring')
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(terminal.start).toHaveBeenCalledOnce())
    expect(seams.rendererPrimedStates).toEqual([])
    if (!seams.rendererEvents) throw new Error('Expected active-game renderer wiring')

    seams.rendererEvents.onExplosion?.(40, null)
    terminal.emit(gameState())
    expect(seams.terminalImpactNotifies).toBe(0)
    seams.rendererAnimating = false
    terminal.emit(gameState())
    terminal.emit(gameState())
    expect(seams.terminalImpactNotifies).toBe(1)
  })

  it.each([
    ['V2', 2, {
      outcome: 'human_win', winnerId: 'p1', reason: 'health',
      liveTicks: 632, cpuSimulationTicks: 24_155,
    }],
    ['V3', 3, {
      outcome: 'cpu_win', winnerId: 'p2', reason: 'health',
      liveTicks: 830, cpuSimulationTicks: 24_639,
    }],
  ] as const)(
    'projects a capped %s real-controller result through main without rewriting canonical state',
    async (_label, policy, expected) => {
      window.history.replaceState({}, '', '/?e2e=verified-lifecycle&diagnostics=1')
      seams.accountAuthenticated = true
      seams.useActualGameEngine = true
      const actual = await vi.importActual<typeof import('@shared/net/verifiedDuel')>(
        '@shared/net/verifiedDuel',
      )
      const controller = actual.VerifiedDuelController.createForPolicy(17, policy)
      const canonical = controller.engine.getState()
      const client = fakeClient(canonical)
      seams.verifiedControllers.push(controller as unknown as Record<string, unknown>)
      seams.clients.push(client)
      const descriptor = policy === 2
        ? verifiedDescriptor
        : { ...verifiedDescriptor, contractVersion: 3, engineVersion: 3 } as VerifiedDeploymentDescriptor
      seams.verifiedDeployment = {
        status: 'active', descriptor, transcript: [],
        deadline: { remainingMs: 600_000, warning: 'none', acceptsInput: true, canComplete: true },
      }

      await import('./main')
      if (!seams.onLobbyReady) throw new Error('Expected verified lobby wiring')
      await seams.onLobbyReady(verifiedConfig([], undefined, descriptor))
      await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
      if (!seams.inputAction) throw new Error('Expected verified input wiring')

      for (let salvo = 0; salvo < 6; salvo += 1) {
        seams.inputAction({ type: 'set_angle', angle: 0 })
        seams.inputAction({ type: 'set_power', power: 5 })
        seams.inputAction({ type: 'fire' })
        let ticks = 0
        while (!controller.complete && controller.engine.getState().phase !== 'PLAYER_TURN') {
          controller.tick()
          ticks += 1
          if (ticks > 100_000) throw new Error('Real verified fixture exceeded its live tick budget')
        }
        if (salvo < 5) client.emit(controller.engine.getState())
      }

      expect(controller.complete).toBe(true)
      expect(controller.transcript).toEqual(Array.from({ length: 6 }, () => ({ angle: 0, power: 5 })))
      const result = controller.result()
      const resultBeforePresentation = JSON.stringify(result)
      expect(result).toMatchObject(expected)
      expect(Object.isFrozen(result)).toBe(true)
      expect(Object.isFrozen(result.transcript)).toBe(true)
      expect(canonical).toBe(controller.engine.getState())
      expect(canonical).toMatchObject({ phase: 'PLAYER_TURN', winner: null })

      client.emit(canonical)
      client.emit(canonical)

      expect(canonical).toMatchObject({ phase: 'PLAYER_TURN', winner: null })
      expect(JSON.stringify(controller.result())).toBe(resultBeforePresentation)
      expect(seams.hudFrames.at(-1)).toMatchObject({
        phase: 'GAME_OVER', winner: expected.winnerId,
      })
      expect(seams.rendererFrames.at(-1)).toEqual({
        phase: 'GAME_OVER', winner: expected.winnerId,
      })
      expect(seams.fieldOrderHudStates.at(-1)).toMatchObject({
        id: 'first-strike', result: { status: 'missed' },
      })
      expect(seams.liveMatchDiagnosticsProviders.at(-1)?.()).toMatchObject({
        execution: 'verified', phase: 'GAME_OVER', input: 'locked',
      })
      expect((window as typeof window & {
        __SINGED_TERRA_E2E_VERIFIED_TERMINAL__?: unknown
      }).__SINGED_TERRA_E2E_VERIFIED_TERMINAL__).toEqual({
        canonical: { phase: 'PLAYER_TURN', winner: null },
        presented: { phase: 'GAME_OVER', winner: expected.winnerId },
        result: {
          outcome: result.outcome,
          winnerId: result.winnerId,
          reason: result.reason,
          humanSalvos: result.humanSalvos,
          cpuSalvos: result.cpuSalvos,
          liveTicks: result.liveTicks,
          cpuSimulationTicks: result.cpuSimulationTicks,
          transcript: result.transcript,
        },
      })
      expect(seams.completedVerified).toBe(1)
    },
  )

  it.each(['PLAYER_TURN', 'GAME_OVER'] as const)(
    'primes retained terminal history before projecting a cap-complete %s verified recovery',
    async (completedPhase) => {
      const terminalState = liveVerifiedState()
      const historicalExplosion = {
        id: 1,
        weaponType: 'baby_missile' as const,
        cx: 700,
        cy: 300,
        radius: 34,
        impactType: 'tank' as const,
        style: 'blast' as const,
        color: '#ffb347',
        durationFrames: 32,
      }
      terminalState.explosions = [historicalExplosion]
      terminalState.lastExplosion = historicalExplosion
      const controller = fakeVerifiedController(terminalState)
      controller.tick.mockImplementation(() => {
        terminalState.phase = completedPhase
        terminalState.winner = completedPhase === 'GAME_OVER' ? 'p1' : null
        controller.complete = true
      })
      const restored = fakeClient(terminalState)
      seams.verifiedControllers.push(controller)
      seams.clients.push(restored)
      const descriptor = { ...verifiedDescriptor, contractVersion: 3, engineVersion: 3 } as VerifiedDeploymentDescriptor
      seams.verifiedDeployment = {
        status: 'active', descriptor, transcript: [{ angle: 45, power: 50 }],
        deadline: { remainingMs: 60_000, warning: 'one-minute', acceptsInput: true, canComplete: true },
      }
      seams.rendererAnimating = true
      await import('./main')
      if (!seams.onLobbyReady) throw new Error('Expected renderer wiring')
      seams.onLobbyReady(verifiedConfig([{ angle: 45, power: 50 }], undefined, descriptor))
      await vi.waitFor(() => expect(restored.start).toHaveBeenCalledOnce())
      expect(seams.rendererPrimedStates).toHaveLength(1)
      expect(seams.rendererPrimedStates[0]).toBe(terminalState)

      restored.emit(terminalState)
      expect(seams.terminalImpactNotifies).toBe(0)

      seams.rendererAnimating = false
      restored.emit(terminalState)
      restored.emit(terminalState)
      expect(seams.terminalImpactNotifies).toBe(1)
      expect(terminalState).toMatchObject({
        phase: completedPhase,
        winner: completedPhase === 'GAME_OVER' ? 'p1' : null,
      })
      expect(seams.hudFrames.at(-1)).toMatchObject({ phase: 'GAME_OVER', winner: 'p1' })
      expect(seams.rendererFrames.at(-1)).toEqual({ phase: 'GAME_OVER', winner: 'p1' })
    },
  )

  it('reports human Player 1 once per match, uses fresh ids, and excludes AI and network games', async () => {
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Lobby start callback was not registered')

    const first = fakeClient(gameState())
    seams.clients.push(first)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(first.start).toHaveBeenCalledOnce())
    first.emit(gameState())
    first.emit(gameState())
    await vi.waitFor(() => expect(seams.progressionReceipts).toEqual([{
      won: true,
      receipt: {
        prior: { progressionVersion: 1, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500 },
        current: { progressionVersion: 1, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500 },
      },
    }]))

    const second = fakeClient(gameState({ winner: 'p2' }))
    seams.clients.push(second)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    second.emit(gameState({ winner: 'p2' }))
    await vi.waitFor(() => expect(seams.progressionReceipts[1]).toEqual({
      won: false,
      receipt: {
        prior: { progressionVersion: 1, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500 },
        current: { progressionVersion: 1, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500 },
      },
    }))

    const ai = fakeClient(gameState({ firstAi: true }))
    seams.clients.push(ai)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(ai.start).toHaveBeenCalledOnce())
    ai.emit(gameState({ firstAi: true }))

    const network = fakeClient(gameState())
    seams.clients.push(network)
    seams.onLobbyReady({ mode: 'network', roomId: 'room-1', playerId: 'p1', players: [] })
    await vi.waitFor(() => expect(network.start).toHaveBeenCalledOnce())
    network.emit(gameState())

    expect(seams.recorded).toHaveLength(2)
    expect(seams.recorded.map(({ won }) => won)).toEqual([true, false])
    expect(seams.recorded[0]?.matchId).toMatch(/^[0-9a-f-]{36}$/)
    expect(seams.recorded[1]?.matchId).toMatch(/^[0-9a-f-]{36}$/)
    expect(seams.recorded[0]?.matchId).not.toBe(seams.recorded[1]?.matchId)
    expect(seams.anonymousHandoffs).toBe(0)
  })

  it('does not show an unrecorded handoff for a signed-in local-human result', async () => {
    seams.record = () => Promise.resolve(null)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Lobby start callback was not registered')

    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(gameState())

    await vi.waitFor(() => expect(seams.recorded).toHaveLength(1))
    expect(seams.anonymousHandoffs).toBe(0)
  })

  it('does not surface a resolved receipt after its game has been replaced', async () => {
    type Summary = Awaited<ReturnType<typeof seams.record>>
    let resolveRecord!: (recorded: Summary) => void
    seams.record = () => new Promise<Summary>((resolve) => { resolveRecord = resolve })
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Lobby start callback was not registered')

    const first = fakeClient(gameState())
    seams.clients.push(first)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(first.start).toHaveBeenCalledOnce())
    first.emit(gameState())
    await vi.waitFor(() => expect(seams.recorded).toHaveLength(1))

    const second = fakeClient(gameState())
    seams.clients.push(second)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    resolveRecord({
      prior: { progressionVersion: 1, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500 },
      current: { progressionVersion: 1, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500 },
    })
    await Promise.resolve()

    expect(seams.progressionReceipts).toHaveLength(0)
  })

  it('does not surface a resolved receipt after returning to the lobby', async () => {
    type Summary = Awaited<ReturnType<typeof seams.record>>
    let resolveRecord!: (recorded: Summary) => void
    seams.record = () => new Promise<Summary>((resolve) => { resolveRecord = resolve })
    await import('./main')
    if (!seams.onLobbyReady || !seams.onQuit) throw new Error('Expected lobby wiring')

    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(gameState())
    await vi.waitFor(() => expect(seams.recorded).toHaveLength(1))

    seams.onQuit()
    resolveRecord({
      prior: { progressionVersion: 1, totalXp: 0, level: 1, levelXp: 0, nextLevelXp: 500 },
      current: { progressionVersion: 1, totalXp: 200, level: 1, levelXp: 200, nextLevelXp: 500 },
    })
    await Promise.resolve()

    expect(seams.progressionReceipts).toHaveLength(0)
    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expectPregameSurface())
  })

  it('shows one anonymous local-human handoff without recording the completed match', async () => {
    seams.accountAnonymous = true
    seams.record = () => Promise.resolve(null)
    await import('./main')
    if (!seams.onLobbyReady) throw new Error('Lobby start callback was not registered')

    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    client.emit(gameState())
    client.emit(gameState())

    await vi.waitFor(() => expect(seams.anonymousHandoffs).toBe(1))
    expect(seams.progressionReceipts).toEqual([])
    expect(seams.recorded).toHaveLength(1)
  })

  it('does not surface an anonymous handoff after replacement or quit', async () => {
    type Summary = Awaited<ReturnType<typeof seams.record>>
    let resolveRecord!: (recorded: Summary) => void
    seams.accountAnonymous = true
    seams.record = () => new Promise<Summary>((resolve) => { resolveRecord = resolve })
    await import('./main')
    if (!seams.onLobbyReady || !seams.onQuit) throw new Error('Expected lobby wiring')

    const first = fakeClient(gameState())
    seams.clients.push(first)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(first.start).toHaveBeenCalledOnce())
    first.emit(gameState())

    const replacement = fakeClient(gameState())
    seams.clients.push(replacement)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(replacement.start).toHaveBeenCalledOnce())
    resolveRecord(null)
    await Promise.resolve()
    expect(seams.anonymousHandoffs).toBe(0)

    let resolveQuitRecord!: (recorded: Summary) => void
    seams.record = () => new Promise<Summary>((resolve) => { resolveQuitRecord = resolve })
    replacement.emit(gameState())
    await vi.waitFor(() => expect(seams.recorded).toHaveLength(2))
    seams.onQuit()
    resolveQuitRecord(null)
    await Promise.resolve()
    expect(seams.anonymousHandoffs).toBe(0)
  })

  it('tears down the completed game and opens the existing sign-in overlay on handoff activation', async () => {
    await import('./main')
    if (!seams.onLobbyReady || !seams.onProgressionSignIn) throw new Error('Expected sign-in wiring')

    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    seams.onProgressionSignIn()

    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(seams.accountSignInShows).toBe(1))
    expect(seams.lobbyShows).toBe(2)
    expectPregameSurface()
  })

  it('ignores duplicate sign-in activations after the completed game is retired', async () => {
    await import('./main')
    if (!seams.onLobbyReady || !seams.onProgressionSignIn) throw new Error('Expected sign-in wiring')

    const client = fakeClient(gameState())
    seams.clients.push(client)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(client.start).toHaveBeenCalledOnce())
    seams.onProgressionSignIn()
    seams.onProgressionSignIn()

    await vi.waitFor(() => expect(client.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(seams.accountSignInShows).toBe(1))
    expect(seams.lobbyShows).toBe(2)
  })

  it('allows one sign-in transition again after a fresh anonymous game completes', async () => {
    seams.accountAnonymous = true
    seams.record = () => Promise.resolve(null)
    await import('./main')
    if (!seams.onLobbyReady || !seams.onProgressionSignIn) throw new Error('Expected sign-in wiring')

    const first = fakeClient(gameState())
    seams.clients.push(first)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(first.start).toHaveBeenCalledOnce())
    first.emit(gameState())
    await vi.waitFor(() => expect(seams.anonymousHandoffs).toBe(1))
    seams.onProgressionSignIn()
    seams.onProgressionSignIn()
    await vi.waitFor(() => expect(seams.accountSignInShows).toBe(1))

    const second = fakeClient(gameState())
    seams.clients.push(second)
    seams.onLobbyReady({ mode: 'hotseat', players: [] })
    await vi.waitFor(() => expect(second.start).toHaveBeenCalledOnce())
    second.emit(gameState())
    await vi.waitFor(() => expect(seams.anonymousHandoffs).toBe(2))
    seams.onProgressionSignIn()

    expect(seams.recorded).toHaveLength(2)
    await vi.waitFor(() => expect(second.stop).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(seams.accountSignInShows).toBe(2))
  })

  it('routes the anonymous victory fixture through the reporter and anonymous-account guard', async () => {
    window.history.replaceState({}, '', '/?e2e=victory-anonymous')
    seams.accountAnonymous = true
    seams.record = () => Promise.resolve(null)
    const fixture = fakeClient(gameState())
    seams.clients.push(fixture)

    await import('./main')
    await vi.waitFor(() => expect(fixture.start).toHaveBeenCalledOnce())
    fixture.emit(gameState())

    await vi.waitFor(() => expect(seams.recorded).toHaveLength(1))
    expect(seams.anonymousHandoffs).toBe(1)
  })

  it('keeps the deterministic browser fixture out of progression reporting', async () => {
    window.history.replaceState({}, '', '/?e2e=hotseat')
    const fixture = fakeClient(gameState())
    seams.clients.push(fixture)
    await import('./main')
    await vi.waitFor(() => expect(fixture.start).toHaveBeenCalledOnce())
    fixture.emit(gameState())
    expect(seams.recorded).toEqual([])
    expect(seams.anonymousHandoffs).toBe(0)
  })
})
