export async function withLockedRow(pool, selectQuery, parameters, operation) {
  if (typeof operation !== 'function') throw new TypeError('A row-lock operation is required.');
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query('BEGIN');
    transactionOpen = true;
    const selected = await client.query(selectQuery, parameters);
    if (!selected.rowCount) {
      await client.query('ROLLBACK');
      transactionOpen = false;
      return { locked: false };
    }

    const value = await operation(client, selected.rows[0]);
    await client.query('COMMIT');
    transactionOpen = false;
    return { locked: true, value };
  } catch (error) {
    if (transactionOpen) await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
