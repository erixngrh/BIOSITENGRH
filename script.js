tailwind.config = {
  theme: { extend: {
    fontFamily: { sans: ['"Plus Jakarta Sans"', 'sans-serif'], mono: ['"JetBrains Mono"', 'monospace'] },
    colors: { obsidian:'#09090B', charcoal:'#121215', surface:'#18181C',
      gold:{300:'#FCD34D',400:'#FBBF24',500:'#D4AF37',600:'#B48E26'} }
  }}
};

const SUPABASE_URL = 'https://ctojzlvzscoqlvcvzihs.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_q_vqm25lCxpQSkJlYKLRsg_96Zp4ulz';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const STORAGE_KEYS = {
  DRIVE_URL:'erix_drive_url_v1', PUBLIC_PASS:'erix_public_pass_v1',
  QRIS_DATA:'erix_qris_image_v1', PHOTO_DATA:'erix_profile_photo_v1'
};
let isQrisAuthorized = false;
let pendingProtectedAction = 'qris';
let pendingPhotoFile = null;
let siteSettings = { drive_url:null, qris_path:null, photo_path:null };
let toastTimer;

document.addEventListener('DOMContentLoaded', async () => {
  lucide.createIcons();
  document.getElementById('yearText').textContent = new Date().getFullYear();
  initCard3DTilt();
  await loadCloudSettings();
  await loadSavedMedia();
  updateDriveCardUI();
  await loadSiteLinks();
});

