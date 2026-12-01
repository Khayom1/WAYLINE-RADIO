const CONFLICT_CODES = new Set(['23505', '23503', '23P01']);
const INPUT_CODES = new Set(['22P02', '22001', '22007', '22008', '23502', '23514']);
const UNAVAILABLE_CODES = new Set(['40001', '40P01', '53300', '57P01', '57P02', '57P03', 'ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE']);

function explicitStatus(error) {
  const value = Number(error?.status);
  return Number.isInteger(value) && value >= 400 && value <= 599 ? value : 0;
}

export function apiErrorResponse(error, { production = false } = {}) {
  const status = explicitStatus(error);
  if (status) {
    return {
      status,
      message: production && status >= 500
        ? 'Internal server error.'
        : String(error?.message || 'Request failed.')
    };
  }

  const code = String(error?.code || error?.cause?.code || '');
  if (CONFLICT_CODES.has(code)) {
    return { status: 409, message: 'The requested change conflicts with existing data.' };
  }
  if (INPUT_CODES.has(code)) {
    return { status: 400, message: 'The supplied data is invalid.' };
  }
  if (UNAVAILABLE_CODES.has(code) || code.startsWith('08')) {
    return { status: 503, message: 'A required service is temporarily unavailable.' };
  }

  return {
    status: 500,
    message: production ? 'Internal server error.' : String(error?.message || 'Internal server error.')
  };
}
