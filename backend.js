// CityScope backend (Supabase). Fill in these two values from your project's API settings.
const SB_URL = new URL('https://awjpgsrglduwozjiazlu.supabase.co').origin;
const SB_KEY = 'sb_publishable_mawVq36W_ZQmJeiKD1f0ZQ_lV2yQekr'; // never the secret / service_role key


const sb = window.supabase.createClient(SB_URL, SB_KEY);
const HERE = location.origin + location.pathname;
const clean = v => String(v ?? '').replace(/[<>"'`\\&]/g, c => ({'<':'‹','>':'›','"':'”',"'":'’','`':'’','\\':'/','&':'and'}[c]));
let sbUser = null;

// Two categories your form offers but the page's list was missing
categories.push({id:'pets',name:'Pet Services',icon:'🐾',color:'#84cc16'},{id:'home',name:'Home Services',icon:'🏡',color:'#fb7185'});
categoryIcons.pets = ['🐾','🐶','🐱','🦴']; categoryIcons.home = ['🏡','🧹','🔨','🔌'];
buildCategoryBar();
// Hide the old browser-only forgot-password screen; the code-based one below replaces it
document.head.insertAdjacentHTML('beforeend','<style>#forgot-link{display:none!important}</style>');
const safeUrl = u => /^https?:\/\/[^\s<>"']+$/i.test(u || '') ? u : '';

// Remove the old browser-only accounts and listings
saved.forEach(d => dropListing(d.id)); saved.length = 0;
['cityscope-listings','cityscope-users','cityscope-session'].forEach(k => localStorage.removeItem(k));

getCurrentUser = () => sbUser;
logoutUser = async () => { await sb.auth.signOut(); };

function dropListing(id) {
  const i = businesses.findIndex(b => b.id === id); if (i > -1) businesses.splice(i, 1);
  const j = buildings.findIndex(g => g.userData.bizId === id);
  if (j > -1) { scene.remove(buildings[j]); buildings.splice(j, 1); }
}

async function loadListings() {
  const { data, error } = await sb.from('listings').select('id,owner,owner_name,data,approved,paid_until,created_at').order('id');
  if (error) return showToast('Could not load listings', error.message, 'warning');
  businesses.filter(b => b.dbId).forEach(b => dropListing(b.id));
  const today = new Date().toLocaleDateString('en-CA');
  data.forEach(row => {
    const slot = findFreeBlockSlot(); if (!slot) return;
    const d = row.data, hours = {};
    DAYS.forEach(k => hours[k] = clean(d.hours?.[k] || 'Closed'));
    const status = !row.approved ? ' (awaiting approval)' : row.paid_until < today ? ' (expired)' : '';
    const biz = { id: 1000000 + row.id, dbId: row.id, owner: row.owner,
      ownerName: clean(row.owner_name) + status,
      name: clean(d.name), category: d.category, desc: clean(d.desc), phone: clean(d.phone),
      address: clean(d.address), website: safeUrl(d.website), icon: clean(d.icon), hours, rating: 0, reviews: 0, open: false,
      height: Math.min(6, Math.max(2.5, +d.height || 3)),
      color: categories.find(c => c.id === d.category).color, ...slot };
    biz.pos = getBlockPosition(slot.blockIdx, slot.slotIdx);
    liveStatus(biz); businesses.push(biz); createBuildingMesh(biz);
  });
  applyFilters();
}

// Save new listings to the database (reuses the page's own form checks)
const localSubmit = submitBusiness;
submitBusiness = async () => {
  const before = saved.length;
  localSubmit();
  if (saved.length === before) return; // validation failed
  const d = saved.pop();
  localStorage.removeItem('cityscope-listings');
  const { name, category, desc, phone, address, website, hours, icon, height } = d;
  const { error } = await sb.from('listings').insert({ owner_name: sbUser.name,
    data: { name, category, desc, phone, address, website, hours, icon, height } });
  dropListing(d.id);
  await loadListings();
  if (error) showToast('Not saved', error.message, 'warning');
  else showToast('Submitted!', 'Your listing will be public after approval.');
};

// Delete your own listing
const baseDetail = showDetailPanel;
showDetailPanel = biz => {
  baseDetail(biz);
  if (!biz.dbId || biz.owner !== sbUser?.id) return;
  const btn = document.createElement('button');
  btn.className = 'mm-logout-btn'; btn.style.marginTop = '10px'; btn.textContent = 'Delete my listing';
  btn.onclick = async () => {
    if (!confirm('Delete this listing?')) return;
    const { error } = await sb.from('listings').delete().eq('id', biz.dbId);
    if (error) return showToast('Not deleted', error.message, 'warning');
    document.getElementById('panel-close').click();
    dropListing(biz.id); applyFilters();
  };
  document.querySelector('.business-card-detail').appendChild(btn);
};

// Take over the page's buttons before its old handlers run
window.addEventListener('click', e => {
  if (e.target.closest('#modal-submit')) { e.stopPropagation(); submitBusiness(); }
}, true);

window.addEventListener('submit', async e => {
  if (e.target.id !== 'auth-form') return;
  e.preventDefault(); e.stopPropagation();
  const v = id => document.getElementById(id).value;
  const email = v('auth-email').trim(), password = v('auth-password'), name = v('auth-name').trim();
  if (!email || password.length < 6) return showAuthError('Enter your email and a password of 6+ characters.');
  if (authMode === 'signup') {
    if (!name) return showAuthError('Please enter your name.');
    if (password !== v('auth-confirm')) return showAuthError('Passwords do not match.');
    if (!validatePassword(password).valid) return showAuthError('Password needs 8+ characters with uppercase, lowercase, a number and a symbol.');
    const { error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: HERE } });
    if (error) return showAuthError(error.message);
    closeAuthModal(); codeBox(email, 'email');
  } else {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error?.code === 'email_not_confirmed') { await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: HERE } }); closeAuthModal(); return codeBox(email, 'email'); }
    if (error) return showAuthError(error.message);
    closeAuthModal(); showToast('Welcome Back!', 'You are signed in.');
  }
}, true);

