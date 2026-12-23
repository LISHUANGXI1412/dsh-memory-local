import { MemoryStore } from './lib/store.js'
import { buildTools } from './lib/tools.js'
import { MemoryRemoteService } from './lib/remote.js'

export const name = 'memory-local'
export const inject = ['tools', 'workingDirectory']

export async function apply(ctx, config = {}) {
  const store = new MemoryStore(config.storeDir)
  const projectByAgent = new Map()
  const sectionDisposers = new Map()

  for (const tool of buildTools(ctx, store)) {
    ctx.tools.register(tool)
  }

  // `await`: an activation failure (e.g. an incompatible typert protocol) must
  // reject the plugin apply instead of silently leaving the RPC service absent.
  await ctx.plugin(MemoryRemoteService, { store })

  ctx.on('agent/created', async ({ agent, signal }) => {
    let cwd = ''
    try {
      cwd = await ctx.workingDirectory.ensure(agent, signal)
    } catch {}
    const project = store.ensureProject(cwd || process.cwd())
    projectByAgent.set(agent.id, project.id)

    const systemPrompt = agent.ctx?.systemPrompt ?? agent.ctx?.get?.('systemPrompt')
    if (!systemPrompt) return

    const dispose = systemPrompt.section({
      name: 'memory-local',
      order: 860,
      // The section must stay independent of the latest user message: any change
      // re-emits the whole system snapshot into history, so query-scored ordering
      // would do that on nearly every step.
      text: () => {
        const projectId = projectByAgent.get(agent.id)
        if (!projectId) return ''
        return store.renderInjection({ projectId }).text
      },
    })
    sectionDisposers.set(agent.id, dispose)
  })

  ctx.on('agent/disposed', ({ agent }) => {
    sectionDisposers.get(agent.id)?.()
    sectionDisposers.delete(agent.id)
    projectByAgent.delete(agent.id)
  })

  ctx.effect(() => () => {
    for (const dispose of sectionDisposers.values()) dispose()
    sectionDisposers.clear()
    projectByAgent.clear()
  })
}
