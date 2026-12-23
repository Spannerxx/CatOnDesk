import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {moduleSource} from '../scripts/module-source.mjs'
test('Windows CRLF and Mac LF source generate the same runnable DSH factory body',()=>{
 const source="import { number } from './projection.js'\nexport const value = 1\nexport function run(){ return value }\n"
 const lf=moduleSource(source),crlf=moduleSource(source.replace(/\n/g,'\r\n'))
 assert.equal(crlf,lf);assert.equal(crlf.includes('import '),false)
 assert.equal(new Script('(function(){'+crlf+';return run()})()').runInNewContext(),1)
})
