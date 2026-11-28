/**
 * Admission numbers — the hard sequence issued at creation.
 *
 * The school's rule: every admitted child gets ONE admission number when their
 * row is created (`ADM/0001`, `ADM/0002`, ...). It is never changed and never
 * reused — a child who leaves keeps theirs, and the next admitted child takes the
 * next number, whatever happens to any row in between.
 *
 * These are HTTP-level where the behaviour is HTTP-level: all three create paths
 * (single Add, bulk import, Enter Past Data) must issue from the SAME sequence, and
 * the only way to see that is to drive the routes and compare the numbers they
 * hand back.
 *
 * A note on the numbers themselves: the tests read the CURRENT maximum and assert
 * the new row is max+1, exactly as the roll-number tests do. They never hardcode
 * `ADM/0001` — a fixture or another test may already have issued a number, and a
 * hardcoded first number would then fail for the wrong reason.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopServer, login, request } = require('./helpers');
const prisma = require('../src/services/prisma');

let server;
let base;
let admin;

/** Every student id this file creates, so teardown removes exactly those rows. */
const made = [];

before(async () => {
  ({ server, base } = await startServer());
  admin = await login(base, 'admin', 'Admin@123');
});

after(async () => {
  // No API route deletes a student (0016250), so cleanup is a direct DB delete.
  for (const id of made) await prisma.student.delete({ where: { id } }).catch(() => {});
  await stopServer(server);
});

const get = (path) => request(base, path, { token: admin.accessToken });
const post = (path, body) => request(base, `/admin${path}`, { method: 'POST', token: admin.accessToken, body });

/** The numeric part of an admission number, or null when it is not one. */
const numOf = (no) => {
  const m = /^ADM\/(\d+)$/.exec(String(no ?? '').trim());
  return m ? parseInt(m[1], 10) : null;
};

/** The highest admission number currently issued, read live from the register. */
const currentMax = async () => {
  const list = await get('/admin/students');
  return list.body.data.reduce((max, s) => Math.max(max, numOf(s.admissionNo) ?? 0), 0);
};

/** A class that already exists and can take a student. */
const someClass = async () => {
  const classes = (await get('/admin/classes')).body.data;
  const cls = classes.find((c) => c.studentCount > 0) || classes[0];
  assert.ok(cls, 'the seed must leave at least one class');
  return cls;
};

