const RECORDS={
  info:{table:'information_items',statuses:['approved']},
  announcement:{table:'announcements',statuses:['approved','scheduled']}
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function retryTtsRecord(pool,kind,{id,companyId,userId}={}){
  const record=RECORDS[kind];
  if(!record)throw new TypeError('Unsupported TTS record type.');
  for(const [value,label] of [[id,'TTS record ID'],[companyId,'Company ID'],[userId,'User ID']]){
    if(!UUID.test(String(value||'')))throw new TypeError(label+' must be a UUID.');
  }
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const found=await client.query(`SELECT status,audio_files,(tts_claim_token IS NOT NULL AND tts_claimed_at>=NOW()-INTERVAL '10 minutes') AS in_progress FROM ${record.table} WHERE id=$1 AND company_id=$2 FOR UPDATE`,[id,companyId]);
    if(!found.rowCount){await client.query('ROLLBACK');return{status:'not_found'};}
    const row=found.rows[0];
    if(!record.statuses.includes(row.status)){await client.query('ROLLBACK');return{status:'not_retryable'};}
    if(row.in_progress){await client.query('ROLLBACK');return{status:'in_progress'};}
    const files=row.audio_files&&typeof row.audio_files==='object'?row.audio_files:{};
    if(['tg','ru','en'].every(language=>typeof files[language]==='string'&&files[language])){await client.query('ROLLBACK');return{status:'ready'};}
    const updated=await client.query(`UPDATE ${record.table} SET audio_files='{}'::jsonb,tts_attempts=0,tts_retry_at=NULL,tts_last_error=NULL,tts_claim_token=NULL,tts_claimed_at=NULL WHERE id=$1 AND company_id=$2 RETURNING id`,[id,companyId]);
    if(!updated.rowCount){await client.query('ROLLBACK');return{status:'not_found'};}
    await client.query("INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id,details) VALUES($1,$2,'tts.retry_requested',$3,$4,$5::jsonb)",[userId,companyId,kind,id,JSON.stringify({kind})]);
    await client.query('COMMIT');
    return{status:'queued'};
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    throw error;
  }finally{client.release();}
}
