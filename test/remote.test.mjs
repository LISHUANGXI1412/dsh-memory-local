// 回归：DSH 0.3.0-rc.1（cordis 4.2.0）上 Remote 服务必须能注册出 typertRemote。
// 旧依赖 @deepseek-ai/dsh-typert-protocol@0.2.1-rc.2 的 bindTypertRemote 会读 ctx.root，
// cordis 4.2.0 已移除 ctx.root，服务构造抛错且被 Cordis 吞掉 → 面板 RPC 全部 404。
import test from 'node:test'
import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import { remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import { MemoryRemoteService } from '../lib/remote.js'

const fakeStore = {
  projects: () => ({ projects: [], lastActiveProjectId: null }),
  list: () => [],
}

test('MemoryRemoteService 在 cordis 4.2 上能绑定 typert remote 并暴露方法', () => {
  const ctx = new Context()
  const service = new MemoryRemoteService(ctx, { store: fakeStore })
  assert.ok(service.typertRemote, '应存在 typertRemote 元数据')
  assert.equal(service.typertRemote.serviceKey, 'memory')
  assert.equal(service.typertRemote.namespace, 'memory')
  const methods = remoteMethods(service).map((marker) => marker.exportName ?? marker.method)
  for (const name of ['projects', 'list', 'save', 'remove', 'inspect']) {
    assert.ok(methods.includes(name), `应暴露 memory/${name}`)
  }
})

test('MemoryRemoteService 方法可调用（projects）', () => {
  const ctx = new Context()
  const service = new MemoryRemoteService(ctx, { store: fakeStore })
  const result = service.projects()
  assert.equal(result.ok, true)
  assert.equal(result.defaultProjectId, null)
  assert.equal(result.storeDir, undefined)
})