function showToast(message) {
  const toast=document.getElementById('toastNotification');
  const msg=document.getElementById('toastMessage');
  if (!toast || !msg) return;
  msg.textContent=message;
  toast.classList.remove('opacity-0','translate-y-4','pointer-events-none');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.add('opacity-0','translate-y-4','pointer-events-none'),2800);
}
async function getAdminSession() {
  const {data:{session}}=await sb.auth.getSession();
  if (session) return session;
  const email=window.prompt('Email admin Supabase:');
  if (!email) return null;
  const password=window.prompt('Password akun Supabase:');
  if (!password) return null;
  const {data,error}=await sb.auth.signInWithPassword({email,password});
  if (error) { showToast('Login gagal: '+error.message); return null; }
  if (data.user.email.toLowerCase() !== 'marcelinuserix@gmail.com') {
    await sb.auth.signOut(); showToast('Akun ini bukan admin website.'); return null;
  }
  showToast('Login admin berhasil.');
  return data.session;
}
async function requireAdmin() {
  const {data:{session}}=await sb.auth.getSession();
  if (session && session.user.email.toLowerCase()==='marcelinuserix@gmail.com') return session;
  return await getAdminSession();
}
async function loadCloudSettings() {
  const {data,error}=await sb.from('site_settings').select('drive_url,qris_path,photo_path').eq('id',true).maybeSingle();
  if (error) { console.error(error); showToast('Pengaturan online belum dapat dimuat.'); return; }
  if (data) siteSettings=data;
}
async function saveCloudSettings(patch) {
  const session=await requireAdmin(); if(!session) return false;
  siteSettings={...siteSettings,...patch};
  const {error}=await sb.from('site_settings').upsert({id:true,...siteSettings,updated_at:new Date().toISOString()});
  if(error){console.error(error);showToast('Gagal menyimpan: '+error.message);return false;}
  return true;
}
async function uploadMedia(file, path) {
  const session=await requireAdmin(); if(!session) return null;
  const {error}=await sb.storage.from('site-media').upload(path,file,{upsert:true,contentType:file.type||'application/octet-stream'});
  if(error){console.error(error);showToast('Upload gagal: '+error.message);return null;}
  const {data}=sb.storage.from('site-media').getPublicUrl(path);
  return data.publicUrl;
}
function dataUrlToFile(dataUrl, filename) {
  const [meta,content]=dataUrl.split(',');
  const mime=(meta.match(/data:(.*?);base64/)||[])[1]||'image/png';
  const binary=atob(content); const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  return new File([bytes],filename,{type:mime});
}
async function migrateLegacyData() {
  const legacyDrive=localStorage.getItem(STORAGE_KEYS.DRIVE_URL);
  const legacyPass=localStorage.getItem(STORAGE_KEYS.PUBLIC_PASS);
  const legacyPhoto=localStorage.getItem(STORAGE_KEYS.PHOTO_DATA);
  const legacyQris=localStorage.getItem(STORAGE_KEYS.QRIS_DATA);
  let changed=false;
  if(legacyDrive && !siteSettings.drive_url){siteSettings.drive_url=legacyDrive;changed=true;}
  if(legacyPhoto && !siteSettings.photo_path){
    const url=await uploadMedia(dataUrlToFile(legacyPhoto,'profile.jpg'),'profile/profile.jpg');
    if(url){siteSettings.photo_path='profile/profile.jpg';document.getElementById('idPhotoImg').src=url;changed=true;}
  }
  if(legacyQris && !siteSettings.qris_path){
    const url=await uploadMedia(dataUrlToFile(legacyQris,'qris.png'),'qris/qris.png');
    if(url){siteSettings.qris_path='qris/qris.png';renderQrisImage(url);changed=true;}
  }
  if(changed){
    const ok=await saveCloudSettings({drive_url:siteSettings.drive_url,qris_path:siteSettings.qris_path,photo_path:siteSettings.photo_path});
    if(ok) showToast('Data lama berhasil dipindahkan ke penyimpanan online.');
  }
  if(legacyPass){
    const {error}=await sb.from('site_secrets').upsert({id:true,public_pass:legacyPass});
    if(!error) showToast('Password publik lama berhasil dipindahkan.');
    else console.warn('Migrasi password publik memerlukan tabel site_secrets:',error.message);
  }
  // Data localStorage sengaja tidak dihapus sampai pengguna memastikan migrasi.
}
function openProtectedActionPrompt(action) {
  pendingProtectedAction=action;
  isQrisAuthorized=false;
  const panel=document.getElementById('qrisPinPanel');
  panel.classList.remove('hidden');
  const title=document.getElementById('qrisPinTitle');
  const button=document.getElementById('qrisPinSubmit');
  title.textContent=action==='photo'?'Login akun admin untuk Ganti Foto':'Login akun admin untuk Ganti QRIS';
  button.textContent=action==='photo'?'Simpan Foto':'Pilih File';
  const input=document.getElementById('qrisPinInput');
  input.value='';
  input.placeholder='Password akun admin Supabase';
  input.focus();
}
function requestQrisPin() { openProtectedActionPrompt('qris'); }
function closeQrisPinPanel(){
  document.getElementById('qrisPinPanel').classList.add('hidden');
  document.getElementById('qrisPinInput').value='';
  isQrisAuthorized=false;
  pendingPhotoFile=null;
}
async function verifyQrisPin(){
  const password=document.getElementById('qrisPinInput').value;
  if(!password){showToast('Masukkan password akun admin.');return;}
  const {data,error}=await sb.auth.signInWithPassword({
    email:'marcelinuserix@gmail.com',
    password
  });
  if(error){
    isQrisAuthorized=false;
    showToast('Password admin salah atau login gagal.');
    console.error(error);
    return;
  }
  if(data.user?.email?.toLowerCase()!=='marcelinuserix@gmail.com'){
    await sb.auth.signOut();
    isQrisAuthorized=false;
    showToast('Akun ini bukan admin website.');
    return;
  }
  isQrisAuthorized=true;
  document.getElementById('qrisPinPanel').classList.add('hidden');
  document.getElementById('qrisPinInput').value='';
  if(pendingProtectedAction==='photo'){
    const file=pendingPhotoFile;
    pendingPhotoFile=null;
    if(file){
      const url=await uploadMedia(file,'profile/profile.jpg');
      if(url && await saveCloudSettings({photo_path:'profile/profile.jpg'})){
        document.getElementById('idPhotoImg').src=url;
        showToast('Foto profil diperbarui untuk semua perangkat.');
      }
    }
    isQrisAuthorized=false;
    return;
  }
  showToast('Verifikasi admin berhasil. Pilih gambar QRIS.');
  document.getElementById('qrisUploadInput').click();
}
async function handleQrisUpload(event) {
  if(!isQrisAuthorized){event.target.value='';showToast('Login admin diperlukan.');return;}
  const file=event.target.files[0]; if(!file){isQrisAuthorized=false;return;}
  const url=await uploadMedia(file,'qris/qris.png');
  if(url && await saveCloudSettings({qris_path:'qris/qris.png'})){renderQrisImage(url);showToast('QRIS diperbarui untuk semua perangkat.');}
  isQrisAuthorized=false;event.target.value='';
}
async function resetQrisWithPin(){
  const session=await requireAdmin();if(!session)return;
  const {error}=await sb.storage.from('site-media').remove(['qris/qris.png']);
  if(error){showToast('Gagal menghapus QRIS: '+error.message);return;}
  await saveCloudSettings({qris_path:null});
  document.getElementById('uploadedQrisImage').src='';
  document.getElementById('uploadedQrisImage').classList.add('hidden');
  document.getElementById('placeholderQrisSvg').classList.remove('hidden');
  showToast('QRIS online dihapus.');
}
function renderQrisImage(src){
  const img=document.getElementById('uploadedQrisImage');
  img.src=src;img.classList.remove('hidden');
  document.getElementById('placeholderQrisSvg').classList.add('hidden');
}
function openQrisZoomModal(){
  const modal=document.getElementById('qrisZoomModal'),container=document.getElementById('qrisZoomContainer');
  const img=document.getElementById('uploadedQrisImage');container.innerHTML='';
  if(!img.classList.contains('hidden')&&img.src){const clone=document.createElement('img');clone.src=img.src;clone.alt='QRIS';clone.className='w-full h-full object-contain rounded-lg';container.appendChild(clone);}
  else container.appendChild(document.getElementById('placeholderQrisSvg').cloneNode(true));
  modal.classList.remove('hidden');modal.classList.add('flex');
}
function closeQrisZoomModal(){const m=document.getElementById('qrisZoomModal');m.classList.add('hidden');m.classList.remove('flex');}
function downloadQrisImage(){
  const img=document.getElementById('uploadedQrisImage');
  if(!img.classList.contains('hidden')&&img.src){const a=document.createElement('a');a.href=img.src;a.download='QRIS-Marcelinus-Erix-Nugroho.png';a.click();return;}
  showToast('Belum ada gambar QRIS untuk diunduh.');
}
function updateDriveCardUI(){
  const ready=!!siteSettings.drive_url;
  const badge=document.getElementById('driveStatusBadge');
  const subtitle=document.getElementById('driveUrlSubtitle');
  const title=document.getElementById('driveCardTitle');
  const icon=document.getElementById('driveCardIcon');
  const action=document.getElementById('driveCardAction');
  if(ready){
    title.textContent='Akses Portofolio';
    badge.textContent='TERSEDIA';
    badge.className='px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-mono text-emerald-300 shrink-0';
    subtitle.textContent='Klik di sini untuk membuka link portofolio';
    icon.setAttribute('data-lucide','folder-open');
    action.setAttribute('data-lucide','external-link');
  } else {
    title.textContent='Portofolio Google Drive';
    badge.textContent='BELUM TERSEDIA';
    badge.className='px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-mono text-zinc-400 shrink-0';
    subtitle.textContent='Link portofolio belum ditambahkan';
    icon.setAttribute('data-lucide','folder-lock');
    action.setAttribute('data-lucide','lock');
  }
  if(window.lucide) lucide.createIcons();
}
function requestAdminPin(){closeAdminPanels();document.getElementById('adminPinPanel').classList.remove('hidden');}
function closeAdminPanels(){
  document.getElementById('adminPinPanel').classList.add('hidden');
  document.getElementById('driveEditorPanel').classList.add('hidden');
  document.getElementById('adminPinInput').value='';
  document.getElementById('adminPinError').classList.add('hidden');
}
async function verifyAdminPin(){
  const input=document.getElementById('adminPinInput');
  const errorBox=document.getElementById('adminPinError');
  const password=input.value;
  if(!password){
    errorBox.textContent='Masukkan password akun admin.';
    errorBox.classList.remove('hidden');
    return;
  }
  const button=document.querySelector('#adminPinPanel button[onclick="verifyAdminPin()"]');
  if(button){button.disabled=true;button.textContent='Memeriksa...';}
  const {data,error}=await sb.auth.signInWithPassword({
    email:'marcelinuserix@gmail.com',
    password
  });
  if(button){button.disabled=false;button.textContent='Buka';}
  if(error || data.user?.email?.toLowerCase()!=='marcelinuserix@gmail.com'){
    if(!error) await sb.auth.signOut();
    errorBox.textContent='Password salah. Gunakan password akun admin yang benar.';
    errorBox.classList.remove('hidden');
    input.focus();
    return;
  }
  input.value='';
  document.getElementById('adminPinPanel').classList.add('hidden');
  document.getElementById('driveUrlInput').value=siteSettings.drive_url||'';
  document.getElementById('setPublicPassInput').value='';
  document.getElementById('driveEditorPanel').classList.remove('hidden');
  errorBox.classList.add('hidden');
  showToast('Login admin berhasil.');
  await renderAdminSiteLinks();
  if(Object.values(STORAGE_KEYS).some(k=>localStorage.getItem(k))) await migrateLegacyData();
}
async function saveDriveSettings(){
  const button=document.querySelector('#driveEditorPanel button[onclick="saveDriveSettings()"]');
  const url=document.getElementById('driveUrlInput').value.trim();
  const pubPass=document.getElementById('setPublicPassInput').value.trim();
  const validUrl=!url||/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(url);
  if(!validUrl){showToast('Masukkan tautan Google Drive yang valid.');return;}
  if(button){button.disabled=true;button.textContent='Menyimpan...';}
  try{
    const session=await requireAdmin();
    if(!session)return;
    const saved=await saveCloudSettings({drive_url:url||null});
    if(!saved)return;
    if(pubPass){
      const {error}=await sb.from('site_secrets').upsert({id:true,public_pass:pubPass});
      if(error){
        console.error('Gagal menyimpan password publik:',error);
        showToast('Link tersimpan, tetapi password gagal: '+error.message);
        return;
      }
    }
    updateDriveCardUI();
    closeAdminPanels();
    showToast(pubPass?'Link dan password publik berhasil disimpan.':'Link berhasil dipublikasikan. Password publik tidak diubah.');
  }catch(error){
    console.error('Kesalahan saat menyimpan pengaturan:',error);
    showToast('Gagal menyimpan: '+(error?.message||'Kesalahan tidak diketahui.'));
  }finally{
    if(button){button.disabled=false;button.textContent='Simpan & Publikasikan';}
  }
}
async function clearDriveUrl(){
  const session=await requireAdmin();if(!session)return;
  if(!(await saveCloudSettings({drive_url:null})))return;
  document.getElementById('driveUrlInput').value='';
  updateDriveCardUI();closeAdminPanels();showToast('Tautan Google Drive dihapus dari semua perangkat.');
}
async function handlePublicDriveClick(){
  if(!siteSettings.drive_url){showToast('Tautan portofolio belum ditambahkan pemilik.');return;}
  const {data,error}=await sb.rpc('has_portfolio_password');
  if(error){showToast('Pengaturan akses belum siap. Jalankan SQL pembaruan database.');return;}
  if(!data){window.open(siteSettings.drive_url,'_blank','noopener,noreferrer');return;}
  const modal=document.getElementById('publicPasswordModal');
  document.getElementById('publicPasswordInput').value='';
  document.getElementById('publicPasswordError').classList.add('hidden');
  modal.classList.remove('hidden');modal.classList.add('flex');
  setTimeout(()=>document.getElementById('publicPasswordInput').focus(),50);
}
function closePublicPasswordModal(){const m=document.getElementById('publicPasswordModal');m.classList.add('hidden');m.classList.remove('flex');}
async function verifyPublicPassword(){
  const entered=document.getElementById('publicPasswordInput').value;
  const {data,error}=await sb.rpc('verify_portfolio_password',{input_password:entered});
  if(error){console.error(error);document.getElementById('publicPasswordError').classList.remove('hidden');return;}
  if(data){closePublicPasswordModal();window.open(data,'_blank','noopener,noreferrer');}
  else document.getElementById('publicPasswordError').classList.remove('hidden');
}
async function updateIdPhoto(event){
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  if(!file.type.startsWith('image/')){showToast('Pilih file gambar yang valid.');return;}
  pendingPhotoFile=file;
  openProtectedActionPrompt('photo');
}
async function loadSavedMedia(){
  if(siteSettings.qris_path){const {data}=sb.storage.from('site-media').getPublicUrl(siteSettings.qris_path);renderQrisImage(data.publicUrl);}
  if(siteSettings.photo_path){const {data}=sb.storage.from('site-media').getPublicUrl(siteSettings.photo_path);document.getElementById('idPhotoImg').src=data.publicUrl;}
  await migrateLegacyDataIfAdmin();
}
async function migrateLegacyDataIfAdmin(){
  const hasLegacy=Object.values(STORAGE_KEYS).some(k=>localStorage.getItem(k));
  if(!hasLegacy)return;
  const {data:{session}}=await sb.auth.getSession();
  if(session?.user?.email?.toLowerCase()==='marcelinuserix@gmail.com'){
    await migrateLegacyData();
  } else {
    // Migrasi dilakukan hanya setelah admin login pada perangkat lama.
    const legacyDrive=localStorage.getItem(STORAGE_KEYS.DRIVE_URL);
    if(legacyDrive&&!siteSettings.drive_url)showToast('Data lama ditemukan di perangkat ini. Login admin untuk memindahkannya ke online.');
  }
}
function copyEmailAddress(){
  navigator.clipboard.writeText('marcelinuserix@gmail.com').then(()=>showToast('Email disalin!')).catch(()=>showToast('Gagal menyalin email.'));
}
function initCard3DTilt(){
  const card=document.getElementById('creatorIdCard');if(!card)return;
  card.addEventListener('mousemove',e=>{
    const r=card.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    card.style.setProperty('--mouse-x',`${x/r.width*100}%`);
    card.style.setProperty('--mouse-y',`${y/r.height*100}%`);
    card.style.transform=`rotateX(${((y-r.height/2)/(r.height/2))*-6}deg) rotateY(${((x-r.width/2)/(r.width/2))*6}deg)`;
  });
  card.addEventListener('mouseleave',()=>card.style.transform='rotateX(0deg) rotateY(0deg)');
}