const addStudent = async (overrides = {}) => {
  const cls = await someClass();
  const res = await post('/students', {
    classId: cls.id,
    name: overrides.name || `Admission Probe ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    parentName: overrides.parentName || 'Admission Probe Guardian',
    guardianContact: overrides.guardianContact || '9800004321',
    ...overrides.body,
  });
  if (res.status === 201) made.push(res.body.data.id);
  return res;
};

/* ── the sequence itself ───────────────────────────────────────────────────── */

test('a new student takes the next number after the current maximum', async () => {
  const before = await currentMax();
  const res = await addStudent();
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(numOf(res.body.data.admissionNo), before + 1,
    'the number must be the current maximum plus one, not a hardcoded first number');
});

test('the one after takes the following number', async () => {
  const first = await addStudent();
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const second = await addStudent();
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.equal(
    numOf(second.body.data.admissionNo),
    numOf(first.body.data.admissionNo) + 1,
    'consecutive single admissions advance by exactly one',
  );
});

test('bulk import issues consecutive numbers on the SAME sequence as a single Add', async () => {
  /* Interleave: single Add, then two bulk rows, then a single Add. If bulk used a
     different counter or derived from a row count, the numbers would not come back
     strictly consecutive in issue order. The JSON bulk path is used (the file path
     goes through the same create loop -- see the route), with an explicit classId so
     the test does not depend on how a typed class name is resolved. */
  const cls = await someClass();
  const before = await currentMax();

  const single1 = await addStudent();
  assert.equal(numOf(single1.body.data.admissionNo), before + 1);

  const bulk = await post('/students/bulk', {
    classId: cls.id,
    students: [
      { name: 'Bulk Probeson One', classId: cls.id, parentName: 'Bulk Guardian One', guardianContact: '+91-9812349001' },
      { name: 'Bulk Probeson Two', classId: cls.id, parentName: 'Bulk Guardian Two', guardianContact: '+91-9812349002' },
    ],
  });
  assert.equal(bulk.status, 201, JSON.stringify(bulk.body));
  for (const row of bulk.body.data.created) made.push(row.id);

  const single2 = await addStudent();

  const nums = [
    numOf(single1.body.data.admissionNo),
    ...bulk.body.data.created.map((r) => numOf(r.admissionNo)),
    numOf(single2.body.data.admissionNo),
  ];
  assert.deepEqual(
    nums,
    [before + 1, before + 2, before + 3, before + 4],
    'single Add and bulk import share one sequence: consecutive in issue order',
  );
});

test('"Enter Past Data" issues a number on the same sequence', async () => {
  const cls = await someClass();
  const years = (await get('/admin/class-management/years')).body.data;
  const year = years.find((y) => !y.isCurrent) || years[0];
  assert.ok(year, 'the seed must leave an academic year to backfill into');

  const before = await currentMax();
  const name = `Backfill Probe ${Date.now()}`;
  const res = await post('/class-management/historical-records', {
    academicYearId: year.id,
    classId: cls.id,
    newStudent: { name, parentName: 'Backfill Guardian', guardianContact: '9800007654' },
  });
  // The historical route answers 200 (it records a year, it does not create an
  // admission in the current register) -- see class.management.test.js.
  assert.equal(res.status, 200, JSON.stringify(res.body));

  // The historical path creates a real Student row; find it and check it took the
  // next number on the shared sequence.
  const list = await get('/admin/students');
  const created = list.body.data.find((s) => s.name === name);
  assert.ok(created, 'the backfilled child must exist as a real student row');
  made.push(created.id);
  assert.equal(created.admissionNo, `ADM/${String(before + 1).padStart(4, '0')}`,
    'a child entered through Enter Past Data takes the next number, like any other admission');
});

/* ── the date of admission ─────────────────────────────────────────────────── */

test('admittedOn defaults to the creation day when the create omits it', async () => {
  const res = await addStudent();
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(res.body.data.admittedOn, today);
});

test('admittedOn round-trips as a DATE (no time), the way enrolledAt does', async () => {
  const res = await addStudent({ body: { admittedOn: '2024-06-15' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.data.admittedOn, '2024-06-15', 'a typed date is stored and returned verbatim');

  // And it survives a re-read as the same date, with no time component invented.
  const list = await get('/admin/students');
  const row = list.body.data.find((s) => s.id === res.body.data.id);
  assert.equal(row.admittedOn, '2024-06-15');
});

test('an impossible admittedOn is refused, not silently stored', async () => {
  const res = await addStudent({ body: { admittedOn: '2024-02-30' } });
  assert.equal(res.status, 400, JSON.stringify(res.body));
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

/* ── the number cannot be typed, and neither field can be edited ───────────── */

test('the create path never accepts a client-typed admissionNo', async () => {
  /* The number is issued, not chosen. A client that could type one could give two
     children the same number by hand. Sending one must not override the issued
     value. */
  const before = await currentMax();
  const res = await addStudent({ body: { admissionNo: 'ADM/0001' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.notEqual(res.body.data.admissionNo, 'ADM/0001',
    'a client-supplied number must be ignored, never stored');
  assert.equal(numOf(res.body.data.admissionNo), before + 1);
});

test('an edit does not change admissionNo or admittedOn', async () => {
  const made1 = await addStudent({ body: { admittedOn: '2023-04-01' } });
  assert.equal(made1.status, 201, JSON.stringify(made1.body));
  const { id, admissionNo, admittedOn } = made1.body.data;

  // Send both fields back on the update, plus a legitimate change (the address).
  const upd = await request(base, `/admin/students/${id}`, {
    method: 'PUT',
    token: admin.accessToken,
    body: {
      name: made1.body.data.name,
      classId: made1.body.data.classId,
      parentName: 'Admission Probe Guardian',
      guardianContact: '9800004321',
      address: '9 Edited Street, Bangalore',
      admissionNo: 'ADM/9999',
      admittedOn: '2001-01-01',
    },
  });
  assert.equal(upd.status, 200, JSON.stringify(upd.body));
  assert.equal(upd.body.data.address, '9 Edited Street, Bangalore', 'the real edit did apply');
  assert.equal(upd.body.data.admissionNo, admissionNo, 'the admission number is read-only');
  assert.equal(upd.body.data.admittedOn, admittedOn, 'the date of admission is read-only');
});

/* ── uniqueness is enforced by the database ────────────────────────────────── */

test('the admission number is unique — a direct duplicate write is refused', async () => {
  /* The helper picks the next number; the @unique index is what makes "never
     reused" hold even if two requests race. Prove the index exists by writing a
     duplicate straight through Prisma: it must be refused, not silently allowed. */
  const res = await addStudent();
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const taken = res.body.data.admissionNo;

  await assert.rejects(
    () => prisma.student.create({
      data: { id: `stu-dup-${Date.now()}`, name: 'Duplicate Number Probe', admissionNo: taken },
    }),
    (err) => err.code === 'P2002',
    'a second row must not be able to take an existing admission number',
  );
});