// Email OTP box: verify signup, sign in without password, or reset password
function codeBox(email, type) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:998;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:20px';
  box.innerHTML = '<div style="width:100%;max-width:340px;text-align:center"><h3>Enter the code from your email</h3><input class="form-input" style="width:100%;margin:12px 0;text-align:center;letter-spacing:6px" inputmode="numeric" autocomplete="one-time-code" maxlength="10"><button class="auth-submit">Verify</button><button class="modal-btn-secondary modal-btn" style="margin:12px auto">Cancel</button></div>';
  const [ok, cancel] = box.querySelectorAll('button');
  cancel.onclick = () => box.remove();
  ok.onclick = async () => {
    const { error } = await sb.auth.verifyOtp({ email, token: box.querySelector('input').value.trim(), type });
    if (error) return showToast('Code not accepted', error.message, 'warning');
    box.remove();
    if (type === 'recovery') newPasswordBox(); else showToast('Verified', 'You are signed in.');
  };
  document.body.appendChild(box);
}

const link = (text, type, send) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = text;
  b.style.cssText = 'background:none;border:0;color:#a78bfa;cursor:pointer;padding:10px 0;width:100%';
  b.onclick = async () => {
    const email = document.getElementById('auth-email').value.trim();
    if (!email) return showAuthError('Type your email address first.');
    const { error } = await send(email);
    if (error) return showAuthError(error.message);
    closeAuthModal(); codeBox(email, type);
  };
  document.getElementById('auth-form').appendChild(b);
};
link('Sign in with email OTP', 'email', async email => {
  const res = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (res.error?.code === 'otp_disabled' || /signups not allowed/i.test(res.error?.message || '')) {
    switchAuthTab('signup');
    return { error: { message: 'No account found for this email. Please create one first.' } };
  }
  return res;
});
link('Forgot password?', 'recovery', email => sb.auth.resetPasswordForEmail(email, { redirectTo: HERE }));
link('Resend verification code', 'email', email => sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: HERE } }));
document.querySelector('.auth-divider').nextElementSibling.textContent = 'Your account and listings are stored securely with Supabase.';

// Screen shown after clicking the reset-password email
function newPasswordBox() {
  if (document.getElementById('new-pw')) return;
  const box = document.createElement('div');
  box.id = 'new-pw';
  box.style.cssText = 'position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:20px';
  box.innerHTML = '<div style="width:100%;max-width:340px"><h3>Set a new password</h3><input type="password" class="form-input" style="width:100%;margin:12px 0" placeholder="8+ characters, upper, lower, number, symbol" autocomplete="new-password"><button class="auth-submit">Save password</button></div>';
  box.querySelector('button').onclick = async () => {
    const pw = box.querySelector('input').value;
    if (!validatePassword(pw).valid) return showToast('Weak password', 'Use 8+ characters with uppercase, lowercase, a number and a symbol.', 'warning');
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) return showToast('Not changed', error.message, 'warning');
    box.remove(); showToast('Password changed', 'Use it next time you sign in.');
  };
  document.body.appendChild(box);
}

sb.auth.onAuthStateChange((event, session) => {
  const u = session?.user;
  sbUser = u ? { id: u.id, email: clean(u.email), name: clean(u.user_metadata?.name || u.email.split('@')[0]).slice(0, 80) } : null;
  setTimeout(() => {
    updateAuthUI();
    if (event === 'PASSWORD_RECOVERY') newPasswordBox();
    if (['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT'].includes(event)) loadListings();
  });
});
