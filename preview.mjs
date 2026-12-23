import { DatabaseSync } from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import app from './dist/server/index.js'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_restaurant.sql','utf8'))
const DB={prepare(q){const st=sql.prepare(q);let args=[];return {bind(...param){args=param;return this},first(){return st.get(...args)},run(){return {meta:st.run(...args)}}}}}
createServer(async(req,res)=>{
 const chunks=[];for await(const chunk of req)chunks.push(chunk)
 const options={method:req.method,headers:req.headers}
 if(chunks.length)options.body=Buffer.concat(chunks)
 const response=await app.fetch(new Request("http://127.0.0.1:8794"+req.url,options),{DB,MANAGER_RECOVERY:createHash('sha256').update('test-recover').digest('hex')+':'+(Date.now()+60000),OWNER_CODE_HASH:createHash('sha256').update('local-preview-only').digest('hex')})
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
}).listen(8794,'127.0.0.1',()=>console.log('http://127.0.0.1:8794/'))
