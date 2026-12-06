require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-this-secret';
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, default: '' },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['owner','admin','retailer','customer'], default: 'customer' }
}, { timestamps: true });
const productSchema = new mongoose.Schema({
  name: { type: String, required: true }, description: String, category: String,
  price: { type: Number, required: true, min: 0 }, imageUrl: String, stock: { type: Number, default: 0 },
  comparisons: [{ store: { type: String, enum: ['Amazon','Flipkart','Meesho'] }, price: Number, url: String, checkedAt: Date }],
  createdBy: String
}, { timestamps: true });
const priceRequestSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  retailerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requestedPrice: { type: Number, required: true, min: 0 }, reason: String,
  status: { type: String, enum: ['pending','approved','rejected'], default: 'pending' }, reviewedBy: String, reviewedAt: Date
}, { timestamps: true });
const orderSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: [{ productId: String, name: String, quantity: Number, unitPrice: Number }],
  total: Number, status: { type: String, default: 'Placed - Demo' }
}, { timestamps: true });
const User = mongoose.model('User', userSchema);
const Product = mongoose.model('Product', productSchema);
const PriceRequest = mongoose.model('PriceRequest', priceRequestSchema);
const Order = mongoose.model('Order', orderSchema);

function tokenFor(user) { return jwt.sign({ id: user._id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: '7d' }); }
async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Please log in.' });
    req.user = jwt.verify(token, JWT_SECRET); next();
  } catch { return res.status(401).json({ error: 'Session expired. Please log in again.' }); }
}
function roles(...allowed) { return (req,res,next) => allowed.includes(req.user.role) ? next() : res.status(403).json({ error: 'You do not have permission for this action.' }); }
async function verifyCaptcha(token) {
  if (!process.env.TURNSTILE_SECRET_KEY) return process.env.NODE_ENV !== 'production';
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token });
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = await r.json(); return data.success === true;
  } catch { return false; }
}

