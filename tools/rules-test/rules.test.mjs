// Tests for ../../firestore.rules against the Firestore emulator.
// Run:  cd tools/rules-test && npm install && npm test     (needs Java for the emulator)
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, arrayUnion, Timestamp, collection, query, where, limit, getDocs, serverTimestamp } from 'firebase/firestore';

let env;
const soon = () => Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);
const past = () => Timestamp.fromMillis(Date.now() - 60 * 1000);
// Every test user signs in as <uid>@test.dev with a verified email; beforeEach approves them all
// except the ones named in NOT_APPROVED (see the "login + approval" tests at the bottom).
const emailOf = (uid) => uid + '@test.dev';
const db = (uid, token = {}) => (uid
  ? env.authenticatedContext(uid, { email: emailOf(uid), email_verified: true, ...token })
  : env.unauthenticatedContext()).firestore();
const APPROVED = ['alice', 'bob', 'carol', 'mallory', 'watcher', 'old'];
const seed = (path, data) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), path), data));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-simple-games',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  for (const u of APPROVED) await seed('applications/' + emailOf(u), { email: emailOf(u), uid: u, status: 'approved' });
});

const room = (over = {}) => ({ phase: 'lobby', owner: 'alice', seats: [null, null, null], seatNames: ['', '', ''], chat: [], log: [], expireAt: soon(), ...over });

// ---------- creating ----------
test('signed-in player can create a room they own', async () => {
  await assertSucceeds(setDoc(doc(db('alice'), 'hedgeRooms/ABCDE'), room()));
});
test('signed-out clients are refused', async () => {
  await assertFails(setDoc(doc(db(null), 'hedgeRooms/ABCDE'), room()));
  await seed('hedgeRooms/ABCDE', room());
  await assertFails(getDoc(doc(db(null), 'hedgeRooms/ABCDE')));
});
test('cannot create a room owned by someone else or with someone else seated', async () => {
  await assertFails(setDoc(doc(db('mallory'), 'hedgeRooms/ABCDE'), room()));
  await assertFails(setDoc(doc(db('alice'), 'hedgeRooms/ABCDE'), room({ seats: ['alice', 'bob', null] })));
});
test('create with bots and self seated is fine (list and chess map)', async () => {
  await assertSucceeds(setDoc(doc(db('alice'), 'merchantRooms/AAAAA'), room({ seats: ['alice', 'bot1', 'bot2', null] })));
  await assertSucceeds(setDoc(doc(db('alice'), 'tempoRooms/AAAAA'), room({ seats: { white: null, black: null }, pendingRandom: [] })));
});
test('unknown collections stay closed', async () => {
  await assertFails(setDoc(doc(db('alice'), 'other/X'), room()));
});
test('expired room under the same code can be replaced', async () => {
  await seed('hedgeRooms/ABCDE', room({ owner: 'old', seats: ['old', null, null], expireAt: past() }));
  await assertSucceeds(setDoc(doc(db('alice'), 'hedgeRooms/ABCDE'), room()));
});

// ---------- rooms for up to 12 (Impostor, Palermo, Wolf Night) ----------
test('a 12-seat room works like a small one, and nobody can hide somebody else in a late seat', async () => {
  const twelve = (over = {}) => { const s = Array(12).fill(null); s[0] = 'alice'; Object.entries(over).forEach(([i, v]) => { s[i] = v; }); return s; };
  for (const c of ['impostorRooms', 'palermoRooms', 'wolfRooms']) await assertSucceeds(setDoc(doc(db('alice'), c + '/NEW'), room({ seats: twelve({ 11: 'bot11' }) })));
  await assertFails(setDoc(doc(db('alice'), 'palermoRooms/BAD1'), room({ seats: twelve({ 11: 'bob' }) })));
  await assertFails(setDoc(doc(db('alice'), 'palermoRooms/BAD2'), room({ seats: twelve({ 11: 'bot12' }) })));
  await assertFails(setDoc(doc(db('alice'), 'palermoRooms/BAD3'), room({ seats: [...twelve(), null] })));
  await seed('palermoRooms/R', room({ seats: twelve({ 10: 'carol' }) }));
  await assertFails(updateDoc(doc(db('bob'), 'palermoRooms/R'), { seats: twelve({ 10: 'bob' }), expireAt: soon() }));
  await assertFails(updateDoc(doc(db('bob'), 'palermoRooms/R'), { seats: twelve({ 9: 'bob' }), expireAt: soon() }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'palermoRooms/R'), { seats: twelve({ 10: 'carol', 11: 'bob' }), expireAt: soon() }));
  // the longest checks: the last free seat of a full table, a spectator's reaction, and an old room under the same code
  const full = Array.from({ length: 12 }, (_, i) => (i === 11 ? null : i ? 'p' + i : 'alice'));
  await seed('palermoRooms/F', room({ seats: full }));
  await assertSucceeds(updateDoc(doc(db('watcher'), 'palermoRooms/F'), { reaction: { by: 'watcher', e: '👏' }, expireAt: soon() }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'palermoRooms/F'), { seats: [...full.slice(0, 11), 'bob'], seatNames: [], seatColors: [], expireAt: soon() }));
  await seed('palermoRooms/OLD', room({ owner: 'old', seats: full, expireAt: past() }));
  await assertSucceeds(setDoc(doc(db('alice'), 'palermoRooms/OLD'), room({ seats: twelve() })));
});

