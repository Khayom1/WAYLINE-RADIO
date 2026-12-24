// Pure schedule definition / preview contract. Never starts a broadcaster,
// grants rights, writes a database, or substitutes for API authorization.
const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
const MAX_RULES = 256;
const weekday = new Map(["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((day,i)=>[day,i+1]));
const validated = new WeakMap();

export class ProgrammeValidationError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProgrammeValidationError";
    this.code = code;
    this.details = Object.freeze({...details});
  }
}
const fail = (code,details) => { throw new ProgrammeValidationError(code,details); };
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const integer = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;

function timezoneFormatter(timeZone) {
  if (typeof timeZone !== 'string' || timeZone.length > 80 ||
      !(timeZone === 'UTC' || /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/.test(timeZone))) {
    fail('invalid_timezone');
  }
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone, weekday:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
    });
  } catch {
    fail('invalid_timezone');
  }
}

/**
 * Validate a preview against station/category rows obtained from an already
 * authorized company scope, and an expected stored revision. It does not
 * authorize the caller. Empty programs are intentionally unscheduled.
 */
export function validateWeeklyProgramme(draft, scope) {
  if (!scope || !identifier(scope.companyId) || !scope.station ||
      !identifier(scope.station.id) || scope.station.company_id !== scope.companyId ||
      !Array.isArray(scope.categories) || !integer(scope.expectedRevision,0,Number.MAX_SAFE_INTEGER)) {
    fail('invalid_scope');
  }
  if (!draft || draft.companyId !== scope.companyId || draft.stationId !== scope.station.id) {
    fail('scope_mismatch');
  }
  if (!integer(draft.revision,0,Number.MAX_SAFE_INTEGER) || draft.revision !== scope.expectedRevision) {
    fail('stale_revision');
  }
  const formatter = timezoneFormatter(draft.timeZone);
  if (!Array.isArray(draft.rules) || draft.rules.length > MAX_RULES) fail('invalid_rules');
  const categories = new Set(scope.categories.filter(c=>c && c.company_id===scope.companyId && identifier(c.id)).map(c=>c.id));
  const seen = new Set(), segments = [];
  const rules = draft.rules.map(rule=>{
    if (!rule || !identifier(rule.id) || seen.has(rule.id)) fail('invalid_rule_id');
    seen.add(rule.id);
    if (!integer(rule.weekday,1,7) || !integer(rule.startMinute,0,MINUTES_PER_DAY-1) ||
        !integer(rule.durationMinutes,1,MINUTES_PER_DAY) || typeof rule.enabled !== 'boolean') {
      fail('invalid_rule_window',{ruleId:rule.id});
    }
    if (!identifier(rule.categoryId) || !categories.has(rule.categoryId)) {
      // Never echo a foreign/unverified category identifier.
      fail('category_outside_scope',{ruleId:rule.id});
    }
    const normalized = Object.freeze({
      id:rule.id, weekday:rule.weekday, startMinute:rule.startMinute,
      durationMinutes:rule.durationMinutes, categoryId:rule.categoryId, enabled:rule.enabled
    });
    if (normalized.enabled) {
      const begin = (normalized.weekday - 1) * MINUTES_PER_DAY + normalized.startMinute;
      const end = begin + normalized.durationMinutes;
      segments.push({begin,end:Math.min(end,MINUTES_PER_WEEK),rule:normalized});
      if (end > MINUTES_PER_WEEK) segments.push({begin:0,end:end-MINUTES_PER_WEEK,rule:normalized});
    }
    return normalized;
  });
  segments.sort((a,b)=>a.begin-b.begin || a.end-b.end);
  for (let i=1;i<segments.length;i++) {
    if (segments[i].begin < segments[i-1].end) {
      fail('overlapping_windows',{firstRuleId:segments[i-1].rule.id,secondRuleId:segments[i].rule.id});
    }
  }
  const plan = Object.freeze({
    companyId:draft.companyId,stationId:draft.stationId,revision:draft.revision,
    timeZone:formatter.resolvedOptions().timeZone,rules:Object.freeze(rules)
  });
  validated.set(plan,{formatter,segments});
  return plan;
}

/** Preview the requested category for an actual UTC instant; does not select a track. */
export function programmeAt(plan, instantMs) {
  const state = validated.get(plan);
  if (!state) fail('unvalidated_programme');
  if (!Number.isSafeInteger(instantMs) || !Number.isFinite(new Date(instantMs).getTime())) {
    fail('invalid_instant');
  }
  const parts = Object.fromEntries(state.formatter.formatToParts(new Date(instantMs)).map(p=>[p.type,p.value]));
  const day = weekday.get(parts.weekday);
  const hour = Number(parts.hour), minute = Number(parts.minute);
  if (!day || !integer(hour,0,23) || !integer(minute,0,59)) fail('invalid_local_time');
  const localMinute = hour * 60 + minute;
  const weekMinute = (day-1)*MINUTES_PER_DAY+localMinute;
  const matched = state.segments.find(window=>window.begin<=weekMinute && weekMinute<window.end);
  const common = {companyId:plan.companyId,stationId:plan.stationId,revision:plan.revision,
    timeZone:plan.timeZone,localWeekday:day,localMinute,instantMs};
  return Object.freeze(matched ? {...common,kind:'scheduled',ruleId:matched.rule.id,categoryId:matched.rule.categoryId}
    : {...common,kind:'unscheduled',ruleId:null,categoryId:null});
}