function isValidExternalUrl(value){
  try{
    const url=new URL(value);
    return url.protocol==='https:' || url.protocol==='http:';
  }catch(_){return false;}
}
async function loadSiteLinks(){
  const {data,error}=await sb.from('site_links').select('id,title,url,created_at').order('created_at',{ascending:false});
  if(error){
    console.error('Gagal memuat tautan:',error);
    const section=document.getElementById('publicLinksSection');
    if(section) section.classList.add('hidden');
    return;
  }
  renderPublicSiteLinks(data||[]);
}
function renderPublicSiteLinks(links){
  const section=document.getElementById('publicLinksSection');
  const list=document.getElementById('publicLinksList');
  const count=document.getElementById('publicLinksCount');
  if(!section||!list)return;
  list.replaceChildren();
  if(!links.length){section.classList.add('hidden');return;}
  section.classList.remove('hidden');
  if(count)count.textContent=links.length+' tautan';
  links.forEach(item=>{
    if(!isValidExternalUrl(item.url))return;
    const a=document.createElement('a');
    a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';
    a.className='w-full p-3.5 sm:p-4 rounded-2xl bg-charcoal hover:bg-surface border border-zinc-800 hover:border-gold-500/40 transition-all flex items-center gap-3.5 group';
    const iconWrap=document.createElement('div');
    iconWrap.className='w-11 h-11 rounded-xl bg-surface group-hover:bg-obsidian border border-zinc-800 flex items-center justify-center text-gold-400 shrink-0';
    const icon=document.createElement('i');icon.setAttribute('data-lucide','link-2');icon.className='w-5 h-5';iconWrap.appendChild(icon);
    const textWrap=document.createElement('div');textWrap.className='min-w-0 flex-1';
    const title=document.createElement('p');title.className='text-sm font-semibold text-white group-hover:text-gold-300 transition-colors';title.textContent=item.title;
    const subtitle=document.createElement('p');subtitle.className='text-xs text-zinc-400 truncate';subtitle.textContent=item.url;
    textWrap.append(title,subtitle);
    const arrow=document.createElement('i');arrow.setAttribute('data-lucide','arrow-up-right');arrow.className='w-4 h-4 text-zinc-500 group-hover:text-zinc-300 shrink-0';
    a.append(iconWrap,textWrap,arrow);list.appendChild(a);
  });
  if(window.lucide)lucide.createIcons();
}
async function renderAdminSiteLinks(){
  const target=document.getElementById('adminSiteLinksList');
  if(!target)return;
  const {data:{session}}=await sb.auth.getSession();
  if(!session||session.user.email?.toLowerCase()!=='marcelinuserix@gmail.com'){
    target.textContent='Login admin diperlukan untuk mengelola tautan.';
    return;
  }
  const {data,error}=await sb.from('site_links').select('id,title,url').order('created_at',{ascending:false});
  if(error){target.textContent='Gagal memuat daftar: '+error.message;return;}
  target.replaceChildren();
  if(!data?.length){target.textContent='Belum ada tautan tambahan.';return;}
  data.forEach(item=>{
    const row=document.createElement('div');
    row.className='flex items-center gap-2 rounded-xl bg-surface border border-zinc-800 p-2';
    const info=document.createElement('div');info.className='min-w-0 flex-1';
    const title=document.createElement('p');title.className='text-xs font-semibold text-white truncate';title.textContent=item.title;
    const url=document.createElement('p');url.className='text-[10px] text-zinc-500 truncate';url.textContent=item.url;
    info.append(title,url);
    const del=document.createElement('button');del.type='button';del.textContent='Hapus';
    del.className='px-2.5 py-1.5 rounded-lg border border-red-500/30 text-[10px] font-semibold text-red-300 hover:bg-red-950/40';
    del.addEventListener('click',()=>deleteSiteLink(item.id,item.title));
    row.append(info,del);target.appendChild(row);
  });
}
async function addSiteLink(){
  const titleInput=document.getElementById('newLinkTitle');
  const urlInput=document.getElementById('newLinkUrl');
  const button=document.getElementById('addSiteLinkButton');
  const title=titleInput.value.trim(),url=urlInput.value.trim();
  if(!title){showToast('Masukkan judul tautan.');titleInput.focus();return;}
  if(!isValidExternalUrl(url)){showToast('Masukkan URL yang valid (http/https).');urlInput.focus();return;}
  const session=await requireAdmin();if(!session)return;
  if(button){button.disabled=true;button.textContent='Menyimpan...';}
  const {error}=await sb.from('site_links').insert({title,url});
  if(button){button.disabled=false;button.textContent='Tambahkan Link ke Home';}
  if(error){console.error(error);showToast('Gagal menambahkan link: '+error.message);return;}
  titleInput.value='';urlInput.value='';
  await loadSiteLinks();await renderAdminSiteLinks();
  showToast('Link berhasil ditambahkan ke Home.');
}
async function deleteSiteLink(id,title){
  const session=await requireAdmin();if(!session)return;
  if(!window.confirm('Hapus tautan "'+title+'"?'))return;
  const {error}=await sb.from('site_links').delete().eq('id',id);
  if(error){console.error(error);showToast('Gagal menghapus link: '+error.message);return;}
  await loadSiteLinks();await renderAdminSiteLinks();
  showToast('Tautan berhasil dihapus dari Home.');
}
