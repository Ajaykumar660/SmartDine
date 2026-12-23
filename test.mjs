import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import app from './dist/server/index.js'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_restaurant.sql','utf8'))
const DB={prepare(q){const st=sql.prepare(q);let args=[];return {bind(...param){args=param;return this},first(){return st.get(...args)},run(){return {meta:st.run(...args)}}}}}
const guest=crypto.randomUUID()
async function api(action,payload,guestId=guest,expected=200,session=''){
 const req=new Request('https://example.invalid/api/'+action,{method:payload?'POST':'GET',body:payload&&JSON.stringify(payload),headers:{'X-SD-Staff':session,'X-SD-Guest':guestId,'Content-Type':'application/json'}})
 const res=await app.fetch(req,{DB,MANAGER_RECOVERY:createHash('sha256').update('test-recover').digest('hex')+':'+(Date.now()+60000),OWNER_CODE_HASH:createHash('sha256').update('local-preview-only').digest('hex')})
 assert.equal(res.status,expected);return res.json()
}
const first=await api('state')
assert.equal(first.dishes.length,12)
assert.equal(first.staff,undefined)
assert.equal(first.visits.length,0)
const f={table:5,token:crypto.randomUUID(),items:[{id:1,qty:2,price:24000}],cgst:250,sgst:250}
await api('place',f)
await api('place',f)
assert.equal((await api('state')).visits[0].total,50400)
assert.equal((await api('state',undefined,crypto.randomUUID())).visits.length,0)
await api('place',{...f,token:crypto.randomUUID()},crypto.randomUUID(),409)
await api('advance',{id:1,status:'accepted'},guest,401)
await api('collect',{},guest,401)
await api('staff',{},guest,401)
console.log('Guest API checks passed.')
assert.equal(first.guest_only,false)
const owner={email:"tester@example.org",password:"ExamplePass456!",confirm:"ExamplePass456!",code:"local-preview-only"}
await api("login",{username:"manager",password:"InvalidExample123"},guest,403)
await api("setup-manager",{...owner,code:"wrong"},guest,403)
await api("setup-manager",{...owner,confirm:"different"},guest,400)
const setup=await api("setup-manager",owner)
assert.equal(setup.me.role,"manager")
await api("setup-manager",owner,guest,409)
await api("login",{username:"manager",password:"InvalidExample123"},guest,401)
await api("login",{username:"cashier",password:"InvalidExample123"},guest,401)
await api("login",{username:owner.email,password:owner.password})
console.log("One-time manager setup passed")
const reset={...owner,email:"new@example.org",code:"test-recover",password:"DifferentExample123",confirm:"DifferentExample123"}
await api("recover-manager",{...reset,code:"wrong"},guest,403)
await api("recover-manager",reset)
await api("recover-manager",reset,guest,403)
await api("login",{username:owner.email,password:owner.password},guest,401)
for(let i=0;i<2;i++)assert.equal((await api("login",{username:reset.email,password:reset.password},crypto.randomUUID())).me.role,"manager")
console.log("Recovery and independent device sign-ins passed")
const auth=(await api("login",{username:reset.email,password:reset.password})).session
const bank={current:reset.password,holder:"Test only",bank_name:"Demo",ifsc:"DEMO0123456",account:"001234567",enabled:false}
await api("bank",bank,guest,401)
await api("bank",{...bank,ifsc:"bad"},guest,400,auth)
await api("bank",{...bank,current:"Incorrect123"},guest,400,auth)
await api("bank",bank,guest,200,auth)
const order=(await api("state")).visits[0].orders[0]
for(const status of ["accepted","preparing","ready","served"]) await api("advance",{id:order.id,status},guest,200,auth)
const bill=(await api("state")).visits[0]
await api("request",{id:bill.id,version:bill.version})
assert.equal((await api("state")).bank,undefined)
await api("bank",{...bank,enabled:true},guest,200,auth)
const own=await api("state")
assert.equal(own.bank.account,bank.account)
assert.equal(own.visits[0].due,bill.due)
assert.equal(own.visits[0].state,"requested")
assert.equal((await api("state",undefined,crypto.randomUUID())).bank,undefined)
await api("bank",{current:bank.current,clear:true},guest,200,auth)
assert.equal((await api("state")).bank,undefined)
console.log("Manual bank details and guest privacy passed")
const activeBank={...bank,enabled:true,upi:'sample@demo'}
await api("bank",activeBank,guest,200,auth)
const begin={id:bill.id,version:own.visits[0].version,amount:bill.due,holder:bank.holder,upi:activeBank.upi,checked:true}
await api("upi-start",begin,guest,401)
await api("upi-start",begin,guest,200,auth)
const waiting=(await api("state")).visits[0]
assert.equal(waiting.manual.upi,activeBank.upi)
assert.equal(waiting.state,"requested")
const confirmCredit={...begin,version:waiting.version,tr:waiting.manual.tr,reference:"123456789012"}
await api("pay",{...confirmCredit,method:"upi",token:crypto.randomUUID()},guest,409)
await api("qr-create",confirmCredit,guest,409)
await api("upi-confirm",confirmCredit,guest,401)
await api("upi-confirm",{...confirmCredit,checked:false},guest,409,auth)
await api("upi-confirm",confirmCredit,guest,200,auth)
await api("upi-confirm",confirmCredit,guest,409,auth)
const credited=(await api("state")).visits[0]
assert.equal(credited.payments[0].mode,"manual")
assert.equal(credited.due,0)
console.log("Manual UPI and payment isolation passed")
