// Synthetic one-query adapter for actual HTTP catalog routing, never a database.
// The exact query and all other SQL/connection requests are independently gated.
const query='SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.slug AS company_slug,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.is_active AND c.is_active ORDER BY c.name';
export class Pool {
 on(){}
 async end(){}
 async query(sql,params){
  if(sql!==query||params!==undefined){console.error('UNEXPECTED fixture database query');throw Error('UNEXPECTED fixture database query');}
  if(process.env.WAYLINE_SYNTHETIC_CATALOG_FAIL==='true')throw Error('Synthetic catalog failure');
  return {rowCount:1,rows:[{name:'Synthetic Alpha',slug:'alpha',description:'Fixture only',stream_url:'',company_name:'Synthetic Road',company_slug:'road',default_language:'en',enabled_languages:['en']}]};
 }
 async connect(){console.error('UNEXPECTED fixture database connection');throw Error('UNEXPECTED fixture database connection');}
}
