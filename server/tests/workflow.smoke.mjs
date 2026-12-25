import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MongoClient } from 'mongodb';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
const root = fileURLToPath(new URL('..', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'bechedaw-audit-'));
const children = [];
async function freePort() {
  const s = createServer();
  await new Promise((ok, no) => { s.once('error', no); s.listen(0, '127.0.0.1', ok); });
  const port = s.address().port;
  await new Promise(ok => s.close(ok));
  return port;
}
function launch(cmd, args, options) {
  const p = spawn(cmd, args, { ...options, stdio: ['ignore','pipe','pipe'] });
  children.push(p);
  let log = '';
  p.stdout.on('data', c => { log = (log + c).slice(-4000); });
  p.stderr.on('data', c => { log = (log + c).slice(-4000); });
  p.on('error', e => { log += e.message; });
  return { p, log: () => log };
}
async function waitFor(fn, label) {
  for (let i=0;i<80;i++) { try { if (await fn()) return; } catch {} await sleep(250); }
  throw new Error('Timed out waiting for ' + label);
}
try {
  const mongoPort = await freePort(), port = await freePort();
  const mongo = launch(process.env.MONGOD_BIN || 'mongod', ['--dbpath',dir,'--port',String(mongoPort),'--bind_ip','127.0.0.1','--replSet','bechedawTest','--quiet']);
  const net = await import('node:net');
  await waitFor(() => new Promise(ok => { const c=net.connect(mongoPort,'127.0.0.1'); c.once('connect',()=>{c.destroy();ok(true)}); c.once('error',()=>ok(false)); }), 'isolated mongod');
  const directUri = 'mongodb://127.0.0.1:' + mongoPort + '/?directConnection=true';
  const client = new MongoClient(directUri, { serverSelectionTimeoutMS: 3000 });
  await client.connect();
  try {
    await client.db('admin').command({ replSetInitiate: { _id: 'bechedawTest', members: [{ _id: 0, host: '127.0.0.1:' + mongoPort }] } });
    await waitFor(async () => (await client.db('admin').command({ hello: 1 })).isWritablePrimary, 'replica primary');
  } finally { await client.close(); }
  const base = 'http://127.0.0.1:' + port;
  const env = { ...process.env, NODE_ENV:'staging', MONGODB_URI:'mongodb://127.0.0.1:'+mongoPort+'/?replicaSet=bechedawTest',
    MONGODB_DB_NAME:'bechedaw_audit', BETTER_AUTH_SECRET:randomBytes(48).toString('base64'),
    BETTER_AUTH_URL:base, CLIENT_URL:base, TRUSTED_ORIGINS:base, PORT:String(port),
    BOOTSTRAP_ADMIN_EMAILS:'admin@audit.example', STRIPE_SECRET_KEY:'sk_test_mock', STRIPE_WEBHOOK_SECRET:'',
    SSLCOMMERZ_STORE_ID:'', SSLCOMMERZ_STORE_PASSWORD:'', GEMINI_API_KEY:'',
    CLOUDINARY_CLOUD_NAME:'', CLOUDINARY_API_KEY:'', CLOUDINARY_API_SECRET:'', IMGBB_API_KEY:'' };
  const server = launch(process.execPath, ['--import', './tests/mock-stripe.mjs', 'dist/server.js'], {cwd:root,env});
  await waitFor(async()=> (await fetch(base+'/health/ready')).ok, 'server: '+server.log());
  async function request(path, {method='GET', body, token, cookie}={}) {
    const headers = {Origin:base};
    if (body !== undefined) headers['Content-Type']='application/json';
    if (token) headers.Authorization='Bearer '+token;
    if (cookie) headers.Cookie=cookie;
    const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    const data=await r.json().catch(()=>null);
    return {status:r.status,data,cookies:r.headers.getSetCookie()};
  }
  function check(label, r, expected=200) {
    if (r.status!==expected) throw new Error(label+' expected '+expected+' got '+r.status+' '+JSON.stringify(r.data).slice(0,500));
    console.log('PASS',label);
    return r.data;
  }
  async function signup(email, intendedRole) {
    const r=await request('/api/auth/sign-up/email',{method:'POST',body:{name:email.split('@')[0],email,password:'AuditTest123!',intendedRole}});
    check('signup '+intendedRole+' '+email.split('@')[0],r);
    const cookie=r.cookies.map(c=>c.split(';')[0]).join('; ');
    let t;
    for (let attempt=0;attempt<5;attempt++) {
      t=await request('/api/auth/token',{cookie});
      if (t.status===200) break;
      await sleep(150);
    }
    check('token '+email.split('@')[0],t);
    return t.data.token;
  }
  const admin=await signup('admin@audit.example','BUYER');
  const seller=await signup('seller@audit.example','SELLER');
  const buyer=await signup('buyer@audit.example','BUYER');
  const listingInput={title:'Audit bicycle',description:'A well maintained test bicycle.',category:'',price:150000,condition:'GOOD',images:[{url:'https://example.com/bike.jpg',sortOrder:0}],location:{division:'Dhaka',district:'Dhaka',area:'Banani'},stockQuantity:2};
  check('pending seller blocked',await request('/api/v1/listings',{method:'POST',token:seller,body:listingInput}),403);
  const apps=check('admin applications',await request('/api/v1/admin/sellers/applications?status=PENDING',{token:admin}));
  const app=apps.data.applications[0];
  const form = new FormData();
  form.append('file', new Blob(['%PDF-1.4 audit document'], {type:'application/pdf'}), 'audit.pdf');
  const upload = await fetch(base+'/api/v1/uploads/document', {method:'POST',headers:{Origin:base,Authorization:'Bearer '+seller},body:form});
  const uploaded = await upload.json();
  if (upload.status !== 201 || !uploaded.data.upload.url.startsWith('doc:')) throw new Error('Private upload failed');
  console.log('PASS private upload');
  check('reject foreign document',await request('/api/v1/seller/application/me',{method:'PATCH',token:buyer,body:{nidOrDocument:uploaded.data.upload.url}}),400);
  check('update pending application',await request('/api/v1/seller/application/me',{method:'PATCH',token:seller,body:{businessName:'Audit shop',businessDescription:'Audit shop description',nidOrDocument:uploaded.data.upload.url}}));
  const docPath = '/api/v1/admin/sellers/applications/'+app.id+'/document';
  const denied = await fetch(base+docPath,{headers:{Authorization:'Bearer '+buyer}});
  if (denied.status !== 403) throw new Error('Private document access not denied');
  const download = await fetch(base+docPath,{headers:{Authorization:'Bearer '+admin}});
  if (download.status !== 200 || await download.text() !== '%PDF-1.4 audit document') throw new Error('Private document download failed');
  console.log('PASS private document authorization and decryption');
  check('approve seller',await request('/api/v1/admin/sellers/applications/'+app.id+'/approve',{method:'PATCH',token:admin,body:{}}));
  const cat=check('create category',await request('/api/v1/admin/categories',{method:'POST',token:admin,body:{name:'Audit bicycles'}}),201);
  listingInput.category=cat.data.category.id;
  const listing=check('create pending listing',await request('/api/v1/listings',{method:'POST',token:seller,body:listingInput}),201).data.listing;
  check('approve listing',await request('/api/v1/admin/listings/'+listing.id+'/approve',{method:'PATCH',token:admin,body:{}}));
  check('seller feature request',await request('/api/v1/listings/'+listing.id+'/feature-request',{method:'POST',token:seller}));
  check('duplicate feature blocked',await request('/api/v1/listings/'+listing.id+'/feature-request',{method:'POST',token:seller}),409);
  check('buyer payment history',await request('/api/v1/payments/my',{token:buyer}));
  check('seller payment history',await request('/api/v1/payments/seller',{token:seller}));
  check('public search',await request('/api/v1/listings?search=Audit&minPrice=100000&sort=price_asc'));
  check('save wishlist',await request('/api/v1/wishlist/'+listing.id,{method:'POST',token:buyer,body:{}}),201);
  const order=check('create order',await request('/api/v1/orders',{method:'POST',token:buyer,body:{items:[{listingId:listing.id,quantity:1}],deliveryAddress:{recipient:'Buyer Test',phone:'01700000000',address:'Test address',division:'Dhaka'}}}),201).data.order;
  const buyerId = typeof order.buyer === 'string' ? order.buyer : order.buyer.id;
  check('admin verifies buyer',await request('/api/v1/admin/users/'+buyerId+'/verify',{method:'PATCH',token:admin}));
  const availability = check('gateway availability', await request('/api/v1/payments/gateways')).data.gateways;
  if (!availability.STRIPE.configured || availability.SSLCOMMERZ.configured) throw new Error('Unexpected gateway availability');
  const unavailable = await request('/api/v1/payments/initiate',{method:'POST',token:buyer,body:{orderId:order.id,provider:'SSLCOMMERZ'}});
  check('unconfigured gateway rejected',unavailable,503);
  if (unavailable.data.error.code !== 'PAYMENT_GATEWAY_NOT_CONFIGURED') throw new Error('Unexpected gateway error');
  const payment = check('initiate mock Stripe',await request('/api/v1/payments/initiate',{method:'POST',token:buyer,body:{orderId:order.id,provider:'STRIPE'}}),201).data;
  const repeat = check('reuse checkout',await request('/api/v1/payments/initiate',{method:'POST',token:buyer,body:{orderId:order.id,provider:'STRIPE'}}),201).data;
  if (payment.sessionId !== repeat.sessionId) throw new Error('Checkout session duplicated');
  check('foreign payment verification blocked',await request('/api/v1/payments/stripe/verify',{method:'POST',token:seller,body:{sessionId:payment.sessionId}}),403);
  check('verify mock Stripe',await request('/api/v1/payments/stripe/verify',{method:'POST',token:buyer,body:{sessionId:payment.sessionId}}));
  check('repeat verification',await request('/api/v1/payments/stripe/verify',{method:'POST',token:buyer,body:{sessionId:payment.sessionId}}));
  const refund = check('mock provider refund',await request('/api/v1/admin/transactions/'+payment.payment.id+'/refund',{method:'POST',token:admin,body:{}})).data.transaction;
  if (refund.status !== 'REFUNDED') throw new Error('Refund not recorded');
  check('late verification after refund',await request('/api/v1/payments/stripe/verify',{method:'POST',token:buyer,body:{sessionId:payment.sessionId}}));
  check('repeat refund',await request('/api/v1/admin/transactions/'+payment.payment.id+'/refund',{method:'POST',token:admin,body:{}}));
  check('buyer blocked from admin',await request('/api/v1/admin/users',{token:buyer}),403);
  const foreign=await request('/api/v1/orders/'+order.id,{token:seller});
  check('seller can view own sale',foreign);
  check('review before delivery blocked',await request('/api/v1/reviews',{method:'POST',token:buyer,body:{orderId:order.id,rating:5,comment:'Test review'}}),409);
  check('assistant fallback',await request('/api/v1/assistant/chat',{method:'POST',body:{message:'Find a bicycle',history:[]}}));
  check('buyer analytics',await request('/api/v1/analytics/user',{token:buyer}));
  check('seller analytics',await request('/api/v1/analytics/seller',{token:seller}));
  check('admin analytics',await request('/api/v1/admin/analytics',{token:admin}));
  console.log('Isolated workflow checks complete');
} catch(e) { console.error('FAIL',e.stack); process.exitCode=1; }
finally {
  for (const p of children.reverse()) { if (p.exitCode===null) { p.kill('SIGTERM'); await Promise.race([new Promise(ok=>p.once('exit',ok)),sleep(5000)]); } }
  await rm(dir,{recursive:true,force:true});
}
