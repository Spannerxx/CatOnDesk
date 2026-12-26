import { LIFE_ACTIONS } from '../core/life.js'

const commands = new Set(['pack','sync-settings','read', 'focus', 'usage-report', 'backup', 'restore', 'interact', 'buy', 'decorate', 'personality', 'patch', 'game-state', 'game-start', 'game-hit', ...LIFE_ACTIONS])

export function createClientActions(ledger, desktop, refresh) {
  return async (action, payload = {}) => {
    if (action === 'presence') {
      if(typeof payload.id!=='string'||!payload.id||payload.id.length>64)throw Error('Invalid window identity')
      return ledger.call('presence',{id:'window:'+payload.id,client:payload.client,pet:payload.pet,agent:payload.agent})
    }
    if (action === 'desktop') return desktop.launch()
    if (action === 'refresh') return refresh(payload.sessionIds)
    if (action === 'migrate') return ledger.call('migrate-settings', { profile: payload.profile })
    if (!commands.has(action)) throw Error('Pet action is not available to the client')
    return ledger.call(action, payload)
  }
}
