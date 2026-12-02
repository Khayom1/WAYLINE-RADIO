import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIT_OFFSET_MAX, AUDIT_PAGE_SIZE_DEFAULT, AUDIT_PAGE_SIZE_MAX, parseAuditPagination } from '../apps/api/src/audit-pagination.js';

const params=value=>new URLSearchParams(value);

test('audit pagination defaults and accepts bounded integer windows',()=>{
  assert.deepEqual(parseAuditPagination(params('')),{valid:true,limit:50,offset:0});
  assert.deepEqual(parseAuditPagination(params('limit=100&offset=5000')),{valid:true,limit:100,offset:5000});
  assert.equal(AUDIT_PAGE_SIZE_DEFAULT,50);
  assert.equal(AUDIT_PAGE_SIZE_MAX,100);
  assert.equal(AUDIT_OFFSET_MAX,5000);
});

test('audit pagination rejects non-integer, negative and unbounded inputs',()=>{
  for(const value of ['limit=0','limit=101','limit=1.5','limit=NaN','limit=-1','offset=-1','offset=5001','offset=1.2','offset=Infinity']){
    assert.equal(parseAuditPagination(params(value)).valid,false,value);
  }
});
