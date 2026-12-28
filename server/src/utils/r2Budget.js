const mongoose = require('mongoose');

// Three UTC calendar months can overlap one billing cycle. Keep headroom for that overlap.
const CLASS_A_LIMIT = 325_000;
// Leave room for one R2 read per request on the single Free Workers account.
const CLASS_B_LIMIT = process.env.R2_DIRECT_PLAYBACK === 'true' ? 2_200_000 : 3_250_000;
const STORAGE_LIMIT = 9_000_000_000;

function budgetError(message) {
  return Object.assign(new Error(message), { status: 503 });
}

async function reserve(collection, id, field, amount, limit) {
  await collection.updateOne({ _id: id }, { $setOnInsert: { [field]: 0 } }, { upsert: true });
  const result = await collection.updateOne(
    { _id: id, [field]: { $lte: limit - amount } },
    { $inc: { [field]: amount } }
  );
  if (!result.matchedCount) throw budgetError('Scope reached its R2 ' + field + ' limit');
}

module.exports = function createR2Budget(scope, listExistingBytes) {
  let initialized;
  return async function reserveR2Request(type, bytes = 0) {
    const collection = mongoose.connection.db.collection('r2budgets');
    const month = new Date().toISOString().slice(0, 7);
    if (type === 'read') {
      await reserve(collection, scope + ':read:' + month, 'reads', 1, CLASS_B_LIMIT);
      return;
    }

    if (bytes) {
      const id = scope + ':storage';
      initialized ||= (async () => {
        if (await collection.findOne({ _id: id })) return;
        const existingBytes = await listExistingBytes();
        await collection.updateOne(
          { _id: id }, { $setOnInsert: { bytes: existingBytes } }, { upsert: true }
        );
      })().catch((error) => {
        initialized = undefined;
        throw error;
      });
      await initialized;
      // Keep reservations after deletes and failures. This bounds all bytes ever accepted.
      await reserve(collection, id, 'bytes', bytes, STORAGE_LIMIT);
    }
    await reserve(collection, scope + ':write:' + month, 'writes', 1, CLASS_A_LIMIT);
  };
};
