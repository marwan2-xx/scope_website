const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');

async function makeAdmin() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || process.argv.length !== 3) {
    throw new Error('Usage: npm run make-admin -- account@example.com');
  }
  await connectDB();
  const result = await User.updateOne({ email }, { $set: { role: 'admin' } });
  if (!result.matchedCount) throw new Error('No Scope account found for that email');
  console.log(result.modifiedCount ? 'Account promoted to admin.' : 'Account is already an admin.');
}

makeAdmin().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
