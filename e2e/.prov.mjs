import { createHmac } from 'node:crypto';
const API = 'http://localhost:4000/api';
const SECRET = 'local-demo-secret';
let fails = 0;
const check = (n, ok, d='') => { console.log(`${ok?'PASS':'FAIL'}  ${n}${d?'  — '+d:''}`); if(!ok) fails++; };

const post = async (path, body, headers = {}) => {
  const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const sign = (body) => ({ 'x-demo-signature': createHmac('sha256', SECRET).update(JSON.stringify(body)).digest('hex') });
const wallet = (body, headers) => post('/providers/DEMO/wallet', body, headers ?? sign(body));

// 1. A player.
const username = 'prov' + Date.now().toString().slice(-6);
const reg = await post('/auth/register', { username, password: 'Str0ngPass!23', acceptedTerms: true, confirmedAge: true });
const auth = { Authorization: `Bearer ${reg.body.accessToken}` };
check('player created with 1,000 Rupees', reg.body.balance === '1000', reg.body.balance);

// 2. An admin would add the supplier and its game through the panel; this is that row.
const launch = await post('/games/provider/demo-slot/launch', { returnUrl: '/' }, auth);
check('launch returns a signed URL with a session token', launch.status === 201 && /token=/.test(launch.body?.url ?? ''), launch.body?.url?.slice(0, 72));
const token = launch.body?.token;

// 3. The supplier plays a round through our wallet.
const bet = await wallet({ operation: 'bet', token, reference: 'live-b1', amount: '200', roundRef: 'r-1' });
check('stake taken', bet.body?.balance === '800', JSON.stringify(bet.body));

const retry = await wallet({ operation: 'bet', token, reference: 'live-b1', amount: '200', roundRef: 'r-1' });
check('a retried stake is not taken twice', retry.body?.balance === '800', JSON.stringify(retry.body));

const win = await wallet({ operation: 'win', token, reference: 'live-w1', amount: '650', roundRef: 'r-1' });
check('win paid', win.body?.balance === '1450', JSON.stringify(win.body));

// 4. An unsigned call is refused outright.
const forged = await wallet({ operation: 'win', token, reference: 'forged', amount: '99999' }, { 'x-demo-signature': 'nope' });
check('a forged call is refused', forged.status === 401, `status=${forged.status}`);

// 5. A rollback puts a stake back.
const bet2 = await wallet({ operation: 'bet', token, reference: 'live-b2', amount: '300', roundRef: 'r-2' });
const rolled = await wallet({ operation: 'rollback', token, reference: 'live-rb', amount: '0', undoes: 'live-b2' });
check('rollback restores the stake', bet2.body?.balance === '1150' && rolled.body?.balance === '1450', JSON.stringify(rolled.body));

// 6. The ledger is the authority: the wallet agrees with it.
const me = await fetch(API + '/wallet', { headers: auth }).then((r) => r.json());
check('player wallet agrees', me.balance === '1450', me.balance);
console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILURES`);
