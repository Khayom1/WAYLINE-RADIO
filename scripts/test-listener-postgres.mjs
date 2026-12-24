import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readdir,copyFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Pool} from 'pg';
import {migrateDatabase} from '../apps/api/src/migrations.js';

// Deliberately ignore DATABASE_URL and all production connection parameters.
// Only a fresh, loopback, explicitly enabled fixture database is accepted.
const port=Number(process.env.WAYLINE_FIXTURE_PG_PORT);
assert.equal(process.env.WAYLINE_TEST_POSTGRES,'1','fixture opt-in required');
assert.ok(Number.isInteger(port)&&port>0&&port<=65535,'valid loopback fixture port required');
const pool=new Pool({
  host:'127.0.0.1',port,database:'wayline_fixture',user:'wayline_fixture',
  password:'wayline-fixture-only',connectionTimeoutMillis:5000,statement_timeout:15000,max:2
});
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const oldRoot=await mkdtemp(join(tmpdir(),'wayline-old-migrations-'));
const migrationDir=join(root,'database','migrations');
const oldMigrationDir=join(oldRoot,'database','migrations');
const q=(sql,params=[])=>pool.query(sql,params);

try{
  const existing=await q("SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema='public'");
  assert.equal(existing.rows[0].n,0,'refusing any nonempty database');
  await mkdir(oldMigrationDir,{recursive:true});
  for(const file of (await readdir(migrationDir)).filter(x=>/^\d{3,}_[a-z0-9_-]+\.sql$/i.test(x)&&Number(x.split('_')[0])<16)){
    await copyFile(join(migrationDir,file),join(oldMigrationDir,file));
  }
  await migrateDatabase(pool,oldRoot);
  const oldColumn=await q("SELECT 1 FROM information_schema.columns WHERE table_name='station_listen_sessions' AND column_name='measurement_kind'");
  assert.equal(oldColumn.rowCount,0,'fixture must exercise an actual upgrade from the historical schema');
  const companyA=(await q("INSERT INTO companies(name,slug) VALUES ('Fixture A','fixture-measurement-a') RETURNING id")).rows[0].id;
  const companyB=(await q("INSERT INTO companies(name,slug) VALUES ('Fixture B','fixture-measurement-b') RETURNING id")).rows[0].id;
  const stationA=(await q("INSERT INTO stations(company_id,name,slug) VALUES ($1,'Fixture A radio','fixture-a-radio') RETURNING id",[companyA])).rows[0].id;
  const stationB=(await q("INSERT INTO stations(company_id,name,slug) VALUES ($1,'Fixture B radio','fixture-b-radio') RETURNING id",[companyB])).rows[0].id;
  const legacyId=(await q("INSERT INTO station_listen_sessions(station_id,started_at,ended_at) VALUES($1,NOW()-INTERVAL '10 minutes',NOW()-INTERVAL '9 minutes') RETURNING id",[stationA])).rows[0].id;
  await migrateDatabase(pool,root);
  assert.equal((await q("SELECT measurement_kind FROM station_listen_sessions WHERE id=$1",[legacyId])).rows[0].measurement_kind,'legacy_connection');
  await migrateDatabase(pool,root); // migration checksums/idempotence
  await q("INSERT INTO station_listen_sessions(station_id,started_at,ended_at,measurement_kind) VALUES($1,NOW()-INTERVAL '5 minutes',NOW()-INTERVAL '3 minutes','payload_forwarded'),($2,NOW()-INTERVAL '7 minutes',NOW()-INTERVAL '6 minutes','payload_forwarded')",[stationA,stationB]);
  await assert.rejects(()=>q("INSERT INTO station_listen_sessions(station_id,measurement_kind) VALUES($1,'invalid')",[stationA]),e=>e.code==='23514');
  await q("INSERT INTO station_listen_sessions(station_id,started_at,last_seen_at,measurement_kind) VALUES($1,NOW()-INTERVAL '1 minute',NOW(),'payload_forwarded'),($1,NOW()-INTERVAL '20 minutes',NOW()-INTERVAL '20 minutes','legacy_connection')",[stationA]);

  // Execute the exact production aggregate SQL from the composed server source.
  // No server, broadcaster, provider, network media or listener is started.
  const server=await readFile(join(root,'apps/api/src/server.js'),'utf8');
  const sql=prefix=>{
    const lines=server.split('\n').filter(line=>line.trimStart().startsWith('"'+prefix));
    assert.equal(lines.length,1,'could not uniquely identify production SQL '+prefix);
    return JSON.parse(lines[0].trim().replace(/,$/,''));
  };
  const summarySql=sql('WITH active_sessions AS');
  const dailySql=sql('WITH date_range AS');
  const a=(await q(summarySql,[companyA,7])).rows;
  assert.equal(a.length,1);assert.equal(a[0].id,stationA);
  assert.equal(a[0].sessions,2);
  assert.equal(a[0].payload_sessions,1);
  assert.equal(a[0].legacy_connection_sessions,1);
  assert.equal(a[0].sessions_24h,2);
  assert.equal(Number(a[0].listening_seconds),180);
  assert.equal(a[0].active_listeners,1); // stale legacy active excluded
  const b=(await q(summarySql,[companyB,7])).rows;
  assert.equal(b.length,1);assert.equal(b[0].id,stationB);
  assert.equal(b[0].sessions,1);assert.equal(b[0].payload_sessions,1);assert.equal(b[0].legacy_connection_sessions,0);
  const daily=(await q(dailySql,[companyA,7])).rows;
  assert.equal(daily.length,7);assert.ok(daily.every(row=>row.station_id===stationA));
  assert.equal(daily.reduce((n,row)=>n+row.sessions,0),2);
  assert.equal(daily.reduce((n,row)=>n+row.payload_sessions,0),1);
  assert.equal(daily.reduce((n,row)=>n+row.legacy_connection_sessions,0),1);
  assert.equal(daily.reduce((n,row)=>n+Number(row.listening_seconds),0),180);
  assert.ok(daily.every(row=>row.sessions===row.payload_sessions+row.legacy_connection_sessions));
  const dailyB=(await q(dailySql,[companyB,7])).rows;
  assert.equal(dailyB.reduce((n,row)=>n+row.sessions,0),1);
  assert.ok(dailyB.every(row=>row.station_id===stationB));
  console.log('PASS: actual PostgreSQL migration upgrade, legacy retention, kind constraint, mixed counts/durations, active freshness, UTC rows, and tenant isolation');
}finally{
  await pool.end();
  await rm(oldRoot,{recursive:true,force:true});
}
