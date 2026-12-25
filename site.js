/* EDIT ONLY THIS BLOCK. These details appear on every page. */
const SITE = {
  name: 'CityScope 3D',
  owner: 'YOUR NAME OR BUSINESS NAME',
  email: 'youremail@example.com',
  phone: '+91 00000 00000',
  whatsapp: '910000000000',          // country code + number, no + or spaces
  address: 'Vijayawada, Andhra Pradesh, India'
};
document.querySelectorAll('[data-site]').forEach(e => { e.textContent = SITE[e.dataset.site] || ''; });
document.querySelectorAll('[data-mail]').forEach(e => { e.href = 'mailto:' + SITE.email; });
document.querySelectorAll('[data-tel]').forEach(e => { e.href = 'tel:' + SITE.phone.replace(/[^\d+]/g, ''); });
document.querySelectorAll('[data-wa]').forEach(e => { e.href = 'https://wa.me/' + SITE.whatsapp; });
const cf = document.getElementById('contact-form');
if (cf) cf.addEventListener('submit', ev => {
  ev.preventDefault();
  const f = new FormData(cf);
  const body = 'Name: ' + f.get('name') + '\nEmail: ' + f.get('email') + '\n\n' + f.get('message');
  location.href = 'mailto:' + SITE.email + '?subject=' + encodeURIComponent('[CityScope] ' + f.get('topic')) + '&body=' + encodeURIComponent(body);
});
