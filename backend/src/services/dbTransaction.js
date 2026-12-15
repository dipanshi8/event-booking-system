/**
 * Transaction runner with transient-failure retry.
 *
 * MongoDB aborts a multi-document transaction with a transient error class
 * (WriteConflict / TransientTransactionError / UnknownTransactionCommitResult)
 * whenever it contends with a concurrent transaction on the same document.
 * The server explicitly expects the client to retry the whole transaction in
 * that case; surfacing the abort as an application error would turn harmless
 * contention under load into spurious 500s (observed with parallel bookings
 * on a single hot Event document).
 *
 * The runner therefore:
 *   - opens one session
 *   - repeatedly: startTransaction -> work(session) -> commitTransaction
 *   - on a transient error: abort, small linear backoff, retry the whole body
 *   - on any other error: abort once, end the session, rethrow unchanged
 *
 * Requirements: 18.1–18.3 (transactional booking/cancellation/event writes
 * must succeed under concurrent load without corrupting seat accounting).
 */

import mongoose from 'mongoose';

const TRANSIENT_MESSAGE_PATTERNS = [
  /write conflict/i,
  /transient transaction/i,
  /transaction aborted/i,
  /no such transaction/i,
  /unknown transaction commit/i,
  /transaction too old/i,
  /snapshot too old/i,
];

/** MongoDB error codes for retryable transaction failures. */
const TRANSIENT_ERROR_CODES = new Set([112 /* WriteConflict */, 242 /* TxnTooOld */]);

function hasTransientLabel(err) {
  const labels = err?.errorLabels;
  return (
    Array.isArray(labels) &&
    (labels.includes('TransientTransactionError') ||
      labels.includes('UnknownTransactionCommitResult'))
  );
}

/**
 * True when the error is a transient transaction failure the server expects
 * the client to retry (contention, not an application-level rejection).
 */
export function isTransientTransactionError(err) {
  if (!err) return false;
  if (TRANSIENT_ERROR_CODES.has(err.code)) return true;
  if (hasTransientLabel(err)) return true;
  if (err.name === 'MongoServerError' && typeof err.message === 'string') {
    return TRANSIENT_MESSAGE_PATTERNS.some((pattern) => pattern.test(err.message));
  }
  return false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute `work(session)` inside a transaction, retrying the entire body on
 * transient transaction errors.
 *
 * @param {(session: object) => Promise<T>} work - transaction body
 * @param {object} [options]
 * @param {number} [options.retries]     - max retry attempts after the first try
 * @param {number} [options.backoffMs]  - base backoff, linear per attempt
 * @returns {Promise<T>} whatever `work` resolves with
 * @throws whatever `work` (or commit) last threw, once retries are exhausted
 *         or the error is not transient
 */
export async function runInTransaction(work, { retries = 6, backoffMs = 25 } = {}) {
  const session = await mongoose.startSession();

  for (let attempt = 0; ; attempt++) {
    session.startTransaction();
    try {
      const result = await work(session);
      await session.commitTransaction();
      session.endSession();
      return result;
    } catch (err) {
      // Abort is best-effort: the transaction may already be aborted by the
      // server, which makes abortTransaction itself throw NoSuchTransaction.
      try {
        await session.abortTransaction();
      } catch {
        /* already aborted */
      }

      if (attempt < retries && isTransientTransactionError(err)) {
        await sleep(backoffMs * (attempt + 1));
        continue;
      }

      session.endSession();
      throw err;
    }
  }
}
