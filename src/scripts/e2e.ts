/**
 * End-to-end API test of the complete user journey (spec section 17) plus negative cases.
 *
 * Self-contained: boots an ephemeral in-memory MongoDB replica set, seeds it, starts the API on a
 * random port and drives it over real HTTP with cookie-based auth. Run: `npm run test:e2e`.
 */
import type { AddressInfo } from 'net';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Configure the environment BEFORE importing app modules (config is read at import time).
Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'e2e-test-secret-value-0123456789abcdef',
  JWT_REFRESH_SECRET: 'e2e-test-refresh-secret-0123456789abcdef',
  SMTP_HOST: '',
  DEV_OTP_IN_RESPONSE: 'true',
  RATE_LIMIT_AUTH_MAX: '1000',
  RATE_LIMIT_GLOBAL_MAX: '10000',
});

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, cond: unknown, extra?: unknown) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  ✗ ${name}`, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : '');
  }
}

/** Minimal HTTP client with a per-user cookie jar. */
class Client {
  private cookies = new Map<string, string>();
  constructor(private base: string) {}

  async req(method: string, url: string, body?: unknown, opts: { form?: FormData; raw?: boolean; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { ...opts.headers };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    let payload: FormData | string | undefined;
    if (opts.form) payload = opts.form;
    else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(this.base + url, { method, headers, body: payload });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, ...v] = pair.split('=');
      const value = v.join('=');
      if (!value || /Expires=Thu, 01 Jan 1970/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, value);
    }
    if (opts.raw) return { status: res.status, headers: res.headers, buffer: Buffer.from(await res.arrayBuffer()), json: undefined as any };
    const json = (await res.json().catch(() => ({}))) as any;
    return { status: res.status, headers: res.headers, buffer: Buffer.alloc(0), json };
  }
  raw = (u: string) => this.req('GET', u, undefined, { raw: true });
  get = (u: string) => this.req('GET', u);
  post = (u: string, b?: unknown) => this.req('POST', u, b ?? {});
  put = (u: string, b?: unknown) => this.req('PUT', u, b ?? {});
  del = (u: string) => this.req('DELETE', u);
}

async function main() {
  console.log('Starting ephemeral MongoDB replica set...');
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  const { connectDatabase, disconnectDatabase, supportsTransactions } = await import('../config/database.js');
  await connectDatabase(replSet.getUri('cn-e2e'));
  const { seedDatabase } = await import('./seed.js');
  await seedDatabase({ log: false });
  const { createApp } = await import('../app.js');
  const { buildPdf } = await import('../utils/simplePdf.js');
  const { TransactionModel, UserModel, NoteModel } = await import('../models/index.js');

  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const anon = new Client(base);

  try {
    check('MongoDB transactions are available (replica set)', supportsTransactions());

    // ---------------------------------------------------------------- 1-3. Student registration
    console.log('\n1-3. Student registers, verifies OTP, logs in');
    const ananya = new Client(base);
    const email = 'ananya.gupta@example.com';
    const regBody = {
      name: 'Ananya Gupta',
      email,
      password: 'Secret123',
      confirmPassword: 'Secret123',
      designation: 'student',
      college: 'Riverside Institute of Technology',
      department: 'Computer Science',
      course: 'B.Tech CSE',
      academicYear: '2nd Year',
      admissionYear: 2024,
    };
    let r = await ananya.post('/auth/register', { ...regBody, confirmPassword: 'Mismatch1' });
    check('register rejects mismatched passwords (400)', r.status === 400, r.json);
    r = await ananya.post('/auth/register', { ...regBody, designation: 'student', course: undefined });
    check('register requires course for students (400)', r.status === 400, r.json);
    r = await ananya.post('/auth/register', regBody);
    check('register returns 201', r.status === 201, r.json);
    const devOtp: string = r.json.data?.devOtp;
    check('OTP is 6 digits (dev mode)', /^\d{6}$/.test(devOtp ?? ''), r.json.data);
    check('register response contains no password/hash', !JSON.stringify(r.json).match(/password|otpHash/i));

    r = await ananya.post('/auth/login', { email, password: 'Secret123' });
    check('login before verification is blocked (403 EMAIL_NOT_VERIFIED)', r.status === 403 && r.json.error?.code === 'EMAIL_NOT_VERIFIED', r.json);

    r = await ananya.post('/auth/resend-otp', { email });
    check('resend OTP within cooldown is rejected (429)', r.status === 429, r.json);

    const wrong = devOtp === '000000' ? '111111' : '000000';
    r = await ananya.post('/auth/verify-otp', { email, otp: wrong });
    check('wrong OTP rejected with attempts left', r.status === 400 && r.json.error?.details?.attemptsLeft === 4, r.json);
    r = await ananya.post('/auth/verify-otp', { email, otp: devOtp });
    check('correct OTP verifies the account', r.status === 200 && r.json.data?.user?.isEmailVerified === true, r.json);
    r = await ananya.post('/auth/verify-otp', { email, otp: devOtp });
    check('OTP cannot be reused', r.status === 409 || r.status === 400, r.json);

    r = await ananya.get('/auth/me');
    check('verified user is signed in via HTTP-only cookie', r.status === 200 && r.json.data.user.email === email, r.json);
    check('/auth/me never exposes password', !('password' in (r.json.data?.user ?? {})));
    r = await ananya.post('/auth/logout');
    r = await ananya.get('/auth/me');
    check('logout clears the session', r.status === 401, r.json);
    r = await ananya.post('/auth/login', { email, password: 'wrong-password1' });
    check('login with wrong password fails (401)', r.status === 401, r.json);
    r = await ananya.post('/auth/login', { email, password: 'Secret123' });
    check('login succeeds', r.status === 200, r.json);
    const ananyaId: string = r.json.data.user._id;

    // ---------------------------------------------------------------- 4. Upload a PDF note
    console.log('\n4. Student uploads a PDF note (+ file validation)');
    const pdf = buildPdf([{ kind: 'title', text: 'Discrete Mathematics - Graph Theory' }, { kind: 'text', text: 'Euler paths, Hamiltonian cycles and planar graphs.' }], 'e2e');
    const noteForm = () => {
      const f = new FormData();
      f.append('title', 'Discrete Mathematics - Graph Theory Notes');
      f.append('description', 'Euler and Hamiltonian paths, planar graphs, colouring.');
      f.append('subject', 'Discrete Mathematics');
      f.append('department', 'Computer Science');
      f.append('course', 'B.Tech CSE');
      f.append('academicYear', '2nd Year');
      f.append('semester', '3');
      return f;
    };
    let f = noteForm();
    f.append('file', new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'graph-theory.pdf');
    r = await anon.req('POST', '/notes', undefined, { form: f });
    check('anonymous upload rejected (401)', r.status === 401, r.json);

    f = noteForm();
    f.append('file', new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'graph-theory.pdf');
    r = await ananya.req('POST', '/notes', undefined, { form: f });
    check('PDF upload succeeds (201)', r.status === 201, r.json);
    const note = r.json.data?.note;
    check('note stores creator info + metadata', note?.creatorName === 'Ananya Gupta' && note?.creatorDesignation === 'student' && note?.fileType === 'pdf' && note?.semester === 3, note);
    check('note response hides internal storage key', note && !('storageKey' in note));
    const noteId: string = note._id;

    f = noteForm();
    f.append('file', new Blob([new Uint8Array(Buffer.from('MZ fake exe'))], { type: 'application/x-msdownload' }), 'virus.exe');
    r = await ananya.req('POST', '/notes', undefined, { form: f });
    check('unsupported file type rejected (400 INVALID_FILE_TYPE)', r.status === 400 && r.json.error?.code === 'INVALID_FILE_TYPE', r.json);

    f = noteForm();
    f.append('file', new Blob([new Uint8Array(Buffer.from('<html>'))], { type: 'text/html' }), 'fake.pdf');
    r = await ananya.req('POST', '/notes', undefined, { form: f });
    check('extension/content-type mismatch rejected (400)', r.status === 400, r.json);

    f = noteForm();
    f.append('file', new Blob([new Uint8Array(Buffer.alloc(21 * 1024 * 1024))], { type: 'application/pdf' }), 'huge.pdf');
    r = await ananya.req('POST', '/notes', undefined, { form: f });
    check('file over 20 MB rejected (413)', r.status === 413, r.json);

    f = noteForm();
    r = await ananya.req('POST', '/notes', undefined, { form: f });
    check('upload without a file rejected (400 FILE_REQUIRED)', r.status === 400 && r.json.error?.code === 'FILE_REQUIRED', r.json);

    // ---------------------------------------------------------------- 5-7. Another student explores
    console.log('\n5-7. Another student logs in, filters, opens and downloads the note');
    const aarav = new Client(base);
    r = await aarav.post('/auth/login', { email: 'aarav.sharma@example.com', password: 'Password@123' });
    check('seeded student logs in', r.status === 200, r.json);
    const aaravId: string = r.json.data.user._id;

    r = await aarav.get('/notes?department=Computer%20Science&academicYear=2nd%20Year&limit=50');
    const filtered = r.json.data?.notes ?? [];
    check('filter by department + academic year returns the new note', filtered.some((n: any) => n._id === noteId), filtered.length);
    check('all filtered notes match the filters', filtered.every((n: any) => n.department === 'Computer Science' && n.academicYear === '2nd Year'));
    r = await aarav.get('/notes?uploaderType=teacher&limit=50');
    check('teacher-uploads filter only returns teacher notes', r.json.data.notes.length > 0 && r.json.data.notes.every((n: any) => n.creatorDesignation === 'teacher'));
    r = await aarav.get('/notes?q=graph%20theory');
    check('search by title finds the note', r.json.data.notes.some((n: any) => n._id === noteId));
    r = await aarav.get('/notes?q=discrete');
    check('search by subject finds the note', r.json.data.notes.some((n: any) => n._id === noteId));
    r = await aarav.get('/notes?sort=downloads&limit=5');
    const dl = r.json.data.notes.map((n: any) => n.downloadCount);
    check('sort by most downloaded is descending', dl.every((v: number, i: number) => i === 0 || dl[i - 1] >= v), dl);
    check('pagination meta present', r.json.meta?.limit === 5 && r.json.meta.total >= 21, r.json.meta);
    r = await aarav.get('/notes?q=%5B(.*');
    check('regex special characters in search are safe', r.status === 200, r.json);

    r = await aarav.get(`/notes/${noteId}`);
    check('note detail loads with creator info', r.status === 200 && r.json.data.note.uploadedBy?.name === 'Ananya Gupta' && r.json.data.isOwner === false, r.json);
    check('note detail does not leak creator email', !JSON.stringify(r.json).includes(email));

    let raw = await anon.req('GET', `/notes/${noteId}/download`, undefined, { raw: true });
    check('anonymous download rejected (401)', raw.status === 401);
    raw = await aarav.req('GET', `/notes/${noteId}/preview`, undefined, { raw: true });
    check('preview served inline as PDF', raw.status === 200 && raw.headers.get('content-type') === 'application/pdf' && /^inline/.test(raw.headers.get('content-disposition') ?? ''));
    raw = await aarav.req('GET', `/notes/${noteId}/download`, undefined, { raw: true });
    check('download returns the exact file bytes', raw.status === 200 && raw.buffer.equals(pdf) && /^attachment/.test(raw.headers.get('content-disposition') ?? ''));
    r = await aarav.get(`/notes/${noteId}`);
    check('download count incremented', r.json.data.note.downloadCount === 1, r.json.data.note.downloadCount);

    // ---------------------------------------------------------------- 8-14. Buy me a chocolate
    console.log('\n8-14. Supporter sends 3 chocolates (₹30) through the mock payment');
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 3, amount: 50 });
    check('amount not matching quantity rejected (400)', r.status === 400, r.json);
    r = await aarav.post('/payments/create', { noteId, amount: 25 });
    check('amount not a multiple of ₹10 rejected (400)', r.status === 400, r.json);
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 0 });
    check('zero chocolates rejected (400)', r.status === 400, r.json);
    r = await ananya.post('/payments/create', { noteId, chocolateQuantity: 1 });
    check('creator cannot support their own note (400 SELF_SUPPORT)', r.status === 400 && r.json.error?.code === 'SELF_SUPPORT', r.json);
    r = await anon.post('/payments/create', { noteId, chocolateQuantity: 1 });
    check('anonymous payment rejected (401)', r.status === 401, r.json);

    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 3, amount: 30, message: 'Great notes!' });
    check('pending demo transaction created', r.status === 201 && r.json.data.transaction.paymentStatus === 'PENDING', r.json);
    const txn = r.json.data.transaction;
    check('server computed amount ₹30 for 3 chocolates', txn.amount === 30 && txn.chocolateQuantity === 3);
    check('transaction clearly marked simulated + DEMO reference', txn.isSimulated === true && /^DEMO-UPI/.test(txn.paymentReference) && /@demo-upi$/.test(txn.payeeVpa), txn);

    let creator = await UserModel.findById(ananyaId).lean();
    check('creator NOT credited while payment is pending', creator?.chocolateBalance === 0 && creator?.totalEarnings === 0, creator);

    r = await ananya.post(`/payments/${txn._id}/simulate-success`);
    check("another user can't complete someone else's payment (404)", r.status === 404, r.json);

    r = await aarav.post(`/payments/${txn._id}/simulate-success`);
    check('simulate success -> SUCCESS', r.status === 200 && r.json.data.transaction.paymentStatus === 'SUCCESS', r.json);
    r = await aarav.post(`/payments/${txn._id}/simulate-success`);
    check('duplicate success attempt rejected (409 ALREADY_PROCESSED)', r.status === 409 && r.json.error?.code === 'ALREADY_PROCESSED', r.json);
    r = await aarav.post(`/payments/${txn._id}/simulate-failure`);
    check('cannot fail an already-successful payment (409)', r.status === 409, r.json);

    creator = await UserModel.findById(ananyaId).lean();
    check('creator credited exactly 3 chocolates and ₹30', creator?.chocolateBalance === 3 && creator?.totalEarnings === 30, creator);
    const n1 = await NoteModel.findById(noteId).lean();
    check('note chocolate count = 3', n1?.chocolateCount === 3, n1?.chocolateCount);

    r = await ananya.get('/dashboard/overview');
    check('creator dashboard reflects balance', r.json.data.stats.chocolatesReceived === 3 && r.json.data.stats.totalEarnings === 30, r.json.data?.stats);
    check('creator activity shows the support', r.json.data.recentActivity.some((a: any) => a.type === 'support_received' && a.chocolates === 3));
    r = await ananya.get('/dashboard/earnings');
    const thisMonth = r.json.data.monthly[r.json.data.monthly.length - 1];
    check('monthly earnings chart includes ₹30 this month', thisMonth.amount === 30 && r.json.data.monthly.length === 12, thisMonth);
    r = await ananya.get('/payments/received');
    check('creator sees the transaction in received history', r.json.data.transactions.some((t: any) => t.transactionId === txn.transactionId && t.paymentStatus === 'SUCCESS'));
    r = await aarav.get('/payments/my-transactions');
    check('supporter sees the successful transaction in history', r.json.data.transactions.some((t: any) => t.transactionId === txn.transactionId && t.paymentStatus === 'SUCCESS'));
    r = await aarav.get(`/payments/${txn.transactionId}`);
    check('transaction retrievable by public transaction id', r.status === 200 && r.json.data.transaction._id === txn._id);

    // ---------------------------------------------------------------- Concurrency: double processing
    console.log('\nConcurrency: 8 parallel success calls on one payment');
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 5 });
    const txn2 = r.json.data.transaction;
    const results = await Promise.all(Array.from({ length: 8 }, () => aarav.post(`/payments/${txn2._id}/simulate-success`)));
    const okCount = results.filter((x) => x.status === 200).length;
    check('exactly one parallel request succeeds', okCount === 1, results.map((x) => x.status));
    creator = await UserModel.findById(ananyaId).lean();
    check('creator credited once (3 + 5 = 8 chocolates, ₹80)', creator?.chocolateBalance === 8 && creator?.totalEarnings === 80, creator);

    // ---------------------------------------------------------------- Failed + cancelled payments
    console.log('\nFailed and cancelled payments');
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 10, amount: 100 });
    const txn3 = r.json.data.transaction;
    r = await aarav.post(`/payments/${txn3._id}/simulate-failure`);
    check('simulate failure -> FAILED', r.status === 200 && r.json.data.transaction.paymentStatus === 'FAILED', r.json);
    r = await aarav.post(`/payments/${txn3._id}/simulate-success`);
    check('failed payment cannot later succeed (409)', r.status === 409, r.json);
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 2 });
    const txn4 = r.json.data.transaction;
    r = await aarav.post(`/payments/${txn4._id}/cancel`);
    check('cancel -> CANCELLED', r.status === 200 && r.json.data.transaction.paymentStatus === 'CANCELLED', r.json);
    creator = await UserModel.findById(ananyaId).lean();
    check('failed/cancelled payments never credit the creator', creator?.chocolateBalance === 8 && creator?.totalEarnings === 80, creator);
    r = await ananya.get('/payments/received?limit=50');
    check('creator received history only lists SUCCESS', r.json.data.transactions.every((t: any) => t.paymentStatus === 'SUCCESS'));
    r = await aarav.get('/payments/my-transactions?status=FAILED');
    check('supporter can filter history by FAILED', r.json.data.transactions.length >= 1 && r.json.data.transactions.every((t: any) => t.paymentStatus === 'FAILED'));

    // Expired session
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 1 });
    const txn5 = r.json.data.transaction;
    await TransactionModel.collection.updateOne({ _id: new (await import('mongoose')).Types.ObjectId(txn5._id) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    r = await aarav.post(`/payments/${txn5._id}/simulate-success`);
    check('expired payment session rejected (409 PAYMENT_EXPIRED)', r.status === 409 && r.json.error?.code === 'PAYMENT_EXPIRED', r.json);

    // Immutability at the model layer
    let blocked = false;
    try {
      await TransactionModel.updateOne({ _id: txn._id }, { $set: { amount: 999999 } });
    } catch {
      blocked = true;
    }
    check('finalised transactions are immutable (model guard)', blocked);
    blocked = false;
    try {
      await TransactionModel.deleteOne({ _id: txn._id });
    } catch {
      blocked = true;
    }
    check('transactions cannot be deleted (append-only)', blocked);

    // ---------------------------------------------------------------- Reviews
    console.log('\nReviews');
    r = await anon.post(`/notes/${noteId}/reviews`, { rating: 5 });
    check('anonymous review rejected (401)', r.status === 401);
    r = await ananya.post(`/notes/${noteId}/reviews`, { rating: 5, comment: 'My own notes are great' });
    check("creator can't review their own note (400 SELF_REVIEW)", r.status === 400 && r.json.error?.code === 'SELF_REVIEW', r.json);
    r = await aarav.post(`/notes/${noteId}/reviews`, { rating: 6 });
    check('rating outside 1-5 rejected (400)', r.status === 400);
    r = await aarav.post(`/notes/${noteId}/reviews`, { rating: 3.5 });
    check('fractional rating rejected (400)', r.status === 400);
    r = await aarav.post(`/notes/${noteId}/reviews`, { rating: 4, comment: 'Clear and well organised.' });
    check('review created (201)', r.status === 201 && r.json.data.review.rating === 4 && r.json.data.aggregates.ratingCount === 1, r.json);
    r = await aarav.post(`/notes/${noteId}/reviews`, { rating: 5, comment: 'Updated: even better on a second read.' });
    check('second review from same user updates it (200, still 1 review)', r.status === 200 && r.json.data.aggregates.ratingCount === 1 && r.json.data.aggregates.ratingAverage === 5, r.json);
    const priya = new Client(base);
    await priya.post('/auth/login', { email: 'priya.nair@example.com', password: 'Password@123' });
    r = await priya.post(`/notes/${noteId}/reviews`, { rating: 2 });
    check('another user reviews without a comment', r.status === 201 && r.json.data.aggregates.ratingCount === 2 && r.json.data.aggregates.ratingAverage === 3.5, r.json);
    r = await anon.get(`/notes/${noteId}/reviews`);
    check('anyone can read reviews with summary + distribution', r.status === 200 && r.json.data.summary.count === 2 && r.json.data.summary.distribution['5'] === 1 && r.json.data.summary.distribution['2'] === 1 && r.json.data.myReview === null, r.json.data);
    check('reviews include reviewer name, not email', r.json.data.reviews[0].userId?.name && !JSON.stringify(r.json.data).includes('@example.com'));
    r = await anon.get(`/notes/${noteId}/reviews?sort=lowest`);
    check('reviews sortable by lowest rating', r.json.data.reviews[0].rating === 2);
    r = await aarav.get(`/notes/${noteId}/reviews`);
    check("viewer's own review is returned as myReview", r.json.data.myReview?.rating === 5);
    r = await anon.get(`/notes/${noteId}`);
    check('note carries rating average and count', r.json.data.note.ratingAverage === 3.5 && r.json.data.note.ratingCount === 2, r.json.data.note);
    r = await anon.get('/notes?sort=rating&limit=50');
    const scores = r.json.data.notes.map((n: any) => n.ratingScore);
    check('sort by top rated follows the weighted score', scores.every((v: number, i: number) => i === 0 || scores[i - 1] >= v), scores);
    const { ratingAggregates } = await import('../utils/rating.js');
    check('one 5★ review ranks below five reviews averaging 4.4', ratingAggregates(5, 1).ratingScore < ratingAggregates(22, 5).ratingScore);
    r = await ananya.get('/dashboard/activity');
    check('creator activity shows received reviews', r.json.data.activity.some((a: any) => a.type === 'review_received'));
    r = await priya.del(`/notes/${noteId}/reviews/me`);
    check('user deletes their own review; aggregates recomputed', r.status === 200 && r.json.data.aggregates.ratingCount === 1 && r.json.data.aggregates.ratingAverage === 5, r.json);
    r = await priya.del(`/notes/${noteId}/reviews/me`);
    check('deleting a non-existent review returns 404', r.status === 404);

    // ---------------------------------------------------------------- Ownership / authorization
    console.log('\nOwnership and unauthorized access');
    r = await aarav.put(`/notes/${noteId}`, { title: 'Hijacked title' });
    check("non-owner can't edit a note (403)", r.status === 403, r.json);
    r = await aarav.del(`/notes/${noteId}`);
    check("non-owner can't delete a note (403)", r.status === 403, r.json);
    r = await anon.get('/dashboard/overview');
    check('dashboard requires auth (401)', r.status === 401);
    r = await anon.get('/payments/my-transactions');
    check('transactions require auth (401)', r.status === 401);
    r = await anon.req('GET', '/auth/me', undefined, {});
    check('/auth/me without session (401)', r.status === 401);
    r = await anon.get('/notes/not-an-id');
    check('invalid id rejected (400)', r.status === 400);

    const uf = new FormData();
    uf.append('status', 'private');
    r = await ananya.req('PUT', `/notes/${noteId}`, undefined, { form: uf });
    check('owner can make a note private', r.status === 200 && r.json.data.note.status === 'private' && r.json.data.note.description.startsWith('Euler'), r.json);
    r = await aarav.get(`/notes/${noteId}`);
    check('private note hidden from others (404)', r.status === 404);
    r = await aarav.get(`/notes/${noteId}/reviews`);
    check('reviews of a private note hidden from others (404)', r.status === 404);
    raw = await aarav.req('GET', `/notes/${noteId}/download`, undefined, { raw: true });
    check('private file download blocked for others (404)', raw.status === 404);
    r = await aarav.post('/payments/create', { noteId, chocolateQuantity: 1 });
    check("can't support a private note (404)", r.status === 404);
    r = await ananya.get(`/notes/${noteId}`);
    check('owner still sees the private note', r.status === 200 && r.json.data.isOwner === true);

    r = await ananya.del(`/notes/${noteId}`);
    check('owner deletes the note', r.status === 200, r.json);
    raw = await ananya.req('GET', `/notes/${noteId}/download`, undefined, { raw: true });
    check('deleted file cannot be downloaded (404)', raw.status === 404);
    r = await ananya.get('/payments/received');
    check('transaction history survives note deletion', r.json.data.transactions.some((t: any) => t.transactionId === txn.transactionId));

    // ---------------------------------------------------------------- Teacher journey
    console.log('\nTeacher registration and upload');
    const teacher = new Client(base);
    r = await teacher.post('/auth/register', {
      name: 'Prof. Sanjay Kulkarni',
      email: 'sanjay.kulkarni@example.com',
      password: 'Teach1234',
      confirmPassword: 'Teach1234',
      designation: 'teacher',
      college: 'Riverside Institute of Technology',
      department: 'Physics',
      position: 'Assistant Professor',
      teachingExperience: 9,
    });
    check('teacher registers (201)', r.status === 201, r.json);
    r = await teacher.post('/auth/verify-otp', { email: 'sanjay.kulkarni@example.com', otp: r.json.data.devOtp });
    check('teacher verifies OTP', r.status === 200 && r.json.data.user.designation === 'teacher' && r.json.data.user.teachingExperience === 9, r.json);
    const tf = new FormData();
    tf.append('title', 'Engineering Physics - Wave Optics');
    tf.append('subject', 'Engineering Physics');
    tf.append('department', 'Physics');
    tf.append('course', 'B.Tech (All Branches)');
    tf.append('academicYear', '1st Year');
    tf.append('file', new Blob([new Uint8Array(Buffer.from('Interference, diffraction and polarisation.'))], { type: 'text/plain' }), 'optics.txt');
    r = await teacher.req('POST', '/notes', undefined, { form: tf });
    check('teacher uploads a TXT note', r.status === 201 && r.json.data.note.creatorDesignation === 'teacher', r.json);
    r = await anon.get('/notes?uploaderType=teacher&q=wave%20optics');
    check('teacher note appears under Teacher uploads', r.json.data.notes.length === 1);

    // ---------------------------------------------------------------- Password flows
    console.log('\nForgot / reset / change password');
    r = await anon.post('/auth/forgot-password', { email: 'nobody@example.com' });
    check('forgot-password does not reveal unknown emails', r.status === 200 && !r.json.data.devOtp);
    r = await anon.post('/auth/forgot-password', { email });
    const resetOtp = r.json.data.devOtp;
    check('forgot-password issues a reset code', r.status === 200 && /^\d{6}$/.test(resetOtp ?? ''), r.json);
    r = await anon.post('/auth/reset-password', { email, otp: resetOtp, password: 'NewSecret456', confirmPassword: 'NewSecret456' });
    check('reset password succeeds', r.status === 200, r.json);
    r = await ananya.post('/auth/refresh');
    check('reset revokes existing refresh tokens (401)', r.status === 401, r.json);
    r = await anon.post('/auth/login', { email, password: 'Secret123' });
    check('old password no longer works', r.status === 401);
    const ananya2 = new Client(base);
    r = await ananya2.post('/auth/login', { email, password: 'NewSecret456' });
    check('new password works', r.status === 200);
    r = await ananya2.put('/users/change-password', { currentPassword: 'wrong', newPassword: 'Another789', confirmPassword: 'Another789' });
    check('change password requires the current password', r.status === 400);
    r = await ananya2.put('/users/change-password', { currentPassword: 'NewSecret456', newPassword: 'Another789', confirmPassword: 'Another789' });
    check('change password succeeds', r.status === 200, r.json);

    // ---------------------------------------------------------------- Direct file transfers (deploy setup)
    console.log('\nDirect file transfers with short-lived file tokens + GridFS');
    r = await anon.post('/auth/file-token');
    check('file token requires a session (401)', r.status === 401);
    r = await ananya2.post('/auth/file-token');
    const fileToken: string = r.json.data?.token;
    check('signed-in user gets a 5-minute file token', r.status === 200 && typeof fileToken === 'string' && r.json.data.expiresIn === 300, r.json);
    const bearer = new Client(base); // no cookies at all, like a cross-origin call to the API host
    const bearerHeaders = { authorization: `Bearer ${fileToken}` };
    const df = noteForm();
    df.set('title', 'Direct Upload - Graph Colouring');
    df.append('file', new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'colouring.pdf');
    r = await bearer.req('POST', '/notes', undefined, { form: df, headers: bearerHeaders });
    check('upload works with only a file token (no cookies)', r.status === 201, r.json);
    const directId: string = r.json.data?.note?._id;
    raw = await bearer.req('GET', `/notes/${directId}/download`, undefined, { raw: true, headers: bearerHeaders });
    check('download with file token returns the stored GridFS bytes', raw.status === 200 && raw.buffer.equals(pdf));
    r = await bearer.req('GET', '/dashboard/overview', undefined, { headers: bearerHeaders });
    check('file token is rejected on non-file routes (401)', r.status === 401, r.json);
    r = await bearer.req('GET', '/notes', undefined, {});
    check('API responses are marked Cache-Control: no-store', r.headers.get('cache-control') === 'no-store');

    const png1 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    let af = new FormData();
    af.append('avatar', new Blob([new Uint8Array(png1)], { type: 'image/png' }), 'me.png');
    r = await bearer.req('PUT', '/users/profile', undefined, { form: af, headers: bearerHeaders });
    const avatar1: string = r.json.data?.user?.profileImage ?? '';
    check('avatar upload stored (file token)', r.status === 200 && /^\/api\/users\/avatars\/[a-f0-9]{24}\.png$/.test(avatar1), r.json);
    raw = await anon.raw(avatar1.replace('/api', ''));
    check('avatar served publicly with image type + caching', raw.status === 200 && raw.buffer.equals(png1) && raw.headers.get('content-type') === 'image/png' && /public/.test(raw.headers.get('cache-control') ?? ''));
    af = new FormData();
    af.append('avatar', new Blob([new Uint8Array(png1)], { type: 'image/png' }), 'me2.png');
    r = await ananya2.req('PUT', '/users/profile', undefined, { form: af });
    raw = await anon.raw(avatar1.replace('/api', ''));
    check('replacing an avatar deletes the old file', r.status === 200 && raw.status === 404);
    r = await ananya2.del(`/notes/${directId}`);
    raw = await ananya2.raw(`/notes/${directId}/download`);
    check('deleting a note removes its GridFS file', r.status === 200 && raw.status === 404);

    // ---------------------------------------------------------------- Profile + creators
    console.log('\nProfile and public creator pages');
    const pf = new FormData();
    pf.append('bio', 'I love graph theory.');
    pf.append('name', 'Ananya G.');
    r = await ananya2.req('PUT', '/users/profile', undefined, { form: pf });
    check('profile update', r.status === 200 && r.json.data.user.bio === 'I love graph theory.' && r.json.data.user.name === 'Ananya G.', r.json);
    r = await ananya2.get('/users/profile');
    check('profile returns stats', r.status === 200 && r.json.data.stats.chocolatesReceived === 8, r.json.data?.stats);
    r = await anon.get(`/creators/${aaravId}`);
    check('public creator profile (no email)', r.status === 200 && !('email' in r.json.data.creator), r.json);
    r = await anon.get(`/creators/${aaravId}/notes`);
    check('creator notes listing', r.status === 200 && r.json.data.notes.length > 0);
    r = await anon.get(`/creators/${ananyaId}/earnings`);
    check('public earnings hide exact rupee totals', r.status === 200 && r.json.data.totalEarnings === undefined && r.json.data.chocolatesReceived === 8, r.json.data);
    r = await ananya2.get(`/creators/${ananyaId}/earnings`);
    check('creator sees own rupee totals', r.json.data.totalEarnings === 80);
    r = await anon.get('/dashboard/community');
    check('community stats', r.status === 200 && r.json.data.members >= 10 && r.json.data.notes >= 20, r.json.data);
    r = await anon.get('/notes/filters');
    check('filter options', r.json.data.departments.includes('Computer Science') && r.json.data.fileTypes.includes('pdf'));
  } finally {
    server.close();
    await disconnectDatabase();
    await replSet.stop();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log('Failures:\n - ' + failures.join('\n - '));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
