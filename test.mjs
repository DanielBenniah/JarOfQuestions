import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createJarServer} from './server.mjs';

const dir = mkdtempSync(join(tmpdir(),'jar-'));
let server, base;
async function start() {
  server = createJarServer(join(dir,'test.sqlite')).listen(0,'127.0.0.1');
  await once(server,'listening');
  base = 'http://127.0.0.1:'+server.address().port;
}
async function stop(){
  server.close();
  await once(server,'close');
}
async function api(route,key='',data={},status=200) {
  const res = await fetch(base+'/api/'+route,{method:'POST',headers:{
    Authorization:'Bearer '+key,'Content-Type':'application/json'
  },body:JSON.stringify(data)});
  assert.equal(res.status,status);
  return res.json();
}
try {
  await start();
  const {host,guest} = await api('create');
  await api('state','wrong',{},403);
  await api('add',guest,{question:'  '},400);
  await api('add',host,{question:'A'});
  await api('add',guest,{question:'B',role:'Daniel'});
  await api('draw',guest,{revision:0},403);
  const expected = {revision:0,total:2,drawn:0,daniel:1,ivanna:1,current:null};
  assert.deepEqual(await api('state',host),{role:'Daniel',...expected});
  assert.deepEqual(await api('state',guest),{role:'Ivanna',...expected});
  assert.equal((await api('state',(await api('create')).host)).total,0);
  await stop();
  await start();
  const first = await api('draw',host,{revision:0});
  assert.equal(first.current,(await api('state',guest)).current);
  await api('draw',host,{revision:0},409);
  const second = await api('draw',host,{revision:1});
  assert.deepEqual([first.current,second.current].sort(),['A','B']);
  assert.equal((await api('draw',host,{revision:2,restart:true})).drawn,1);
  for (const path of ['/.git/config','/.data/jar.sqlite','/server.mjs']) {
    assert.equal((await fetch(base+path)).status,404);
  }
  console.log('Passed: access, counts, hidden prompts, isolation, restart, draws, static file restrictions');
} finally {
  if (server?.listening) await stop();
  rmSync(dir,{recursive:true});
}
