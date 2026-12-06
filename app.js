// Lightweight snowfall: one animation loop, capped particles and frame-rate independent movement.
const canvas = document.getElementById("snow");
if (canvas && !canvas.dataset.snowInitialized) {
  canvas.dataset.snowInitialized = "true";
  const ctx = canvas.getContext("2d", { alpha: true });
  let flakes = [];
  let frameId = 0;
  let lastFrame = 0;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let snowWidth = 0;
  let snowHeight = 0;
  function resizeSnow() {
    const width = Math.max(document.documentElement.clientWidth, window.innerWidth);
    const height = Math.max(document.documentElement.clientHeight, window.innerHeight);
    if (width === snowWidth && height === snowHeight) return;
    const oldWidth = snowWidth || width;
    const oldHeight = snowHeight || height;
    snowWidth = width;
    snowHeight = height;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = 24;
    if (!flakes.length) {
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 0.7 + 1,
        speed: Math.random() * 0.22 + 0.22,
        drift: (Math.random() - 0.5) * 0.05,
        alpha: Math.random() * 0.22 + 0.28
      }));
    } else {
      flakes.forEach(f => {
        f.x = Math.min(width, f.x * width / oldWidth);
        f.y = Math.min(height, f.y * height / oldHeight);
      });
    }
  }

  function drawSnow(timestamp) {
    if (document.hidden || reduceMotion) {
      frameId = 0;
      return;
    }
    const delta = lastFrame ? Math.min((timestamp - lastFrame) / 16.67, 2) : 1;
    lastFrame = timestamp;
    ctx.clearRect(0, 0, snowWidth, snowHeight);
    for (const f of flakes) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(220,237,255,${f.alpha})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
      f.y += f.speed * delta;
      f.x += f.drift * delta;
      if (f.y > snowHeight + 5) {
        f.y = -5;
        f.x = Math.random() * snowWidth;
      }
      if (f.x < -5) f.x = snowWidth + 5;
      if (f.x > snowWidth + 5) f.x = -5;
    }
    frameId = requestAnimationFrame(drawSnow);
  }

  function startSnow() {
    if (!reduceMotion && !document.hidden && !frameId) {
      lastFrame = 0;
      frameId = requestAnimationFrame(drawSnow);
    }
  }
  function stopSnow() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", resizeSnow, { passive: true });
  document.addEventListener("visibilitychange", () => document.hidden ? stopSnow() : startSnow());
  resizeSnow();
  startSnow();
}

