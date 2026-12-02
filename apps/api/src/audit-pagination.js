export const AUDIT_PAGE_SIZE_DEFAULT=50;
export const AUDIT_PAGE_SIZE_MAX=100;
export const AUDIT_OFFSET_MAX=5000;

export function parseAuditPagination(searchParams){
  const rawLimit=searchParams.get('limit');
  const rawOffset=searchParams.get('offset');
  const limit=rawLimit===null?AUDIT_PAGE_SIZE_DEFAULT:Number(rawLimit);
  const offset=rawOffset===null?0:Number(rawOffset);
  if(!Number.isSafeInteger(limit)||limit<1||limit>AUDIT_PAGE_SIZE_MAX){
    return{valid:false,reason:'limit must be an integer between 1 and 100.'};
  }
  if(!Number.isSafeInteger(offset)||offset<0||offset>AUDIT_OFFSET_MAX){
    return{valid:false,reason:'offset must be an integer between 0 and 5000.'};
  }
  return{valid:true,limit,offset};
}