// ---------- joining ----------
test('stranger can take one empty seat for themselves', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', null, null] }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { seats: ['alice', 'bob', null], seatNames: ['A', 'Bob', ''], expireAt: soon() }));
});
test('stranger cannot kick a player, seat someone else, or take two seats', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', null, null] }));
  await assertFails(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { seats: ['bob', null, null], expireAt: soon() }));
  await assertFails(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { seats: ['alice', 'carol', null], expireAt: soon() }));
  await assertFails(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { seats: ['alice', 'bob', 'bob'], expireAt: soon() }));
});
test('stranger cannot claim a seat and change the game in the same write', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', null, null] }));
  await assertFails(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { seats: ['alice', 'bob', null], phase: 'gameover', expireAt: soon() }));
});
test('chess: stranger can take a free colour, not an occupied one', async () => {
  await seed('tempoRooms/C', room({ seats: { white: 'alice', black: null }, seatNames: { white: 'A', black: '' }, pendingRandom: [] }));
  await assertFails(updateDoc(doc(db('bob'), 'tempoRooms/C'), { 'seats.white': 'bob', expireAt: soon() }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'tempoRooms/C'), { 'seats.black': 'bob', 'seatNames.black': 'Bob', expireAt: soon() }));
});
test('chess: random-side queue accepts only yourself, and queued players can start the game', async () => {
  await seed('tempoRooms/C', room({ seats: { white: null, black: null }, seatNames: { white: '', black: '' }, pendingRandom: [{ deviceId: 'alice', name: 'A' }] }));
  await assertFails(updateDoc(doc(db('bob'), 'tempoRooms/C'), { pendingRandom: [{ deviceId: 'alice', name: 'A' }, { deviceId: 'carol', name: 'C' }], expireAt: soon() }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'tempoRooms/C'), { pendingRandom: [{ deviceId: 'alice', name: 'A' }, { deviceId: 'bob', name: 'B' }], expireAt: soon() }));
  // bob (queued, not owner) presses Start: random seats are finalised
  await assertSucceeds(updateDoc(doc(db('bob'), 'tempoRooms/C'), { seats: { white: 'bob', black: 'alice' }, pendingRandom: [], phase: 'playing', expireAt: soon() }));
});

