import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const schema = 'emotion-pet-backup'
const keyPattern = /^[0-9a-f]{64}$/
export const validBackupKey = key => typeof key === 'string' && keyPattern.test(key)
export const makeBackupKey = () => randomBytes(32).toString('hex')

function canonical(value, depth = 0) {
  if (depth > 20) throw Error('备份结构超出限制')

  if (Array.isArray(value)) return '[' + value.map(item => canonical(item, depth + 1)).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key], depth + 1)).join(',') + '}'
  }
  return JSON.stringify(value)
}

function signature(key, payload) {
  return createHmac('sha256', Buffer.from(key, 'hex')).update(canonical(payload)).digest('hex')
}

export function sealBackup(key, profile, exportedAt) {
  const payload = { schema, version: 2, exportedAt, profile }
  return { ...payload, signature: signature(key, payload) }
}

export function openBackup(key, backup) {
  const profile = backup?.profile
  if (backup?.schema !== schema || !profile || typeof profile !== 'object' || Array.isArray(profile)) throw Error('Invalid pet backup')
  if (backup.version === 1) return { profile, settingsOnly: true }
  if (backup.version !== 2 || !validBackupKey(key) || !validBackupKey(backup.signature)) throw Error('无法验证备份。完整备份需要原宿主账本的验证密钥。')
  if (!Number.isSafeInteger(backup.exportedAt) || Buffer.byteLength(JSON.stringify(profile)) > 4 * 1024 * 1024) throw Error('备份格式或大小超出限制')
  const payload = { schema, version: 2, exportedAt: backup.exportedAt, profile }
  if (!timingSafeEqual(Buffer.from(backup.signature, 'hex'), Buffer.from(signature(key, payload), 'hex'))) throw Error('备份签名不匹配，未恢复数据。')
  return { profile, settingsOnly: false }
}