app.get('/api/health', (_req,res) => res.json({ ok: true, app: 'BIG CARRY BAG website' }));
app.post('/api/auth/register', async (req,res) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name || !email || !password || password.length < 8) return res.status(400).json({ error: 'Enter your name, email and a password of at least 8 characters.' });
    if (await User.findOne({ email: email.toLowerCase() })) return res.status(409).json({ error: 'This email is already registered.' });
    const user = await User.create({ name, email, phone, passwordHash: await bcrypt.hash(password, 12), role: 'customer' });
    res.status(201).json({ token: tokenFor(user), user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
  } catch (e) { res.status(500).json({ error: 'Could not create account.' }); }
});
app.post('/api/auth/login', async (req,res) => {
  const email = String(req.body.email || '').toLowerCase(); const user = await User.findOne({ email });
  if (!user || !await bcrypt.compare(req.body.password || '', user.passwordHash)) return res.status(401).json({ error: 'Incorrect email or password.' });
  res.json({ token: tokenFor(user), user: { id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
});
app.get('/api/products', async (_req,res) => res.json(await Product.find().sort({ createdAt: -1 }).lean()));
app.get('/api/products/:id', async (req,res) => { const p = await Product.findById(req.params.id); if (!p) return res.status(404).json({error:'Product not found'}); res.json(p); });
app.post('/api/products', auth, roles('owner','admin'), async (req,res) => {
  const { name, description, category, price, imageUrl, stock, comparisons } = req.body;
  if (!name || !Number.isFinite(Number(price)) || Number(price) < 0) return res.status(400).json({error:'Enter a product name and valid price.'});
  const p = await Product.create({ name, description, category, price: Number(price), imageUrl, stock: Number(stock || 0), comparisons: (comparisons || []).map(c => ({...c, checkedAt: new Date()})), createdBy: req.user.email });
  res.status(201).json(p);
});
app.patch('/api/products/:id', auth, roles('owner','admin'), async (req,res) => {
  const allowed = ['name','description','category','price','imageUrl','stock','comparisons'];
  const changes = {}; for (const k of allowed) if (req.body[k] !== undefined) changes[k] = req.body[k];
  if (changes.price !== undefined && (!Number.isFinite(Number(changes.price)) || Number(changes.price) < 0)) return res.status(400).json({error:'Invalid price.'});
  if (changes.price !== undefined) changes.price = Number(changes.price);
  const p = await Product.findByIdAndUpdate(req.params.id, changes, {new:true, runValidators:true});
  if (!p) return res.status(404).json({error:'Product not found'}); res.json(p);
});
app.delete('/api/products/:id', auth, roles('owner','admin'), async (req,res) => { await Product.findByIdAndDelete(req.params.id); res.json({ok:true}); });
app.post('/api/price-requests', auth, roles('retailer'), async (req,res) => {
  const { productId, requestedPrice, reason } = req.body;
  if (!mongoose.isValidObjectId(productId) || !Number.isFinite(Number(requestedPrice)) || Number(requestedPrice) < 0) return res.status(400).json({error:'Enter a valid product and requested price.'});
  const product = await Product.findById(productId); if (!product) return res.status(404).json({error:'Product not found'});
  const request = await PriceRequest.create({ productId, retailerId: req.user.id, requestedPrice: Number(requestedPrice), reason }); res.status(201).json(request);
});
app.get('/api/price-requests', auth, roles('owner','admin'), async (_req,res) => res.json(await PriceRequest.find({status:'pending'}).populate('productId','name price').populate('retailerId','name email').sort({createdAt:1})));
app.patch('/api/price-requests/:id', auth, roles('owner','admin'), async (req,res) => {
  const { decision } = req.body; if (!['approve','reject'].includes(decision)) return res.status(400).json({error:'Decision must be approve or reject.'});
  const request = await PriceRequest.findById(req.params.id); if (!request || request.status !== 'pending') return res.status(404).json({error:'Pending request not found.'});
  if (decision === 'approve') { await Product.findByIdAndUpdate(request.productId, {price: request.requestedPrice}); request.status = 'approved'; }
  else request.status = 'rejected';
  request.reviewedBy = req.user.email; request.reviewedAt = new Date(); await request.save(); res.json(request);
});
app.post('/api/orders', auth, roles('customer','owner','admin'), async (req,res) => {
  const { items, captchaToken } = req.body;
  if (!await verifyCaptcha(captchaToken)) return res.status(400).json({error:'CAPTCHA verification failed. Please complete it and try again.'});
  if (!Array.isArray(items) || !items.length) return res.status(400).json({error:'Your cart is empty.'});
  const orderItems = []; let total = 0;
  for (const item of items) {
    if (!mongoose.isValidObjectId(item.productId) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 50) return res.status(400).json({error:'Invalid cart item.'});
    const p = await Product.findById(item.productId); if (!p) return res.status(400).json({error:'A product is no longer available.'});
    orderItems.push({productId:String(p._id), name:p.name, quantity:Number(item.quantity), unitPrice:p.price}); total += p.price * Number(item.quantity);
  }
  const order = await Order.create({customerId:req.user.id, items:orderItems, total}); res.status(201).json({message:'Demo order placed. No payment was collected.', order});
});
app.get('/api/orders/mine', auth, async (req,res) => res.json(await Order.find({customerId:req.user.id}).sort({createdAt:-1})));
app.get('/api/orders', auth, roles('owner','admin'), async (_req,res) => res.json(await Order.find().populate('customerId','name email phone').sort({createdAt:-1})));
app.patch('/api/team/:id/role', auth, roles('owner'), async (req,res) => {
  const { role } = req.body; if (!['admin','retailer','customer'].includes(role)) return res.status(400).json({error:'Invalid role.'});
  const u = await User.findByIdAndUpdate(req.params.id,{role},{new:true}).select('-passwordHash'); if (!u) return res.status(404).json({error:'User not found'}); res.json(u);
});
app.get('/api/team', auth, roles('owner'), async (_req,res) => res.json(await User.find().select('-passwordHash').sort({createdAt:-1})));
app.post('/api/ai/recommendations', auth, async (_req,res) => res.json({message:'Demo recommendations: connect a trusted AI recommendation service to enable personalized results.', recommendations:[]}));
app.post('/api/ai/chat', async (req,res) => res.json({reply:`Welcome to BIG CARRY BAG! I can help with products, shopping and orders. This is the demo chatbot; connect an AI service to enable live AI answers.`}));

async function start() {
  if (!process.env.MONGO_URI) { console.error('Set MONGO_URI in .env before starting.'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  const ownerEmail = (process.env.OWNER_EMAIL || 'shaikfaridbasha1901@gmail.com').toLowerCase();
  if (process.env.OWNER_PASSWORD && !await User.findOne({email:ownerEmail})) {
    await User.create({name:'SHAIK FARID BASHA', email:ownerEmail, phone:'', passwordHash:await bcrypt.hash(process.env.OWNER_PASSWORD,12), role:'owner'});
    console.log('Initial owner account created. Change and protect OWNER_PASSWORD.');
  }
  app.listen(PORT, () => console.log(`BIG CARRY BAG website running on port ${PORT}`));
}
start().catch(err => { console.error(err); process.exit(1); });