// ---------- playing ----------
test('seated player and owner can write game state; spectator cannot', async () => {
  await seed('hedgeRooms/R', room({ owner: 'alice', seats: ['bob', 'carol', null], phase: 'playing' }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { phase: 'gameover', winner: 0, expireAt: soon() }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'hedgeRooms/R'), { turnTimerSeconds: 30, expireAt: soon() }));
  await assertFails(updateDoc(doc(db('mallory'), 'hedgeRooms/R'), { winner: 1, expireAt: soon() }));
  await assertFails(updateDoc(doc(db('mallory'), 'hedgeRooms/R'), { chat: arrayUnion({ from: 'mallory', text: 'hi' }), expireAt: soon() }));
});
test('players can chat and fill empty seats with bots; nobody can change the owner', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', null, null] }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'hedgeRooms/R'), { chat: arrayUnion({ from: 'alice', text: 'hi' }), expireAt: soon() }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'hedgeRooms/R'), { seats: ['alice', 'bot1', 'bot2'], expireAt: soon() }));
  await assertFails(updateDoc(doc(db('alice'), 'hedgeRooms/R'), { owner: 'bob', expireAt: soon() }));
});
test('anyone in the room (incl. spectators) can react, but only as themselves', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', 'bob', null] }));
  await assertSucceeds(updateDoc(doc(db('watcher'), 'hedgeRooms/R'), { reaction: { e: '🔥', by: 'watcher', t: 1, k: 'x' } }));
  await assertFails(updateDoc(doc(db('watcher'), 'hedgeRooms/R'), { reaction: { e: '🔥', by: 'alice', t: 1, k: 'y' } }));
});
test('rematch vote by a seated player', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', 'bob', null] }));
  await assertSucceeds(updateDoc(doc(db('bob'), 'hedgeRooms/R'), { 'rematchVotes.bob': 1 }));
  await assertFails(updateDoc(doc(db('mallory'), 'hedgeRooms/R'), { 'rematchVotes.mallory': 1 }));
});
test('expiry and size limits still apply', async () => {
  await seed('hedgeRooms/R', room({ seats: ['alice', null, null] }));
  await assertFails(updateDoc(doc(db('alice'), 'hedgeRooms/R'), { expireAt: Timestamp.fromMillis(Date.now() + 5 * 3600e3) }));
  await assertFails(updateDoc(doc(db('alice'), 'hedgeRooms/R'), { log: Array(101).fill('x'), expireAt: soon() }));
});

// ---------- cleanup ----------
test('live rooms cannot be deleted; expired rooms can be swept', async () => {
  await seed('hedgeRooms/LIVE', room());
  await seed('hedgeRooms/OLD', room({ expireAt: past() }));
  await assertFails(deleteDoc(doc(db('mallory'), 'hedgeRooms/LIVE')));
  await assertSucceeds(getDocs(query(collection(db('mallory'), 'hedgeRooms'), where('expireAt', '<', Timestamp.now()), limit(20))));
  await assertFails(getDocs(query(collection(db('mallory'), 'hedgeRooms'), limit(50))));
  await assertSucceeds(deleteDoc(doc(db('mallory'), 'hedgeRooms/OLD')));
});

// ---------- Ghosts secret roles ----------
const ghostRoom = (over = {}) => room({ seats: ['alice', 'bob'], seatNames: ['A', 'B'], ...over });
const roles = () => ({ gameId: 'g1', types: { a1: 'good', a2: 'evil' }, expireAt: soon() });
test('ghosts: only the seat owner writes their roles', async () => {
  await seed('ghostRooms/G', ghostRoom());
  await assertSucceeds(setDoc(doc(db('alice'), 'ghostPrivate/G_0'), roles()));
  await assertFails(setDoc(doc(db('bob'), 'ghostPrivate/G_0'), roles()));
  await assertFails(setDoc(doc(db('mallory'), 'ghostPrivate/G_1'), roles()));
});
test('ghosts: a seated player writes roles for a computer seat', async () => {
  await seed('ghostRooms/G', ghostRoom({ seats: ['alice', 'bot1'] }));
  await assertSucceeds(setDoc(doc(db('alice'), 'ghostPrivate/G_1'), roles()));
  await assertFails(setDoc(doc(db('mallory'), 'ghostPrivate/G_1'), roles()));
});
test('ghosts: players can look up roles (needed for captures), strangers cannot', async () => {
  await seed('ghostRooms/G', ghostRoom());
  await seed('ghostPrivate/G_0', roles());
  await assertSucceeds(getDoc(doc(db('bob'), 'ghostPrivate/G_0')));
  await assertFails(getDoc(doc(db('mallory'), 'ghostPrivate/G_0')));
});
test('ghosts: roles are deletable only once they and their room have expired', async () => {
  await seed('ghostRooms/G', ghostRoom());
  await seed('ghostPrivate/G_0', { ...roles(), expireAt: past() });
  await assertFails(deleteDoc(doc(db('mallory'), 'ghostPrivate/G_0')));
  await seed('ghostRooms/G', ghostRoom({ expireAt: past() }));
  await assertSucceeds(deleteDoc(doc(db('mallory'), 'ghostPrivate/G_0')));
});
test('ghosts: spectators see the roles once the game is over', async () => {
  await seed('ghostRooms/G', ghostRoom({ phase: 'gameover' }));
  await seed('ghostPrivate/G_0', roles());
  await assertSucceeds(getDoc(doc(db('mallory'), 'ghostPrivate/G_0')));
});