// Navigation and plan selection
const nav = document.querySelector("nav");
const menuToggle = document.getElementById("menuToggle");
menuToggle.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});
nav.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
  nav.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
}));
const modal = document.getElementById("modal");
if (modal) {
  document.querySelectorAll("[data-plan]").forEach(button => button.addEventListener("click", () => {
    document.getElementById("modalTitle").textContent = button.dataset.plan;
    modal.hidden = false;
  }));
  document.getElementById("modalClose")?.addEventListener("click", () => modal.hidden = true);
  document.getElementById("modalOk")?.addEventListener("click", () => modal.hidden = true);
  modal.addEventListener("click", e => { if (e.target === modal) modal.hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") modal.hidden = true; });
}



// Profile drawer on all pages
const drawer=document.querySelector('[data-profile-drawer]');
const backdrop=document.querySelector('[data-profile-backdrop]');
const openDrawer=()=>{if(!drawer||!backdrop)return;drawer.classList.add('open');drawer.setAttribute('aria-hidden','false');backdrop.hidden=false;document.body.classList.add('drawer-open');};
const closeDrawer=()=>{if(!drawer||!backdrop)return;drawer.classList.remove('open');drawer.setAttribute('aria-hidden','true');backdrop.hidden=true;document.body.classList.remove('drawer-open');};
document.querySelectorAll('[data-profile-open]').forEach(b=>b.addEventListener('click',openDrawer));
document.querySelectorAll('[data-profile-close]').forEach(b=>b.addEventListener('click',closeDrawer));
backdrop?.addEventListener('click',closeDrawer);document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDrawer();});
// Cabinet tabs and drawer deep links
function selectCabinetTab(name){const tab=document.querySelector(`[data-cabinet-tab="${name}"]`);if(!tab)return;document.querySelectorAll('[data-cabinet-tab]').forEach(x=>{const active=x===tab;x.classList.toggle('active',active);x.setAttribute('aria-selected',active?'true':'false');});document.querySelectorAll('.cabinet-view').forEach(v=>v.hidden=v.id!==tab.getAttribute('aria-controls'));}
document.querySelectorAll('[data-cabinet-tab]').forEach(tab=>tab.addEventListener('click',()=>selectCabinetTab(tab.dataset.cabinetTab)));
const initialTab=({'#cabinetKeys':'keys','#activate':'keys','#cabinetPurchases':'purchases','#cabinetSubscription':'subscription','#cabinetDevices':'devices','#cabinetPayments':'payments','#paymentMethods':'methods','#profileSettings':'profile'})[location.hash];if(initialTab)selectCabinetTab(initialTab);
document.querySelectorAll('[data-drawer-tab]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();selectCabinetTab(a.dataset.drawerTab);closeDrawer();if(a.hash==='#activate')document.getElementById('activationKey')?.focus();document.getElementById('cabinet')?.scrollIntoView({behavior:'smooth',block:'start'});}));
window.addEventListener('load',async()=>{
 const $=id=>document.getElementById(id);const setText=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 const showMessage=(id,message,error=false)=>{const el=$(id);if(!el)return;el.textContent=message;el.hidden=false;el.classList.toggle('account-error',error);};
 const cfg=window.MARTATOR_CONFIG||{};
 if(!$('authLoading')){try{if(window.supabase?.createClient&&cfg.SUPABASE_URL&&!cfg.SUPABASE_URL.includes('YOUR_PROJECT_REF')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE')){const publicClient=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});window.martatorSupabase=publicClient;document.querySelectorAll('[data-plan]').forEach(button=>button.addEventListener('click',async()=>{
 const plan=button.dataset.plan;const modalBox=document.querySelector('#modal .modal');if(!modalBox)return;
 let area=document.getElementById('checkoutArea');if(!area){area=document.createElement('div');area.id='checkoutArea';modalBox.append(area);}
 const oldLink=modalBox.querySelector('a.button.primary');if(oldLink)oldLink.hidden=true;area.textContent='Подготавливаем безопасный заказ…';
 try{
  const {data:{session}}=await publicClient.auth.getSession();if(!session?.access_token){location.href='account.html';return;}
  const res=await fetch('/api/payments/create-order',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({plan}),cache:'no-store'});
  const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||'Не удалось создать заказ.');
  const p=data.payment;const form=document.createElement('form');form.method='POST';form.action=p.action;
  const hidden=(name,value)=>{const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);form.append(input);};
  hidden('receiver',p.receiver);hidden('quickpay-form',p['quickpay-form']);hidden('sum',p.sum);hidden('label',p.label);hidden('successURL',p.successURL);
  const note=document.createElement('p');note.textContent='Выбери способ оплаты в ЮMoney. После подтверждения перевода вернись в MARTATOR — ключ появится в личном кабинете.';form.append(note);
  const choices=document.createElement('div');choices.className='checkout-payment-choices';
  [['PC','Кошелёк ЮMoney'],['AC','Банковская карта']].forEach(([value,label],i)=>{const l=document.createElement('label');const r=document.createElement('input');r.type='radio';r.name='paymentType';r.value=value;r.checked=i===0;l.append(r,document.createTextNode(' '+label));choices.append(l);});form.append(choices);
  const submit=document.createElement('button');submit.type='submit';submit.className='button primary';submit.textContent='Перейти к оплате '+p.sum+' ₽';form.append(submit);area.replaceChildren(form);
 }catch(error){area.textContent=error.message||'Не удалось подготовить оплату.';}
}));const {data:{session}}=await publicClient.auth.getSession();if(session){const adminDrawer=document.getElementById('adminDrawerLink');if(adminDrawer){try{const check=await fetch('/api/admin/check',{headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store'});adminDrawer.hidden=!check.ok;const adminMenu=document.getElementById('adminMenuLink');if(adminMenu)adminMenu.hidden=!check.ok;}catch{adminDrawer.hidden=true;}}const {data:{user}}=await publicClient.auth.getUser();const {data:profile}=await publicClient.from('profiles').select('display_name,avatar_url').eq('id',user.id).maybeSingle();const name=profile?.display_name||user.user_metadata?.display_name||user.user_metadata?.full_name||user.email||'Пользователь';document.querySelectorAll('[data-profile-name]').forEach(x=>x.textContent=name);document.querySelectorAll('[data-profile-email]').forEach(x=>x.textContent=user.email||'');const url=profile?.avatar_url||user.user_metadata?.avatar_url;document.querySelectorAll('[data-profile-avatar]').forEach(img=>{if(url){img.src=url;img.hidden=false;}});document.querySelectorAll('[data-avatar-initials]').forEach(x=>{x.textContent=name.trim().charAt(0).toUpperCase();x.hidden=!!url;});const login=document.querySelector('.drawer-login');if(login)login.textContent='Открыть личный кабинет';}}}catch(e){console.warn('Profile drawer session lookup failed',e.message);}return;}
 try{
  if(!window.supabase?.createClient||!cfg.SUPABASE_URL||cfg.SUPABASE_URL.includes('YOUR_PROJECT_REF')||!cfg.SUPABASE_ANON_KEY||cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE'))throw new Error('Сначала настрой config.js: SUPABASE_URL и SUPABASE_ANON_KEY.');
  const client=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});window.martatorSupabase=client;
  let mode='signin';const setMode=m=>{mode=m;setText('authModeLabel',m==='signup'?'Создание аккаунта MARTATOR':'Вход в MARTATOR');setText('authSubmit',m==='signup'?'Создать аккаунт':'Войти');setText('authSwitch',m==='signup'?'Уже есть аккаунт? Войти':'Создать аккаунт');};setMode(mode);
  $('authSwitch')?.addEventListener('click',()=>setMode(mode==='signin'?'signup':'signin'));
  $('authForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=$('authSubmit');btn.disabled=true;try{const email=$('authEmail').value.trim(),password=$('authPassword').value;const result=mode==='signup'?await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/account.html'}}):await client.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(mode==='signup'&&!result.data.session)showMessage('authError','Аккаунт создан. Подтверди email по письму Supabase, затем войди.');}catch(err){showMessage('authError',err.message||'Ошибка авторизации.',true);}finally{btn.disabled=false;}});
  const oauth=async provider=>{const {error}=await client.auth.signInWithOAuth({provider,options:{redirectTo:location.origin+'/account.html'}});if(error)showMessage('authError',error.message,true);};
  $('googleAuth')?.addEventListener('click',()=>oauth('google'));$('microsoftAuth')?.addEventListener('click',()=>oauth('azure'));
  const api=async(path,options={})=>{const {data:{session}}=await client.auth.getSession();if(!session?.access_token)throw new Error('Войди в аккаунт.');const res=await fetch(path,{...options,headers:{Authorization:`Bearer ${session.access_token}`,...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})},cache:'no-store'});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||`Ошибка сервера (${res.status})`);return data;};

  const updateBanner=url=>{document.querySelectorAll("[data-profile-cover]").forEach(el=>{el.style.backgroundImage=url?'linear-gradient(0deg,#080a18a8,#080a1840),url("'+url+'")':"linear-gradient(110deg,#202a50 0%,#29234d 48%,#142b43 100%)";});};
   const updateAvatars=(url,name,email)=>{document.querySelectorAll('[data-profile-avatar]').forEach(img=>{if(url){img.src=url;img.hidden=false;}else{img.removeAttribute('src');img.hidden=true;}});const initial=(name||email||'M').trim().charAt(0).toUpperCase();document.querySelectorAll('[data-avatar-initials]').forEach(el=>{el.textContent=initial;el.hidden=!!url;});document.querySelectorAll('[data-profile-name]').forEach(el=>el.textContent=name||'Пользователь');document.querySelectorAll('[data-profile-email]').forEach(el=>el.textContent=email||'');};
  const table=(hostId,headers,rows,emptyTitle,emptyText)=>{const host=$(hostId);if(!host)return;host.replaceChildren();if(!rows.length){host.className='cabinet-empty compact';const b=document.createElement('b');b.textContent=emptyTitle;const p=document.createElement('p');p.textContent=emptyText;host.append(b,p);return;}host.className='admin-table-wrap';const t=document.createElement('table'),thead=document.createElement('thead'),hr=document.createElement('tr');headers.forEach(h=>{const th=document.createElement('th');th.textContent=h;hr.append(th);});thead.append(hr);t.append(thead);const body=document.createElement('tbody');rows.forEach(row=>{const tr=document.createElement('tr');row.forEach(v=>{const td=document.createElement('td');td.textContent=v??'—';tr.append(td);});body.append(tr);});t.append(body);host.append(t);};
  const date=v=>v?new Date(v).toLocaleDateString('ru-RU'):'—';
  const safeCabinetApi=async path=>{try{return await api(path);}catch(err){if(/404/.test(err.message||''))return path==='/api/licenses'?{licenses:[],keys:[]}:{purchases:[],payments:[],devices:[]};throw err;}};
  const loadData=async()=>{const [licenses,account,profile]=await Promise.all([safeCabinetApi('/api/licenses'),safeCabinetApi('/api/account').catch(()=>({purchases:[],payments:[],devices:[]})),(async()=>{const {data:{user},error:userError}=await client.auth.getUser();if(userError)throw userError;if(!user)throw new Error('Сначала войди в аккаунт.');const {data,error}=await client.from('profiles').select('display_name,avatar_url').eq('id',user.id).maybeSingle();if(error)throw error;return {display_name:data?.display_name||user.user_metadata?.display_name||user.user_metadata?.full_name||'',avatar_url:data?.avatar_url||user.user_metadata?.avatar_url||'',banner_url:user.user_metadata?.banner_url||'',email:user.email||''};})().catch(async()=>{const {data:{user}}=await client.auth.getUser();return {display_name:user?.user_metadata?.display_name||user?.user_metadata?.full_name||'',avatar_url:user?.user_metadata?.avatar_url||'',banner_url:user?.user_metadata?.banner_url||'',email:user?.email||''};})()]);const ls=licenses.licenses||[];const ownedKeys=licenses.keys||[];setText('myLicenseCount','Активация');table('myLicensesList',['Активация'],[],'Активация ключа','Введи полученный ключ выше, чтобы активировать тариф.');setText('receivedKeyCount',`${ownedKeys.length} ключей`);table('receivedKeysList',['Код ключа','Тариф','Получен','Истекает','Статус'],ownedKeys.map(x=>[x.key,x.plan,date(x.createdAt),x.expiresAt?date(x.expiresAt):'Бессрочно',x.status==='active'?'Активен':'Отключён']),'Ключей пока нет','Коды появятся здесь после покупки или получения бесплатного ключа.');const active=ls.find(x=>x.status==='active'&&(!x.expiresAt||Date.parse(x.expiresAt)>Date.now()));const sub=$('cabinetSubscription');if(sub){sub.querySelector('.cabinet-status-pill').textContent=active?'Активна':'Не активна';const strong=sub.querySelectorAll('.subscription-summary strong');if(strong[0])strong[0].textContent=active?.plan||'Нет активного тарифа';if(strong[1])strong[1].textContent=active?(active.expiresAt?date(active.expiresAt):'Бессрочно'):'—';}
   const purchases=account.purchases||[],payments=account.payments||[],devices=account.devices||[];setText('purchaseCount',`${purchases.length} покупок`);table('purchasesList',['Тариф','Сумма','Дата','Статус'],purchases.map(x=>[x.plan,`${(x.amount_minor/100).toFixed(2)} ${x.currency}`,date(x.created_at),x.status]),'Покупок пока нет','История появится после подтверждённой оплаты.');setText('paymentCount',`${payments.length} транзакций`);table('paymentsList',['Сумма','Дата','Способ','Статус'],payments.map(x=>[`${(x.amount_minor/100).toFixed(2)} ${x.currency}`,date(x.created_at),x.provider||'—',x.status]),'Платежей пока нет','Здесь будут подтверждённые транзакции.');setText('deviceCount',`${devices.length} устройств`);setText('deviceUsed',String(devices.length));const limit=active?.devices;setText('deviceAvailable',limit==null?(active?'Без ограничений':'Нет активной лицензии'):String(Math.max(0,limit-devices.length)));table('devicesList',['Устройство','Добавлено','Последняя активность'],devices.map(x=>[x.device_name||'Компьютер',date(x.created_at),date(x.last_seen_at)]),'Устройства ещё не привязаны','Привязка появится после подключения проверки лицензии в приложении лаунчера.');setText('profileLicenseStat',`${ls.length} лицензий`);setText('profilePurchaseStat',`${purchases.length} покупок`);
   $('displayName').value=profile.display_name||'';updateAvatars(profile.avatar_url,profile.display_name,profile.email);updateBanner(profile.banner_url);};
  $('activateLicenseForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;try{const data=await api('/api/licenses',{method:'POST',body:JSON.stringify({action:'activate',key:$('activationKey').value.trim()})});if(!data.valid){const map={not_found:'Ключ не найден.',account_mismatch:'Ключ уже привязан к другому аккаунту.',revoked:'Ключ отозван.',expired:'Срок действия ключа истёк.'};throw new Error(map[data.reason]||'Активация не выполнена.');}$('activationKey').value='';showMessage('activationMessage',`Ключ успешно активирован: ${data.plan}.`);await loadData();}catch(err){showMessage('activationMessage',err.message,true);}finally{btn.disabled=false;}});
  $('profileForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter; if(btn)btn.disabled=true;try{const name=$('displayName').value.trim();const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw authError;if(!user)throw new Error('Сначала войди в аккаунт.');const avatarUrl=document.querySelector('[data-profile-avatar]')?.getAttribute('src')||user.user_metadata?.avatar_url||'';const {error}=await client.from('profiles').upsert({id:user.id,display_name:name,avatar_url:avatarUrl.split('?')[0]||null},{onConflict:'id'});if(error)throw error;const {error:metaError}=await client.auth.updateUser({data:{display_name:name,avatar_url:avatarUrl.split('?')[0]||null}});if(metaError)throw metaError;updateAvatars(avatarUrl,name,user.email);setText('userName',name||user.email||'Пользователь');showMessage('profileMessage','Профиль сохранён.');}catch(err){showMessage('profileMessage',err.message||'Не удалось сохранить профиль.',true);}finally{if(btn)btn.disabled=false;}});
   $('bannerFile')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>20*1024*1024){showMessage('profileMessage','Баннер больше 20 МБ.',true);e.target.value='';return;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){showMessage('profileMessage','Поддерживаются PNG, JPG и WebP.',true);e.target.value='';return;}const input=e.target;const label=document.querySelector('.banner-upload-label');if(label){label.textContent='Загружаем…';label.style.pointerEvents='none';}try{const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw authError;if(!user)throw new Error('Сначала войди в аккаунт.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=user.id+'/banner-'+Date.now()+'.'+ext;const {error:uploadError}=await client.storage.from('avatars').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});if(uploadError)throw new Error('Загрузка баннера: '+uploadError.message);const {data}=client.storage.from('avatars').getPublicUrl(path);const bannerUrl=data.publicUrl;const {data:updated,error:updateError}=await client.auth.updateUser({data:{banner_url:bannerUrl}});if(updateError)throw new Error('Сохранение баннера: '+updateError.message);if(!updated?.user?.user_metadata?.banner_url)throw new Error('Supabase не подтвердил сохранение ссылки на баннер.');updateBanner(bannerUrl);showMessage('profileMessage','Баннер профиля обновлён.');}catch(err){showMessage('profileMessage',err.message||'Не удалось загрузить баннер.',true);}finally{input.value='';if(label){label.textContent='✦ Изменить баннер';label.style.pointerEvents='';}}});
$('avatarFile')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>20*1024*1024){showMessage('profileMessage','Файл больше 20 МБ.',true);e.target.value='';return;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){showMessage('profileMessage','Поддерживаются PNG, JPG и WebP.',true);e.target.value='';return;}try{const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw new Error('Авторизация: '+authError.message);if(!user)throw new Error('Сначала войди в аккаунт.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=`${user.id}/avatar.${ext}`;const {error:uploadError}=await client.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'3600'});if(uploadError)throw new Error('Загрузка файла: '+uploadError.message);const {data}=client.storage.from('avatars').getPublicUrl(path);const avatarUrl=data.publicUrl+(data.publicUrl.includes('?')?'&':'?')+'v='+Date.now();const {error:updateError}=await client.from('profiles').upsert({id:user.id,avatar_url:data.publicUrl},{onConflict:'id'});if(updateError)throw new Error('Сохранение профиля: '+updateError.message);const name=$('displayName')?.value?.trim()||user.user_metadata?.display_name||user.user_metadata?.full_name||user.email||'Пользователь';const {error:metaError}=await client.auth.updateUser({data:{display_name:name,avatar_url:data.publicUrl}});if(metaError)throw new Error('Сохранение данных аккаунта: '+metaError.message);updateAvatars(avatarUrl,name,user.email);showMessage('profileMessage','Аватар обновлён.');}catch(err){showMessage('profileMessage',err.message||'Не удалось загрузить аватар.',true);}finally{e.target.value='';}});
  const render=async session=>{if(!session){$('authLoading').hidden=true;$('authSignedOut').hidden=false;$('authSignedIn').hidden=true;return;}const {data:{user},error}=await client.auth.getUser();if(error)throw error;$('authLoading').hidden=true;$('authSignedOut').hidden=true;$('authSignedIn').hidden=false;const savedName=user.user_metadata?.display_name||user.user_metadata?.full_name||user.user_metadata?.name||user.email||'Пользователь';setText('userName',savedName);setText('userEmail',user.email||'');updateAvatars(user.user_metadata?.avatar_url||'',savedName,user.email);updateBanner(user.user_metadata?.banner_url||'');if($('displayName')&&user.user_metadata?.display_name)$('displayName').value=user.user_metadata.display_name;try{const r=await api('/api/admin/check');const adminDrawer=$('adminDrawerLink');if(adminDrawer)adminDrawer.hidden=true;const adminMenu=$('adminMenuLink');if(adminMenu)adminMenu.hidden=!r.isOwner;}catch{const adminDrawer=$('adminDrawerLink');if(adminDrawer)adminDrawer.hidden=true;const adminMenu=$('adminMenuLink');if(adminMenu)adminMenu.hidden=true;}if(new URLSearchParams(location.search).get('claim')==='free'){
    try{
      const result=await api('/api/licenses',{method:'POST',body:JSON.stringify({action:'claim_free'})});
      history.replaceState({},'',location.pathname+'#cabinetReceivedKeys');
      selectCabinetTab('receivedKeys');
      if(result.licenseKey){
        const keyField=$('activationKey');if(keyField)keyField.value=result.licenseKey;
        showMessage('authError','Тариф FREE подключён! Твой бесплатный ключ: '+result.licenseKey);
      }else{
        showMessage('authError','FREE уже подключён, но сервер не вернул сам ключ. Обнови список ключей.');
      }
      await loadData();
      selectCabinetTab('receivedKeys');
      $('cabinetReceivedKeys')?.scrollIntoView({behavior:'smooth',block:'center'});
    }catch(err){selectCabinetTab('receivedKeys');showMessage('authError',err.message||'Не удалось подключить FREE.',true);}
  }
  try{await loadData();}catch(err){showMessage('authError',err.message,true);}
  const paymentLabel=new URLSearchParams(location.search).get('payment');
  if(paymentLabel){
    try{
      const result=await api('/api/payments/order?label='+encodeURIComponent(paymentLabel));
      const order=result.order;
      if(order.status==='paid'&&order.licenseKey){
        showMessage('authError','Оплата подтверждена! Твой ключ '+order.plan+': '+order.licenseKey);
        const keyField=$('activationKey');if(keyField)keyField.value=order.licenseKey;
      }else{
        showMessage('authError','Заказ создан. ЮMoney ещё не прислал подтверждение оплаты. Обнови страницу немного позже.');
      }
    }catch(err){showMessage('authError',err.message||'Не удалось проверить оплату.',true);}
  }};
  const {data:{session}}=await client.auth.getSession();await render(session);client.auth.onAuthStateChange((_event,next)=>queueMicrotask(()=>render(next).catch(err=>showMessage('authError',err.message,true))));
  $('signOut')?.addEventListener('click',async()=>{await client.auth.signOut();location.reload();});$('drawerSignOut')?.addEventListener('click',async()=>{await client.auth.signOut();location.reload();});
 }catch(err){$('authLoading').hidden=true;showMessage('authError',err.message||'Не удалось подключить Supabase.',true);}
});


// Download launcher modal (placeholder until the first public build is ready)
const downloadModal=document.getElementById('downloadModal');
const openDownloadModal=()=>{if(downloadModal)downloadModal.hidden=false;};
const closeDownloadModal=()=>{if(downloadModal)downloadModal.hidden=true;};
document.querySelectorAll('[data-download-open]').forEach(button=>button.addEventListener('click',()=>{closeDrawer();openDownloadModal();}));
document.querySelectorAll('[data-download-close]').forEach(button=>button.addEventListener('click',closeDownloadModal));
downloadModal?.addEventListener('click',event=>{if(event.target===downloadModal)closeDownloadModal();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeDownloadModal();});


// Dedicated library window, available from the navigation and the right-side menu.
const libraryModal=document.getElementById('libraryModal');
const openLibraryModal=()=>{if(libraryModal){closeDrawer();libraryModal.hidden=false;document.body.style.overflow='hidden';}};
const closeLibraryModal=()=>{if(libraryModal){libraryModal.hidden=true;document.body.style.overflow='';}};
document.querySelectorAll('[data-library-open]').forEach(control=>control.addEventListener('click',event=>{event.preventDefault();document.querySelector('nav.open')?.classList.remove('open');document.getElementById('menuToggle')?.setAttribute('aria-expanded','false');openLibraryModal();}));
document.querySelectorAll('[data-library-close]').forEach(control=>control.addEventListener('click',closeLibraryModal));
libraryModal?.addEventListener('click',event=>{if(event.target===libraryModal)closeLibraryModal();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeLibraryModal();});
