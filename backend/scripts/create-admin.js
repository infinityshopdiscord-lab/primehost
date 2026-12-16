require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();
(async () => {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const username = String(process.env.ADMIN_USERNAME || 'primeadmin').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 12 characters).');
  const hash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({ where: { email }, update: { password: hash, role: 'admin', isDisabled: false }, create: { email, username, password: hash, role: 'admin' } });
  console.log(`Administrator ready: ${user.email}`);
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