// ---------- login + approval ----------
const application = (uid, over = {}) => ({ email: emailOf(uid), uid, name: 'Dana', provider: 'password', status: 'pending', notified: false, createdAt: serverTimestamp(), ...over });

test('only approved, verified accounts reach the games', async () => {
  await seed('hedgeRooms/R', room());
  await seed('applications/' + emailOf('pending'), { email: emailOf('pending'), uid: 'pending', status: 'pending' });
  await seed('applications/' + emailOf('nope'), { email: emailOf('nope'), uid: 'nope', status: 'rejected' });
  await assertSucceeds(getDoc(doc(db('alice'), 'hedgeRooms/R')));
  await assertFails(getDoc(doc(db('pending'), 'hedgeRooms/R')));
  await assertFails(getDoc(doc(db('nope'), 'hedgeRooms/R')));
  await assertFails(getDoc(doc(db('stranger'), 'hedgeRooms/R')));                       // never applied
  await assertFails(getDoc(doc(db('alice', { email_verified: false }), 'hedgeRooms/R'))); // email not confirmed
  await assertFails(setDoc(doc(db('pending'), 'hedgeRooms/NEW'), room({ owner: 'pending' })));
  // an anonymous session (no email) is refused, even with an "approved" record lying around
  const anon = env.authenticatedContext('anon', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  await assertFails(getDoc(doc(anon, 'hedgeRooms/R')));
});
test('a verified user can file one pending application for their own email', async () => {
  await assertSucceeds(setDoc(doc(db('dana'), 'applications/' + emailOf('dana')), application('dana')));
  await assertSucceeds(getDoc(doc(db('dana'), 'applications/' + emailOf('dana'))));
  // a second one for the same email is refused (that would be an update), as is withdrawing it
  await assertFails(setDoc(doc(db('dana'), 'applications/' + emailOf('dana')), application('dana')));
  await assertFails(deleteDoc(doc(db('dana'), 'applications/' + emailOf('dana'))));
});
test('a new account with an already-used email cannot apply again', async () => {
  await seed('applications/' + emailOf('dana'), { email: emailOf('dana'), uid: 'dana', status: 'rejected' });
  const again = db('dana2', { email: emailOf('dana') });
  await assertFails(setDoc(doc(again, 'applications/' + emailOf('dana')), application('dana2', { email: emailOf('dana') })));
});
test('applicants cannot approve themselves or apply for someone else', async () => {
  await assertFails(setDoc(doc(db('dana'), 'applications/' + emailOf('dana')), application('dana', { status: 'approved' })));
  await assertFails(setDoc(doc(db('dana'), 'applications/' + emailOf('dana')), application('dana', { notified: true })));
  await assertFails(setDoc(doc(db('dana'), 'applications/' + emailOf('dana')), application('dana', { extra: 1 })));
  await assertFails(setDoc(doc(db('dana'), 'applications/' + emailOf('erin')), application('dana', { email: emailOf('erin') })));
  await assertFails(setDoc(doc(db('dana'), 'applications/' + emailOf('dana')), application('erin', { email: emailOf('dana') })));
  await seed('applications/' + emailOf('dana'), { email: emailOf('dana'), uid: 'dana', status: 'pending', notified: false });
  await assertFails(updateDoc(doc(db('dana'), 'applications/' + emailOf('dana')), { status: 'approved' }));
});
test('unverified accounts cannot apply, and nobody can read or list other applications', async () => {
  await assertFails(setDoc(doc(db('dana', { email_verified: false }), 'applications/' + emailOf('dana')), application('dana')));
  await assertFails(getDoc(doc(db('mallory'), 'applications/' + emailOf('alice'))));
  await assertFails(getDocs(query(collection(db('mallory'), 'applications'), limit(5))));
  await assertFails(getDocs(query(collection(db('mallory'), 'applications'), where('status', '==', 'pending'))));
});
