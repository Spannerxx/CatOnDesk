// Calendar days follow the host's local timezone, including DST changes.
export function usageDay(time) {
  const d = new Date(time)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
export const usageFields = ['clientMs','petMs','agentMs','focusMs','focusCount','tokens','inputs','calls','turns','completed','errors','interactions']
export function sumUsage(rows) {
  return Object.fromEntries(usageFields.map(key => [key, rows.reduce((total,row)=>total+(row?.[key]||0),0)]))
}
export function usageDuration(ms=0) {
  const seconds=Math.floor(ms/1000), minutes=Math.floor(seconds/60)
  if(minutes>=60)return Math.floor(minutes/60)+' 小时 '+minutes%60+' 分'
  return minutes ? minutes+' 分 '+seconds%60+' 秒' : seconds+' 秒'
}
export function usageDates(end, count) {
  const d=new Date(end+'T12:00:00')
  d.setDate(d.getDate()-count+1)
  return Array.from({length:count},()=>{const day=usageDay(d);d.setDate(d.getDate()+1);return day})
}
