import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {ApiError,fetchJson} from '../src/services/api-client';
import {recipeRequestWindow,sendRecipeRequest} from '../src/services/recipe-request-window';

test('a provider 503 stays identifiable, prevents an immediate repeat and permits a later manual request',async t=>{
 const server=createServer((_,response)=>{
  response.writeHead(502,{'Content-Type':'application/json','X-Gemini-HTTP-Status':'503'});
  response.end(JSON.stringify({code:'GEMINI_SERVER',message:'Gemini reported a server error.'}));
 });
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 t.after(()=>server.close());
 const address=server.address();assert.ok(address&&typeof address!=='string');
 const clock=t.mock.method(Date,'now',()=>100000);
 let calls=0;
 const send=()=>{calls++;return fetchJson('http://127.0.0.1:'+address.port,{method:'POST'});};
 const changed=()=>{};
 await assert.rejects(sendRecipeRequest('recipe-test',send,changed),/temporarily unavailable \(503\)/);
 assert.equal(recipeRequestWindow('recipe-test').seconds,30);
 await sendRecipeRequest('recipe-test',send,changed);
 assert.equal(calls,1);
 clock.mock.mockImplementation(()=>130000);
 assert.equal(recipeRequestWindow('recipe-test').seconds,0);
 assert.equal(calls,1);
 assert.equal(await sendRecipeRequest('recipe-test',async()=>{calls++;return 'draft';},changed),'draft');
 assert.equal(calls,2);
});

test('overlapping recipe and week requests share a gate even after 30 seconds; other accounts remain independent',async t=>{
 let now=1000; t.mock.method(Date,'now',()=>now);
 let finish!:()=>void;
 const first=sendRecipeRequest('slow-account',()=>new Promise<void>(resolve=>{finish=resolve;}),()=>{});
 now+=60000;
 assert.equal(recipeRequestWindow('slow-account').pending,true);
 await sendRecipeRequest('slow-account',async()=>assert.fail('overlapping dispatch'),()=>{});
 assert.equal(await sendRecipeRequest('other-account',async()=>'draft',()=>{}),'draft');
 finish();await first;
 assert.deepEqual(recipeRequestWindow('slow-account'),{pending:false,seconds:0});
});

test('a local cooldown from another tab is recoverable and a provider quota failure keeps its own error',async()=>{
 const changed=()=>{};
 await sendRecipeRequest('other-tab',async()=>{throw new ApiError(429,'Wait before generating another recipe.','TOO_MANY_REQUESTS');},changed);
 assert.ok(recipeRequestWindow('other-tab').seconds>0);
 const quota=new ApiError(429,'Gemini reported a quota or rate limit.','GEMINI_QUOTA',429);
 await assert.rejects(sendRecipeRequest('quota-account',async()=>{throw quota;},changed),e=>e===quota);
});
