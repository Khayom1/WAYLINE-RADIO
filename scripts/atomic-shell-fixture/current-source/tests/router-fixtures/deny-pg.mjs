// Local HTTP-only fixture. Never connect to a database or emulate SQL success.
export class Pool {
  on() {}
  async end() {}
  async query() { console.error('UNEXPECTED fixture database query'); throw Error('UNEXPECTED fixture database query'); }
  async connect() { console.error('UNEXPECTED fixture database connection'); throw Error('UNEXPECTED fixture database connection'); }
}
