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



// Presence heartbeat: a player is online while their last heartbeat is recent.
async function startMartatorPresence(client){
 if(window.__martatorPresenceStarted)return;window.__martatorPresenceStarted=true;
 let heartbeatTimer=null;
 const ping=async()=>{if(document.hidden)return;try{const {data:{session}}=await client.auth.getSession();if(!session?.access_token)return;await fetch('/api/friends',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'heartbeat'}),cache:'no-store'});}catch(error){console.debug('Presence heartbeat skipped:',error.message);}};
 const start=()=>{ping();if(!heartbeatTimer)heartbeatTimer=setInterval(ping,45000);};
 const stop=()=>{if(heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=null;}};
 start();document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
 client.auth.onAuthStateChange((_event,session)=>session?start():stop());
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
const initialTab=({'#cabinetKeys':'keys','#cabinetFriends':'friends','#activate':'keys','#cabinetPurchases':'purchases','#cabinetSubscription':'subscription','#cabinetDevices':'devices','#cabinetPayments':'payments','#profileSettings':'profile'})[location.hash];if(initialTab)selectCabinetTab(initialTab);
document.querySelectorAll('[data-drawer-tab]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();selectCabinetTab(a.dataset.drawerTab);closeDrawer();if(a.hash==='#activate')document.getElementById('activationKey')?.focus();document.getElementById('cabinet')?.scrollIntoView({behavior:'smooth',block:'start'});}));
window.addEventListener('load',async()=>{
 const $=id=>document.getElementById(id);const setText=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 const showMessage=(id,message,error=false)=>{const el=$(id);if(!el)return;el.textContent=message;el.hidden=false;el.classList.toggle('account-error',error);};
 const cfg=window.MARTATOR_CONFIG||{};
 // Enforce account suspension across public pages and the personal cabinet.
 const showAccountBlock=payload=>{
  if(document.getElementById('martatorAccountBlockOverlay'))return;
  const overlay=document.createElement('div');overlay.id='martatorAccountBlockOverlay';
  Object.assign(overlay.style,{position:'fixed',inset:'0',zIndex:'2147483647',display:'grid',placeItems:'center',padding:'22px',background:'rgba(3,5,10,.94)',backdropFilter:'blur(18px)',WebkitBackdropFilter:'blur(18px)'});
  const panel=document.createElement('section');panel.setAttribute('role','alertdialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','martatorBlockTitle');
  Object.assign(panel.style,{width:'min(100%,520px)',maxHeight:'90vh',overflowY:'auto',padding:'clamp(24px,5vw,38px)',border:'1px solid rgba(255,105,105,.38)',borderRadius:'24px',background:'linear-gradient(145deg,#171a22,#090b10)',boxShadow:'0 30px 100px rgba(0,0,0,.65)',color:'#f4f6fb',fontFamily:'inherit',textAlign:'left'});
  const mark=document.createElement('div');mark.textContent='MARTATOR X3';Object.assign(mark.style,{fontSize:'12px',fontWeight:'800',letterSpacing:'3px',color:'#a9b5ca',marginBottom:'20px'});
  const title=document.createElement('h1');title.id='martatorBlockTitle';title.textContent='Доступ к аккаунту ограничен';Object.assign(title.style,{fontSize:'clamp(24px,5vw,32px)',lineHeight:'1.15',margin:'0 0 12px',color:'#fff'});
  const intro=document.createElement('p');intro.textContent='Администратор MARTATOR ограничил доступ к сайту и лаунчеру.';Object.assign(intro.style,{color:'#c4cad5',lineHeight:'1.6',margin:'0 0 18px'});
  const reasonLabel=document.createElement('div');reasonLabel.textContent='ПРИЧИНА БЛОКИРОВКИ';Object.assign(reasonLabel.style,{fontSize:'11px',letterSpacing:'1.5px',fontWeight:'800',color:'#ff9b9b',marginBottom:'8px'});
  const reason=document.createElement('div');reason.textContent=payload.reason||payload.error||'Причина не указана.';Object.assign(reason.style,{padding:'15px',borderRadius:'13px',background:'rgba(255,255,255,.055)',border:'1px solid rgba(255,255,255,.09)',color:'#f2f3f6',lineHeight:'1.55',overflowWrap:'anywhere'});
  const help=document.createElement('p');help.textContent='Если считаешь, что блокировка выдана ошибочно, обратись в поддержку Telegram.';Object.assign(help.style,{color:'#aeb6c4',lineHeight:'1.55',margin:'20px 0 14px'});
  const link=document.createElement('a');link.href='https://t.me/Pastamatia';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Написать в поддержку Telegram';Object.assign(link.style,{display:'flex',justifyContent:'center',alignItems:'center',minHeight:'50px',padding:'12px 18px',borderRadius:'12px',background:'linear-gradient(110deg,#8b7bff,#5d8dff)',color:'#fff',fontWeight:'800',textDecoration:'none',textAlign:'center'});
  panel.append(mark,title,intro,reasonLabel,reason,help,link);overlay.append(panel);document.body.append(overlay);document.body.style.overflow='hidden';
  document.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();link.focus();}},true);link.focus();
 };
 const checkAccountRestriction=async client=>{
  try{const{data:{session}}=await client.auth.getSession();if(!session?.access_token)return false;
   const response=await fetch('/api/launcher/license',{headers:{Authorization:'Bearer '+session.access_token,Accept:'application/json'},cache:'no-store'});
   const data=await response.json().catch(()=>({}));
   if(response.status===403&&data.code==='ACCOUNT_BLOCKED'){showAccountBlock(data);return true;}
  }catch(error){console.warn('MARTATOR account access check failed:',error.message);}
  return false;
 };
 if(window.supabase?.createClient&&cfg.SUPABASE_URL&&!cfg.SUPABASE_URL.includes('YOUR_PROJECT_REF')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE')){
  const accessClient=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  if(await checkAccountRestriction(accessClient))return;
  if(!window.__martatorRestrictionTimer){window.__martatorRestrictionTimer=setInterval(()=>checkAccountRestriction(accessClient),60000);}
  accessClient.auth.onAuthStateChange((_event,session)=>{if(session)setTimeout(()=>checkAccountRestriction(accessClient),0);});
 }
 if(!$('authLoading')){try{if(window.supabase?.createClient&&cfg.SUPABASE_URL&&!cfg.SUPABASE_URL.includes('YOUR_PROJECT_REF')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE')){const publicClient=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});window.martatorSupabase=publicClient;startMartatorPresence(publicClient);document.querySelectorAll('[data-plan]').forEach(button=>button.addEventListener('click',async()=>{
 const plan=button.dataset.plan;const modalBox=document.querySelector('#modal .modal');if(!modalBox)return;
 let area=document.getElementById('checkoutArea');if(!area){area=document.createElement('div');area.id='checkoutArea';modalBox.append(area);}
 const oldLink=modalBox.querySelector('a.button.primary');if(oldLink)oldLink.hidden=true;area.textContent='Подготавливаем безопасный заказ…';
 try{
  const {data:{session}}=await publicClient.auth.getSession();if(!session?.access_token){location.href='account.html';return;}
  const res=await fetch('/api/payments/create-order',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({plan,payment_method:"yoomoney"}),cache:'no-store'});
  const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||'Не удалось создать заказ.');
  const p=data.payment;const form=document.createElement('form');form.method='POST';form.action=p.action;
  const hidden=(name,value)=>{const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);form.append(input);};
  hidden('receiver',p.receiver);hidden('quickpay-form',p['quickpay-form']);hidden('sum',p.sum);hidden('label',p.label);hidden('successURL',p.successURL);
  const note=document.createElement('p');note.textContent='Выбери способ оплаты в ЮMoney. После подтверждения перевода вернись в MARTATOR — ключ появится в личном кабинете.';form.append(note);
  const choices=document.createElement('div');choices.className='checkout-payment-choices';choices.setAttribute('aria-label','Выбор способа оплаты');
  [['PC','ЮMoney','Оплата через кошелёк ЮMoney','yoomoney','PC'],['AC','Банковская карта','Оплата банковской картой','bank-card','AC']].forEach(([value,label,description,kind,paymentValue],i)=>{
   const l=document.createElement('label');l.className='checkout-payment-option'+(i===0?' selected':'');
   const r=document.createElement('input');r.type='radio';r.name='paymentType';r.value=paymentValue||value;r.checked=i===0;
   r.addEventListener('change',()=>{choices.querySelectorAll('.checkout-payment-option').forEach(x=>x.classList.toggle('selected',x.contains(r)));});
   const icon=document.createElement('span');icon.className='checkout-payment-icon '+kind;icon.setAttribute('aria-hidden','true');
   if(kind==='yoomoney'){icon.innerHTML='<span class="yoomoney-mark">Ю</span>';}
   else if(kind==='bank-card'){icon.textContent='💳';icon.setAttribute('aria-label','Банковская карта');}
   
   const copy=document.createElement('span');copy.className='checkout-payment-copy';
   const title=document.createElement('strong');title.textContent=label;
   const sub=document.createElement('small');sub.textContent=description;
   const check=document.createElement('span');check.className='checkout-payment-check';check.setAttribute('aria-hidden','true');check.textContent='✓';
   copy.append(title,sub);l.append(r,icon,copy,check);choices.append(l);
  });form.append(choices);
  const submit=document.createElement('button');submit.type='submit';submit.className='button primary';submit.textContent='Перейти к оплате '+p.sum+' ₽';form.append(submit);area.replaceChildren(form);
 }catch(error){area.textContent=error.message||'Не удалось подготовить оплату.';}
}));const {data:{session}}=await publicClient.auth.getSession();if(session){const adminDrawer=document.getElementById('adminDrawerLink');if(adminDrawer){try{const check=await fetch('/api/admin/check',{headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store'});adminDrawer.hidden=!check.ok;const adminMenu=document.getElementById('adminMenuLink');if(adminMenu)adminMenu.hidden=!check.ok;}catch{adminDrawer.hidden=true;}}const {data:{user}}=await publicClient.auth.getUser();const {data:profile}=await publicClient.from('profiles').select('display_name,avatar_url,banner_url,playtime_seconds').eq('id',user.id).maybeSingle();const name=profile?.display_name||user.user_metadata?.display_name||user.user_metadata?.full_name||user.email||'Пользователь';document.querySelectorAll('[data-profile-name]').forEach(x=>x.textContent=name);document.querySelectorAll('[data-profile-email]').forEach(x=>x.textContent=user.email||'');const url=profile?.avatar_url||user.user_metadata?.avatar_url;document.querySelectorAll('[data-profile-avatar]').forEach(img=>{const fallback=img.parentElement?.querySelector('[data-avatar-initials]');if(url){img.hidden=true;img.onload=()=>{img.hidden=false;if(fallback)fallback.hidden=true;};img.onerror=()=>{img.hidden=true;if(fallback)fallback.hidden=false;};img.src=url;}else{img.removeAttribute('src');img.hidden=true;if(fallback)fallback.hidden=false;}});document.querySelectorAll('[data-avatar-initials]').forEach(x=>{x.textContent=name.trim().charAt(0).toUpperCase();if(!url)x.hidden=false;});const login=document.querySelector('.drawer-login');if(login)login.textContent='Открыть личный кабинет';}else{document.querySelectorAll('[data-avatar-initials]').forEach(x=>{x.textContent='M';x.hidden=false;});}}}catch(e){console.warn('Profile drawer session lookup failed',e.message);document.querySelectorAll('[data-avatar-initials]').forEach(x=>{x.textContent='M';x.hidden=false;});}return;}
 try{
  if(!window.supabase?.createClient||!cfg.SUPABASE_URL||cfg.SUPABASE_URL.includes('YOUR_PROJECT_REF')||!cfg.SUPABASE_ANON_KEY||cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE'))throw new Error('Сначала настрой config.js: SUPABASE_URL и SUPABASE_ANON_KEY.');
  const client=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});window.martatorSupabase=client;startMartatorPresence(client);
  let mode='signin';const setMode=m=>{mode=m;setText('authModeLabel',m==='signup'?'Создание аккаунта MARTATOR':'Вход в MARTATOR');setText('authSubmit',m==='signup'?'Создать аккаунт':'Войти');setText('authSwitch',m==='signup'?'Уже есть аккаунт? Войти':'Создать аккаунт');};setMode(mode);
  $('authSwitch')?.addEventListener('click',()=>setMode(mode==='signin'?'signup':'signin'));
  $('authForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=$('authSubmit');btn.disabled=true;try{const email=$('authEmail').value.trim(),password=$('authPassword').value;const result=mode==='signup'?await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/account.html'}}):await client.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(mode==='signup'&&!result.data.session)showMessage('authError','Аккаунт создан. Подтверди email по письму Supabase, затем войди.');}catch(err){showMessage('authError',err.message||'Ошибка авторизации.',true);}finally{btn.disabled=false;}});

  const api=async(path,options={})=>{const {data:{session}}=await client.auth.getSession();if(!session?.access_token)throw new Error('Войди в аккаунт.');const res=await fetch(path,{...options,headers:{Authorization:`Bearer ${session.access_token}`,...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})},cache:'no-store'});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||`Ошибка сервера (${res.status})`);return data;};
  const addPresenceDot=(host,isOnline)=>{const dot=document.createElement('span');dot.className='presence-dot '+(isOnline?'is-online':'is-offline');dot.title=isOnline?'В сети':'Не в сети';dot.setAttribute('aria-label',dot.title);host.append(dot);};
  const friendMessage=(message,error=false)=>{const el=$('friendsMessage');if(!el)return;el.textContent=message;el.hidden=false;el.classList.toggle('account-error',error);};
  const renderFriendCards=(hostId,items,kind)=>{const host=$(hostId);if(!host)return;host.replaceChildren();if(!items?.length){const empty=document.createElement('div');empty.className='friends-empty';empty.textContent=kind==='friends'?'Пока нет друзей. Найди игрока выше и отправь заявку.':kind==='incoming'?'Нет новых заявок.':'Ты пока никому не отправлял заявку.';host.append(empty);return;}items.forEach(item=>{const row=document.createElement('div');row.className='friend-row';if(kind==='friends')row.dataset.friendUserId=item.user?.id||'';const avatar=document.createElement('button');avatar.type='button';avatar.className='friend-avatar';avatar.dataset.openPublicProfile=item.user?.id||'';const initials=document.createElement('span');initials.className='friend-avatar-initials';initials.textContent=(item.user?.display_name||'И').trim().charAt(0).toUpperCase();avatar.append(initials);if(item.user?.avatar_url){const img=document.createElement('img');img.alt='Открыть профиль';img.hidden=true;img.onload=()=>{img.hidden=false;initials.hidden=true;};img.onerror=()=>{img.hidden=true;initials.hidden=false;};img.src=item.user.avatar_url;avatar.append(img);}const name=document.createElement('button');name.type='button';name.className='friend-name friend-profile-name';name.dataset.openPublicProfile=item.user?.id||'';name.textContent=item.user?.display_name||'Игрок MARTATOR';addPresenceDot(name,!!item.user?.is_online);const info=document.createElement('div');info.className='friend-info';info.append(name);if(item.user?.is_playing_world){const playing=document.createElement('small');playing.className='friend-pending';playing.textContent='Играет в одиночном мире';info.append(playing);}row.append(avatar,info);const actions=document.createElement('div');actions.className='friend-actions';const addAction=(label,action,style='secondary')=>{const btn=document.createElement('button');btn.type='button';btn.className='button '+style;btn.textContent=label;btn.dataset.friendAction=action;btn.dataset.friendId=item.id;actions.append(btn);};if(kind==='incoming'){addAction('Принять','accept','primary');addAction('Отклонить','decline');}else if(kind==='outgoing'){const pending=document.createElement('span');pending.className='friend-pending';pending.textContent='Ожидает ответа';actions.append(pending);addAction('Отменить','remove');}else addAction('Удалить','remove');row.append(actions);host.append(row);});};
  const loadFriends=async(term='',byCode=false)=>{const data=await api('/api/friends'+(term?(byCode?'?code=':'?q=')+encodeURIComponent(term):''));const friends=data.friends||[],incoming=data.incoming||[],outgoing=data.outgoing||[];setText('friendsCount',friends.length+' друзей');setText('myFriendCode',data.friendCode||'Загружается…');setText('friendIncomingCount',String(incoming.length));setText('friendOutgoingCount',String(outgoing.length));renderFriendCards('friendsList',friends,'friends');renderFriendCards('friendIncomingList',incoming,'incoming');renderFriendCards('friendOutgoingList',outgoing,'outgoing');const results=$('friendSearchResults');if(results&&term){results.replaceChildren();if(!(data.search||[]).length){const empty=document.createElement('div');empty.className='friends-empty';empty.textContent='Игроки не найдены. Проверь имя и попробуй ещё раз.';results.append(empty);}else (data.search||[]).forEach(user=>{const row=document.createElement('div');row.className='friend-row';const avatar=document.createElement('button');avatar.type='button';avatar.className='friend-avatar';avatar.dataset.openPublicProfile=user.id;const initials=document.createElement('span');initials.className='friend-avatar-initials';initials.textContent=(user.display_name||'И').trim().charAt(0).toUpperCase();avatar.append(initials);if(user.avatar_url){const img=document.createElement('img');img.alt='Открыть профиль';img.hidden=true;img.onload=()=>{img.hidden=false;initials.hidden=true;};img.onerror=()=>{img.hidden=true;initials.hidden=false;};img.src=user.avatar_url;avatar.append(img);}const info=document.createElement('div');info.className='friend-info';const name=document.createElement('button');name.type='button';name.className='friend-name friend-profile-name';name.dataset.openPublicProfile=user.id;name.textContent=user.display_name||'Игрок MARTATOR';addPresenceDot(name,!!user.is_online);info.append(name);const actions=document.createElement('div');actions.className='friend-actions';const btn=document.createElement('button');btn.type='button';btn.className='button '+(user.relation==='none'?'primary':'secondary');btn.disabled=user.relation!=='none';btn.textContent=user.relation==='friend'?'Уже в друзьях':user.relation==='pending'?'Заявка существует':'Добавить';if(user.relation==='none'){btn.dataset.friendAction='send';btn.dataset.friendTarget=user.id;}actions.append(btn);row.append(avatar,info,actions);results.append(row);});}else if(results)results.replaceChildren();};
  $('friendSearchForm')?.addEventListener('submit',async e=>{e.preventDefault();const term=$('friendSearch').value.trim().toUpperCase();if(!/^MTR-[A-F0-9]{10}$/.test(term)){friendMessage('Введи полный ID игрока в формате MTR-XXXXXXXXXX.',true);return;}try{friendMessage('');await loadFriends(term,true);}catch(err){friendMessage(err.message||'Не удалось найти игроков.',true);}});$('copyFriendCode')?.addEventListener('click',async()=>{const code=$('myFriendCode')?.textContent?.trim();if(!code||!/^MTR-[A-F0-9]{10}$/.test(code)){friendMessage('ID ещё загружается. Попробуй немного позже.',true);return;}try{await navigator.clipboard.writeText(code);friendMessage('Твой ID скопирован: '+code);}catch{friendMessage('Не удалось скопировать ID. Удерживай его и скопируй вручную.',true);}});
  document.querySelectorAll('[data-cabinet-tab="friends"],[data-drawer-tab="friends"]').forEach(el=>el.addEventListener('click',()=>{loadFriends().catch(err=>friendMessage(err.message||'Не удалось загрузить друзей.',true));}));if(location.hash==='#cabinetFriends')loadFriends().catch(err=>friendMessage(err.message||'Не удалось загрузить друзей.',true));setInterval(()=>{if(!document.hidden&&document.querySelector('[data-cabinet-tab="friends"].active'))loadFriends($('friendSearch')?.value.trim()||'').catch(()=>{});},60000);
  const openPublicProfile=async userId=>{const modal=$('publicProfileModal');if(!modal||!userId)return;modal.hidden=false;document.body.classList.add('public-profile-open');const title=$('publicProfileName');if(title)title.textContent='Загружаем профиль…';const banner=$('publicProfileBanner');if(banner)banner.style.backgroundImage='linear-gradient(110deg,#202a50,#29234d,#142b43)';const avatar=$('publicProfileAvatar');if(avatar){avatar.hidden=true;avatar.removeAttribute('src');}const fallback=$('publicProfileFallback');if(fallback){fallback.hidden=true;fallback.textContent='М';}try{const data=await api('/api/friends?profile='+encodeURIComponent(userId));const p=data.profile;if(!p)throw new Error('Профиль не найден.');if(title){title.replaceChildren(document.createTextNode(p.display_name||'Игрок MARTATOR'));addPresenceDot(title,!!p.is_online);}const playtime=$('publicProfilePlaytime');if(playtime){const seconds=Math.max(0,Number(p.playtime_seconds||0));const hours=Math.floor(seconds/3600);const minutes=Math.floor((seconds%3600)/60);playtime.textContent=hours+' ч '+minutes+' мин';}if(banner)banner.style.backgroundImage=p.banner_url?'linear-gradient(0deg,#080a18a8,#080a1840),url("'+p.banner_url+'")':'linear-gradient(110deg,#202a50 0%,#29234d 48%,#142b43 100%)';if(p.avatar_url&&avatar){avatar.hidden=true;avatar.onload=()=>{avatar.hidden=false;if(fallback)fallback.hidden=true;};avatar.onerror=()=>{avatar.hidden=true;if(fallback){fallback.textContent=(p.display_name||'И').trim().charAt(0).toUpperCase();fallback.hidden=false;}};avatar.src=p.avatar_url;}else if(fallback){fallback.textContent=(p.display_name||'И').trim().charAt(0).toUpperCase();fallback.hidden=false;}}catch(err){if(title)title.textContent=err.message||'Не удалось загрузить профиль.';}};const closePublicProfile=()=>{const modal=$('publicProfileModal');if(modal)modal.hidden=true;document.body.classList.remove('public-profile-open');};$('publicProfileClose')?.addEventListener('click',closePublicProfile);$('publicProfileModal')?.addEventListener('click',e=>{if(e.target===$('publicProfileModal'))closePublicProfile();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closePublicProfile();});['friendSearchResults','friendIncomingList','friendOutgoingList','friendsList'].forEach(id=>$(id)?.addEventListener('click',async e=>{const profileButton=e.target.closest('[data-open-public-profile]');if(profileButton){openPublicProfile(profileButton.dataset.openPublicProfile);return;}const btn=e.target.closest('[data-friend-action]');if(!btn||btn.disabled)return;btn.disabled=true;try{const body={action:btn.dataset.friendAction};if(btn.dataset.friendTarget)body.targetId=btn.dataset.friendTarget;else body.id=btn.dataset.friendId;await api('/api/friends',{method:'POST',body:JSON.stringify(body)});friendMessage(body.action==='send'?'Заявка в друзья отправлена.':body.action==='accept'?'Заявка принята.':'Изменения сохранены.');await loadFriends($('friendSearch')?.value.trim()||'');}catch(err){friendMessage(err.message||'Не удалось выполнить действие.',true);btn.disabled=false;}}));


  let activeGameSession = null;
  const loadGameInvites = async () => {
    const data = await api('/api/game-invites');
    activeGameSession = data.ownSession || null;
    const friendsHost = $('friendsList');
    if (friendsHost) {
      friendsHost.querySelectorAll('[data-game-invite]').forEach(node => node.remove());
      if (activeGameSession) friendsHost.querySelectorAll('.friend-row').forEach(row => {
        const removeButton = row.querySelector('[data-friend-action="remove"]');
        const friendId = row.dataset.friendUserId;
        if (!friendId) return;
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'button primary';
        button.textContent = 'Пригласить в мир';
        button.dataset.gameInvite = friendId;
        row.querySelector('.friend-actions')?.prepend(button);
      });
    }
    const host = $('gameInvitesList');
    if (host) {
      host.replaceChildren();
      if (!(data.invites || []).length) {
        const empty = document.createElement('div');
        empty.className = 'friends-empty';
        empty.textContent = 'Новых приглашений пока нет.';
        host.append(empty);
      } else (data.invites || []).forEach(invite => {
        const row = document.createElement('div'); row.className = 'friend-row';
        const info = document.createElement('div'); info.className = 'friend-info';
        const name = document.createElement('strong');
        name.textContent = (invite.sender?.display_name || 'Друг') + ' приглашает в свой мир';
        const detail = document.createElement('small');
        detail.textContent = 'Minecraft ' + invite.session.minecraft_version + ' · ' + invite.session.loader;
        info.append(name, detail);
        const actions = document.createElement('div'); actions.className = 'friend-actions';
        const accept = document.createElement('button'); accept.type = 'button';
        accept.className = 'button primary'; accept.textContent = 'Принять';
        accept.dataset.gameInviteAction = 'accept'; accept.dataset.inviteId = invite.id;
        const decline = document.createElement('button'); decline.type = 'button';
        decline.className = 'button secondary'; decline.textContent = 'Отклонить';
        decline.dataset.gameInviteAction = 'decline'; decline.dataset.inviteId = invite.id;
        actions.append(accept, decline); row.append(info, actions); host.append(row);
      });
    }
    const status = $('gameSessionStatus');
    if (status) status.textContent = activeGameSession
      ? 'Твой мир открыт для друзей. Приглашения доступны.'
      : 'Для хостинга выбери Fabric 1.21.1, открой одиночный мир и нажми Esc → Открыть для сети. После появления адреса e4mc можно приглашать друзей.';
  };
  $('friendsList')?.addEventListener('click', async event => {
    const button = event.target.closest('[data-game-invite]');
    if (!button) return;
    button.disabled = true;
    try {
      await api('/api/game-invites', { method: 'POST', body: JSON.stringify({ action: 'invite', targetId: button.dataset.gameInvite }) });
      friendMessage('Приглашение отправлено.');
    } catch (error) {
      friendMessage(error.message || 'Не удалось отправить приглашение.', true);
      button.disabled = false;
    }
  });
  $('gameInvitesList')?.addEventListener('click', async event => {
    const button = event.target.closest('[data-game-invite-action]');
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      const result = await api('/api/game-invites', { method: 'POST', body: JSON.stringify({
        action: button.dataset.gameInviteAction, inviteId: button.dataset.inviteId
      })});
      if (button.dataset.gameInviteAction === 'accept' && result.connection?.address) {
        await navigator.clipboard?.writeText(result.connection.address).catch(() => {});
        friendMessage('Приглашение принято. Адрес мира скопирован: ' + result.connection.address);
      } else friendMessage('Приглашение отклонено.');
      await loadGameInvites();
    } catch (error) {
      friendMessage(error.message || 'Приглашение больше недоступно.', true);
      button.disabled = false;
    }
  });
  document.querySelectorAll('[data-cabinet-tab="friends"],[data-drawer-tab="friends"]').forEach(el =>
    el.addEventListener('click', () => loadGameInvites().catch(error => friendMessage(error.message || 'Не удалось загрузить приглашения.', true))));
  loadGameInvites().catch(() => {});
  setInterval(() => {
    if (!document.hidden && document.querySelector('[data-cabinet-tab="friends"].active'))
      loadGameInvites().catch(() => {});
  }, 15000);

  const updateBanner=url=>{document.querySelectorAll("[data-profile-cover]").forEach(el=>{el.style.backgroundImage=url?'linear-gradient(0deg,#080a18a8,#080a1840),url("'+url+'")':"linear-gradient(110deg,#202a50 0%,#29234d 48%,#142b43 100%)";});};
   const updateAvatars=(url,name,email)=>{const initial=(name||email||'M').trim().charAt(0).toUpperCase();document.querySelectorAll('[data-profile-avatar]').forEach(img=>{const fallback=img.parentElement?.querySelector('[data-avatar-initials]');if(url){img.hidden=true;if(fallback)fallback.hidden=true;img.onload=()=>{img.hidden=false;if(fallback)fallback.hidden=true;};img.onerror=()=>{img.hidden=true;if(fallback)fallback.hidden=false;};img.src=url;}else{img.removeAttribute('src');img.hidden=true;if(fallback)fallback.hidden=false;}});document.querySelectorAll('[data-avatar-initials]').forEach(el=>{el.textContent=initial;if(!url)el.hidden=false;});document.querySelectorAll('[data-profile-name]').forEach(el=>el.textContent=name||'Пользователь');document.querySelectorAll('[data-profile-email]').forEach(el=>el.textContent=email||'');};
  const table=(hostId,headers,rows,emptyTitle,emptyText)=>{const host=$(hostId);if(!host)return;host.replaceChildren();if(!rows.length){host.className='cabinet-empty compact';const b=document.createElement('b');b.textContent=emptyTitle;const p=document.createElement('p');p.textContent=emptyText;host.append(b,p);return;}host.className='admin-table-wrap';const t=document.createElement('table'),thead=document.createElement('thead'),hr=document.createElement('tr');headers.forEach(h=>{const th=document.createElement('th');th.textContent=h;hr.append(th);});thead.append(hr);t.append(thead);const body=document.createElement('tbody');rows.forEach(row=>{const tr=document.createElement('tr');row.forEach(v=>{const td=document.createElement('td');td.textContent=v??'—';tr.append(td);});body.append(tr);});t.append(body);host.append(t);};
  const date=v=>v?new Date(v).toLocaleDateString('ru-RU'):'—';
  const renderDevices=items=>{const host=$('devicesList');if(!host)return;host.replaceChildren();if(!items.length){host.className='cabinet-empty compact';const b=document.createElement('b');b.textContent='Устройства ещё не привязаны';const p=document.createElement('p');p.textContent='Открой лаунчер и войди в MARTATOR — устройство появится здесь после проверки лицензии.';host.append(b,p);return;}host.className='admin-table-wrap';const t=document.createElement('table'),thead=document.createElement('thead'),hr=document.createElement('tr');['Устройство','Добавлено','Последняя активность','Действие'].forEach(label=>{const th=document.createElement('th');th.textContent=label;hr.append(th);});thead.append(hr);t.append(thead);const body=document.createElement('tbody');items.forEach(device=>{const tr=document.createElement('tr');[device.device_name||'Компьютер',date(device.first_seen_at),date(device.last_seen_at)].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);});const actionCell=document.createElement('td'),button=document.createElement('button');button.type='button';button.className='button secondary';button.textContent='Отключить';button.addEventListener('click',async()=>{button.disabled=true;try{await api('/api/account',{method:'POST',body:JSON.stringify({action:'revoke_device',deviceId:device.id})});showMessage('deviceMessage','Устройство отключено.');await loadData();}catch(error){showMessage('deviceMessage',error.message||'Не удалось отключить устройство.',true);button.disabled=false;}});actionCell.append(button);tr.append(actionCell);body.append(tr);});t.append(body);host.append(t);};
  const safeCabinetApi=async path=>{try{return await api(path);}catch(err){if(/404/.test(err.message||''))return path==='/api/licenses'?{licenses:[],keys:[]}:{purchases:[],payments:[],devices:[]};throw err;}};
  const loadData=async()=>{const [licenses,account,profile]=await Promise.all([safeCabinetApi('/api/licenses'),safeCabinetApi('/api/account').catch(()=>({purchases:[],payments:[],devices:[]})),(async()=>{const {data:{user},error:userError}=await client.auth.getUser();if(userError)throw userError;if(!user)throw new Error('Сначала войди в аккаунт.');const {data,error}=await client.from('profiles').select('display_name,avatar_url,banner_url').eq('id',user.id).maybeSingle();if(error)throw error;return {display_name:data?.display_name||user.user_metadata?.display_name||user.user_metadata?.full_name||'',avatar_url:data?.avatar_url||user.user_metadata?.avatar_url||'',banner_url:data?.banner_url||user.user_metadata?.banner_url||'',playtime_seconds:Number(data?.playtime_seconds||0),email:user.email||''};})().catch(async()=>{const {data:{user}}=await client.auth.getUser();return {display_name:user?.user_metadata?.display_name||user?.user_metadata?.full_name||'',avatar_url:user?.user_metadata?.avatar_url||'',banner_url:user?.user_metadata?.banner_url||'',email:user?.email||''};})]);const ls=licenses.licenses||[];const ownedKeys=licenses.keys||[];setText('myLicenseCount','Активация');table('myLicensesList',['Активация'],[],'Активация ключа','Введи полученный ключ выше, чтобы активировать тариф.');setText('receivedKeyCount',`${ownedKeys.length} ключей`);table('receivedKeysList',['Код ключа','Тариф','Получен','Истекает','Статус'],ownedKeys.map(x=>[x.key,x.plan,date(x.createdAt),x.expiresAt?date(x.expiresAt):'Бессрочно',x.status==='active'?'Активен':'Отключён']),'Ключей пока нет','Коды появятся здесь после покупки или получения бесплатного ключа.');const planRank={FREE:1,START:2,PRO:3,LIFETIME:4};const active=ls.filter(x=>x.status==='active'&&(!x.expiresAt||Date.parse(x.expiresAt)>Date.now())).sort((a,b)=>(planRank[b.plan]||0)-(planRank[a.plan]||0))[0]||null;const sub=$('cabinetSubscription');if(sub){sub.querySelector('.cabinet-status-pill').textContent=active?'Активна':'Не активна';const strong=sub.querySelectorAll('.subscription-summary strong');if(strong[0])strong[0].textContent=active?.plan||'Нет активного тарифа';if(strong[1])strong[1].textContent=active?(active.expiresAt?date(active.expiresAt):'Бессрочно'):'—';}
   const purchases=account.purchases||[],payments=account.payments||[],devices=account.devices||[];setText('purchaseCount',`${purchases.length} покупок`);table('purchasesList',['Тариф','Сумма','Дата','Статус'],purchases.map(x=>[x.plan,`${(x.amount_minor/100).toFixed(2)} ${x.currency}`,date(x.created_at),x.status]),'Покупок пока нет','История появится после подтверждённой оплаты.');setText('paymentCount',`${payments.length} транзакций`);table('paymentsList',['Сумма','Тариф','Дата','Способ оплаты','Статус'],payments.map(x=>[`${(x.amount_minor/100).toFixed(2)} ${x.currency}`,x.plan||'—',date(x.created_at),x.provider||'—',x.status]),'Платежей пока нет','Здесь будут подтверждённые транзакции.');setText('deviceCount',`${devices.length} устройств`);setText('deviceUsed',String(devices.length));const limit=active?.devices;setText('deviceAvailable',limit==null?(active?'Без ограничений':'Нет активной лицензии'):String(Math.max(0,limit-devices.length)));renderDevices(devices);setText('profileLicenseStat',`${ls.length} лицензий`);setText('profilePurchaseStat',`${purchases.length} покупок`);const playtimeSeconds=Math.max(0,Number(profile.playtime_seconds||0));setText('myPlaytimeStat',`${Math.floor(playtimeSeconds/3600)} ч ${Math.floor((playtimeSeconds%3600)/60)} мин`);
   $('displayName').value=profile.display_name||'';updateAvatars(profile.avatar_url,profile.display_name,profile.email);updateBanner(profile.banner_url);};
  $('activateLicenseForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;try{const data=await api('/api/licenses',{method:'POST',body:JSON.stringify({action:'activate',key:$('activationKey').value.trim()})});if(!data.valid){const map={not_found:'Ключ не найден.',account_mismatch:'Ключ уже привязан к другому аккаунту.',revoked:'Ключ отозван.',expired:'Срок действия ключа истёк.'};throw new Error(map[data.reason]||'Активация не выполнена.');}$('activationKey').value='';showMessage('activationMessage',`Ключ успешно активирован: ${data.plan}.`);await loadData();}catch(err){showMessage('activationMessage',err.message,true);}finally{btn.disabled=false;}});
  $('profileForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter; if(btn)btn.disabled=true;try{const name=$('displayName').value.trim();const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw authError;if(!user)throw new Error('Сначала войди в аккаунт.');const avatarUrl=document.querySelector('[data-profile-avatar]')?.getAttribute('src')||user.user_metadata?.avatar_url||'';const {error}=await client.from('profiles').upsert({id:user.id,display_name:name,avatar_url:avatarUrl.split('?')[0]||null,banner_url:user.user_metadata?.banner_url||null},{onConflict:'id'});if(error)throw error;const {error:metaError}=await client.auth.updateUser({data:{display_name:name,avatar_url:avatarUrl.split('?')[0]||null}});if(metaError)throw metaError;updateAvatars(avatarUrl,name,user.email);setText('userName',name||user.email||'Пользователь');showMessage('profileMessage','Профиль сохранён.');}catch(err){showMessage('profileMessage',err.message||'Не удалось сохранить профиль.',true);}finally{if(btn)btn.disabled=false;}});
   $('bannerFile')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>20*1024*1024){showMessage('profileMessage','Баннер больше 20 МБ.',true);e.target.value='';return;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){showMessage('profileMessage','Поддерживаются PNG, JPG и WebP.',true);e.target.value='';return;}const input=e.target;const label=document.querySelector('.banner-upload-label');if(label){label.textContent='Загружаем…';label.style.pointerEvents='none';}try{const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw authError;if(!user)throw new Error('Сначала войди в аккаунт.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=user.id+'/banner-'+Date.now()+'.'+ext;const {error:uploadError}=await client.storage.from('avatars').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});if(uploadError)throw new Error('Загрузка баннера: '+uploadError.message);const {data}=client.storage.from('avatars').getPublicUrl(path);const bannerUrl=data.publicUrl;const {error:profileBannerError}=await client.from('profiles').upsert({id:user.id,banner_url:bannerUrl},{onConflict:'id'});if(profileBannerError)throw new Error('Сохранение баннера профиля: '+profileBannerError.message);const {data:updated,error:updateError}=await client.auth.updateUser({data:{banner_url:bannerUrl}});if(updateError)throw new Error('Сохранение баннера: '+updateError.message);if(!updated?.user?.user_metadata?.banner_url)throw new Error('Supabase не подтвердил сохранение ссылки на баннер.');updateBanner(bannerUrl);showMessage('profileMessage','Баннер профиля обновлён.');}catch(err){showMessage('profileMessage',err.message||'Не удалось загрузить баннер.',true);}finally{input.value='';if(label){label.textContent='✦ Изменить баннер';label.style.pointerEvents='';}}});
$('avatarFile')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>20*1024*1024){showMessage('profileMessage','Файл больше 20 МБ.',true);e.target.value='';return;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){showMessage('profileMessage','Поддерживаются PNG, JPG и WebP.',true);e.target.value='';return;}try{const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw new Error('Авторизация: '+authError.message);if(!user)throw new Error('Сначала войди в аккаунт.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=`${user.id}/avatar.${ext}`;const {error:uploadError}=await client.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'3600'});if(uploadError)throw new Error('Загрузка файла: '+uploadError.message);const {data}=client.storage.from('avatars').getPublicUrl(path);const avatarUrl=data.publicUrl+(data.publicUrl.includes('?')?'&':'?')+'v='+Date.now();const {error:updateError}=await client.from('profiles').upsert({id:user.id,avatar_url:data.publicUrl},{onConflict:'id'});if(updateError)throw new Error('Сохранение профиля: '+updateError.message);const name=$('displayName')?.value?.trim()||user.user_metadata?.display_name||user.user_metadata?.full_name||user.email||'Пользователь';const {error:metaError}=await client.auth.updateUser({data:{display_name:name,avatar_url:data.publicUrl}});if(metaError)throw new Error('Сохранение данных аккаунта: '+metaError.message);updateAvatars(avatarUrl,name,user.email);showMessage('profileMessage','Аватар обновлён.');}catch(err){showMessage('profileMessage',err.message||'Не удалось загрузить аватар.',true);}finally{e.target.value='';}});
  const render=async session=>{if(!session){$('authLoading').hidden=true;$('authSignedOut').hidden=false;$('authSignedIn').hidden=true;document.querySelectorAll('[data-avatar-initials]').forEach(el=>{el.textContent='M';el.hidden=false;});return;}const {data:{user},error}=await client.auth.getUser();if(error)throw error;$('authLoading').hidden=true;$('authSignedOut').hidden=true;$('authSignedIn').hidden=false;const savedName=user.user_metadata?.display_name||user.user_metadata?.full_name||user.user_metadata?.name||user.email||'Пользователь';setText('userName',savedName);setText('userEmail',user.email||'');updateAvatars(user.user_metadata?.avatar_url||'',savedName,user.email);updateBanner(user.user_metadata?.banner_url||'');if($('displayName')&&user.user_metadata?.display_name)$('displayName').value=user.user_metadata.display_name;try{const r=await api('/api/admin/check');const adminDrawer=$('adminDrawerLink');if(adminDrawer)adminDrawer.hidden=true;const adminMenu=$('adminMenuLink');if(adminMenu)adminMenu.hidden=!r.isOwner;}catch{const adminDrawer=$('adminDrawerLink');if(adminDrawer)adminDrawer.hidden=true;const adminMenu=$('adminMenuLink');if(adminMenu)adminMenu.hidden=true;}if(new URLSearchParams(location.search).get('claim')==='free'){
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
      let order=null;
      // ЮMoney может доставить HTTP-уведомление не мгновенно.
      // Проверяем заказ повторно, чтобы ключ появился в кабинете без ручного обновления.
      for(let attempt=0;attempt<60;attempt++){
        const result=await api('/api/payments/order?label='+encodeURIComponent(paymentLabel));
        order=result.order;
        if(order.status==='paid'&&order.licenseKey)break;
        if(order.status!=='pending')throw new Error('Заказ не ожидает оплату. Обратись в поддержку.');
        if(attempt<59)await new Promise(resolve=>setTimeout(resolve,5000));
      }
      if(order?.status==='paid'&&order.licenseKey){
        showMessage('authError','Оплата подтверждена! Твой ключ '+order.plan+': '+order.licenseKey);
        const keyField=$('activationKey');if(keyField)keyField.value=order.licenseKey;
        await loadData();
        selectCabinetTab('receivedKeys');
        $('cabinetReceivedKeys')?.scrollIntoView({behavior:'smooth',block:'center'});
      }else{
        showMessage('authError','Платёж пока не подтверждён ЮMoney. Деньги не нужно отправлять повторно. Ключ появится после получения уведомления; обнови кабинет позже.');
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


// Modrinth-powered library browser. Open in-place; never navigate to the account/profile page.
const libraryModal=document.getElementById('libraryModal');
let libraryLoaded=false,libraryKind='mod',libraryPage=0,libraryTotal=0,libraryQuery='',libraryLoader='',libraryGameVersion='',libraryBusy=false,libraryRequestId=0;
const libraryEl=id=>document.getElementById(id);
const openLibraryModal=(event)=>{event?.preventDefault();event?.stopPropagation();if(!libraryModal)return;closeDrawer();document.querySelectorAll('nav.open').forEach(nav=>nav.classList.remove('open'));document.getElementById('menuToggle')?.setAttribute('aria-expanded','false');libraryModal.hidden=false;document.body.style.overflow='hidden';if(!libraryLoaded){libraryLoaded=true;loadModrinthProjects();}};
const closeLibraryModal=()=>{if(!libraryModal)return;libraryModal.hidden=true;document.body.style.overflow='';};
document.querySelectorAll('[data-library-open]').forEach(control=>control.addEventListener('click',openLibraryModal,true));
document.querySelectorAll('[data-library-close]').forEach(control=>control.addEventListener('click',closeLibraryModal));
libraryModal?.addEventListener('click',event=>{if(event.target===libraryModal)closeLibraryModal();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&libraryModal&&!libraryModal.hidden)closeLibraryModal();});
const libraryPresetsData=[
 {id:'pvp-competitive',name:'Competitive PvP',tag:'PVP / COMPETITIVE',description:'Контрастный HUD, минимальные эффекты и быстрый отклик для дуэлей.',settings:{profile:'competitive',graphics:{particles:'decreased',clouds:false,entityShadows:false,viewBobbing:false},hud:{cps:true,keystrokes:true,fps:true,ping:true,armor:true,potions:true,coordinates:true},visuals:{motionBlur:false,damageTint:true,crosshair:'compact'},performance:{fpsLimit:240,renderDistance:8,simulationDistance:5}} },
 {id:'fps-boost',name:'Maximum FPS',tag:'PERFORMANCE / FPS',description:'Лёгкая конфигурация с отключёнными необязательными визуальными эффектами.',settings:{profile:'fps-boost',graphics:{particles:'minimal',clouds:false,entityShadows:false,animations:'minimal'},hud:{fps:true,ping:true,coordinates:false},visuals:{motionBlur:false,shaders:false},performance:{fpsLimit: unlimitedFPS(),renderDistance:6,simulationDistance:4,vsync:false}} },
 {id:'balanced',name:'Balanced',tag:'EVERYDAY / BALANCED',description:'Сбалансированная картинка и производительность для повседневной игры.',settings:{profile:'balanced',graphics:{particles:'decreased',clouds:true,entityShadows:true,viewBobbing:true},hud:{fps:true,ping:true,armor:true,potions:true},visuals:{motionBlur:false},performance:{fpsLimit:144,renderDistance:12,simulationDistance:8,vsync:false}} },
 {id:'cinematic',name:'Cinematic',tag:'VISUAL / CINEMATIC',description:'Акцент на красивую картинку, мягкие эффекты и расширенную дальность обзора.',settings:{profile:'cinematic',graphics:{particles:'all',clouds:true,entityShadows:true,viewBobbing:true},hud:{fps:true,coordinates:true},visuals:{motionBlur:true,shaders:true,damageTint:false},performance:{fpsLimit:120,renderDistance:20,simulationDistance:12,vsync:true}} }
];
function unlimitedFPS(){return 0;}
function renderLibraryPresets(){
 const host=libraryEl('libraryPresets');if(!host)return;host.hidden=false;libraryEl('libraryResults').hidden=true;libraryEl('librarySearchForm').hidden=true;libraryEl('libraryResultLabel').textContent='Конфигурации игроков MARTATOR';libraryEl('libraryResultCount').textContent=libraryPresetsData.length+' пресета';libraryEl('libraryPrev').hidden=true;libraryEl('libraryNext').hidden=true;libraryEl('libraryPageLabel').hidden=true;host.replaceChildren();
 libraryPresetsData.forEach(p=>{const card=document.createElement('article');card.className='library-project-card preset-card';const tag=document.createElement('small');tag.textContent=p.tag;const title=document.createElement('h3');title.textContent=p.name;const desc=document.createElement('p');desc.textContent=p.description;const btn=document.createElement('button');btn.className='button primary';btn.type='button';btn.textContent='Скачать конфигурацию';btn.addEventListener('click',()=>downloadLibraryPreset(p));card.append(tag,title,desc,btn);host.append(card);});
}
function downloadLibraryPreset(preset){
 const payload={format:'martator-player-preset',formatVersion:1,launcher:'MARTATOR LAUNCHER X3',name:preset.name,id:preset.id,createdAt:new Date().toISOString(),settings:preset.settings};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='martator-'+preset.id+'.json';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
function setLibraryTab(kind){
 libraryRequestId++;libraryBusy=false;
 libraryKind=kind;libraryPage=0;document.querySelectorAll('[data-library-tab]').forEach(b=>b.classList.toggle('active',b.dataset.libraryTab===kind));
 const presets=kind==='presets',shader=kind==='shader';
 libraryEl('libraryPresets').hidden=!presets;libraryEl('libraryResults').hidden=presets;libraryEl('librarySearchForm').hidden=presets;libraryEl('libraryPrev').hidden=presets;libraryEl('libraryNext').hidden=presets;libraryEl('libraryPageLabel').hidden=presets;
 const loader=libraryEl('libraryLoader');if(loader){loader.hidden=shader;if(shader)loader.value='';}
 if(presets){renderLibraryPresets();return;}
 libraryEl('librarySearch').placeholder=shader?'Поиск шейдеров…':kind==='mod'?'Поиск модов…':'Поиск сборок…';
 loadModrinthProjects();
}
document.querySelectorAll('[data-library-tab]').forEach(b=>b.addEventListener('click',()=>setLibraryTab(b.dataset.libraryTab)));
async function loadModrinthProjects(){
 if(libraryKind==='presets')return;
 const requestId=++libraryRequestId;libraryBusy=true;
 const kind=libraryKind,host=libraryEl('libraryResults');if(!host){libraryBusy=false;return;}
 host.hidden=false;libraryEl('libraryPresets').hidden=true;host.replaceChildren();const loading=document.createElement('div');loading.className='library-loading';loading.textContent=kind==='shader'?'Загружаем каталог шейдеров Modrinth…':'Загружаем каталог Modrinth…';host.append(loading);
 libraryQuery=libraryEl('librarySearch')?.value.trim()||'';libraryLoader=kind==='shader'?'':(libraryEl('libraryLoader')?.value||'');libraryGameVersion=libraryEl('libraryGameVersion')?.value||'';
 const facets=[['project_type:'+kind]];if(libraryLoader)facets.push(['categories:'+libraryLoader]);if(libraryGameVersion)facets.push(['versions:'+libraryGameVersion]);
 const params=new URLSearchParams({query:libraryQuery,facets:JSON.stringify(facets),index:libraryQuery?'relevance':'downloads',limit:'20',offset:String(libraryPage*20)});
 try{
  const response=await fetch('https://api.modrinth.com/v2/search?'+params.toString(),{headers:{'Accept':'application/json'}});
  if(!response.ok)throw new Error('Modrinth временно недоступен ('+response.status+'). Попробуй ещё раз.');
  const data=await response.json();if(requestId!==libraryRequestId)return;
  libraryTotal=data.total_hits||0;
  libraryEl('libraryResultLabel').textContent=kind==='shader'?'Шейдеры Modrinth':kind==='mod'?'Моды Modrinth':'Сборки Modrinth';
  libraryEl('libraryResultCount').textContent=libraryTotal.toLocaleString('ru-RU')+' проектов';libraryEl('libraryPageLabel').textContent='Страница '+(libraryPage+1);libraryEl('libraryPrev').disabled=libraryPage===0;libraryEl('libraryNext').disabled=(libraryPage+1)*20>=libraryTotal;
  host.replaceChildren();if(!data.hits?.length){const empty=document.createElement('div');empty.className='library-loading';empty.textContent='Ничего не найдено. Измени запрос или фильтры.';host.append(empty);}
  (data.hits||[]).forEach(project=>host.append(createModrinthCard(project,kind)));
 }catch(error){if(requestId!==libraryRequestId)return;host.replaceChildren();const message=document.createElement('div');message.className='library-loading library-error';message.textContent=error.message||'Не удалось загрузить каталог.';const retry=document.createElement('button');retry.type='button';retry.className='button secondary';retry.textContent='Повторить';retry.addEventListener('click',loadModrinthProjects);host.append(message,retry);}
 finally{if(requestId===libraryRequestId)libraryBusy=false;}
}
function makeLibraryIconFallback(){const fallback=document.createElement('div');fallback.className='library-project-icon library-project-icon-fallback';fallback.textContent='✦';fallback.setAttribute('aria-hidden','true');return fallback;}
function createModrinthCard(project,kind=libraryKind){
 const card=document.createElement('article');card.className='library-project-card';const top=document.createElement('div');top.className='library-project-top';
 const icon=project.icon_url?document.createElement('img'):makeLibraryIconFallback();icon.className='library-project-icon';if(project.icon_url){icon.src=project.icon_url;icon.alt='Иконка '+(project.title||'проекта');icon.loading='lazy';icon.onerror=()=>icon.replaceWith(makeLibraryIconFallback());}top.append(icon);
 const info=document.createElement('div');const title=document.createElement('h3');title.textContent=project.title||'Без названия';const author=document.createElement('small');author.textContent='Автор: '+(project.author||'неизвестен');info.append(title,author);top.append(info);
 const desc=document.createElement('p');desc.textContent=project.description||'Описание отсутствует';const meta=document.createElement('div');meta.className='library-project-meta';const downloads=document.createElement('span');downloads.textContent=(project.downloads||0).toLocaleString('ru-RU')+' загрузок';const versions=document.createElement('span');versions.textContent=(project.versions||[]).slice(0,4).join(', ')||'Версии не указаны';meta.append(downloads,versions);
 const actions=document.createElement('div');actions.className='library-project-actions';
 const page=document.createElement('a');const route=kind==='shader'?'shader':kind==='mod'?'mod':'modpack';page.href='https://modrinth.com/'+route+'/'+encodeURIComponent(project.slug||project.project_id);page.target='_blank';page.rel='noopener noreferrer';page.textContent='Страница проекта';
 let preview=null;
 if(kind==='shader'){const previewButton=document.createElement('button');previewButton.type='button';previewButton.className='button secondary';previewButton.textContent='Смотреть шейдер';preview=document.createElement('div');preview.className='library-shader-preview';preview.hidden=true;previewButton.addEventListener('click',()=>{preview.hidden=!preview.hidden;previewButton.textContent=preview.hidden?'Смотреть шейдер':'Скрыть просмотр';if(!preview.hidden&&!preview.dataset.loaded)loadModrinthGallery(project,preview);});actions.append(previewButton);}
 const show=document.createElement('button');show.type='button';show.className='button secondary';show.textContent='Файлы и версии';const files=document.createElement('div');files.className='library-version-list';files.hidden=true;show.addEventListener('click',()=>{if(files.hidden){files.hidden=false;show.textContent='Скрыть версии';if(!files.dataset.loaded)loadModrinthVersions(project,files,kind);}else{files.hidden=true;show.textContent='Файлы и версии';}});
 actions.append(page,show);card.append(top,desc,meta,actions);if(preview)card.append(preview);card.append(files);return card;
}
function openShaderImage(src,alt){
 let overlay=document.getElementById('shaderImageViewer');
 if(!overlay){overlay=document.createElement('div');overlay.id='shaderImageViewer';overlay.className='shader-image-viewer';overlay.hidden=true;overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Просмотр изображения шейдера');
 const close=document.createElement('button');close.type='button';close.className='shader-image-viewer-close';close.setAttribute('aria-label','Закрыть просмотр');close.textContent='×';
 const image=document.createElement('img');image.className='shader-image-viewer-image';image.alt='';
 overlay.append(close,image);document.body.append(overlay);
 const hide=()=>{overlay.hidden=true;document.body.classList.remove('shader-image-viewer-open');};
 close.addEventListener('click',hide);overlay.addEventListener('click',event=>{if(event.target===overlay)hide();});document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!overlay.hidden)hide();});
 }
 const image=overlay.querySelector('img');image.src=src;image.alt=alt||'Изображение шейдера';overlay.hidden=false;document.body.classList.add('shader-image-viewer-open');
}
async function loadModrinthGallery(project,host){
 host.dataset.loaded='1';host.textContent='Загружаем изображения шейдера…';
 try{
  const response=await fetch('https://api.modrinth.com/v2/project/'+encodeURIComponent(project.project_id||project.slug),{headers:{'Accept':'application/json'}});
  if(!response.ok)throw new Error('Не удалось загрузить просмотр ('+response.status+').');
  const details=await response.json(),gallery=Array.isArray(details.gallery)?details.gallery:[];
  host.replaceChildren();
  if(!gallery.length){const empty=document.createElement('p');empty.className='library-shader-empty';empty.textContent='Автор пока не добавил изображения для предпросмотра.';host.append(empty);return;}
  gallery.forEach(item=>{if(!item.url)return;const figure=document.createElement('figure');figure.className='library-shader-shot';const link=document.createElement('a');link.href=item.url;link.setAttribute('aria-label','Открыть изображение крупно');const img=document.createElement('img');img.src=item.url;img.alt=item.title||('Скриншот '+(project.title||'шейдера'));img.loading='lazy';link.append(img);link.addEventListener('click',event=>{event.preventDefault();openShaderImage(item.url,img.alt);});figure.append(link);if(item.title||item.description){const caption=document.createElement('figcaption');caption.textContent=item.title||item.description;figure.append(caption);}host.append(figure);});
 }catch(error){host.textContent=error.message||'Не удалось загрузить изображения шейдера.';}
}
async function loadModrinthVersions(project,host,kind=libraryKind){
 host.dataset.loaded='1';host.textContent='Загружаем версии…';try{
  const slug=encodeURIComponent(project.slug||project.project_id);const params=new URLSearchParams({limit:'50'});if(libraryGameVersion)params.set('game_versions',JSON.stringify([libraryGameVersion]));if(kind!=='shader'&&libraryLoader)params.set('loaders',JSON.stringify([libraryLoader]));
  const response=await fetch('https://api.modrinth.com/v2/project/'+slug+'/version?'+params.toString(),{headers:{'Accept':'application/json'}});if(!response.ok)throw new Error('Не удалось получить версии ('+response.status+').');const versions=await response.json();host.replaceChildren();
  if(!versions.length){host.textContent='Подходящих версий нет для выбранных фильтров.';return;}
  const picker=document.createElement('div');picker.className='library-version-picker';
  const label=document.createElement('label');label.className='library-version-label';label.textContent='Выбери версию '+(kind==='mod'?'мода':kind==='shader'?'шейдера':'сборки');
  const select=document.createElement('select');select.className='library-version-select';select.setAttribute('aria-label','Выбрать версию для скачивания');
  versions.forEach((version,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=(version.name||version.version_number)+' · MC '+((version.game_versions||[]).join(', ')||'любая версия')+(version.loaders?.length?' · '+version.loaders.join('/'):'');select.append(option);});
  const download=document.createElement('button');download.type='button';download.className='button primary library-version-download';download.textContent='Скачать выбранную версию';
  const status=document.createElement('small');status.className='library-version-download-status';status.setAttribute('aria-live','polite');
  const getFile=()=>{const version=versions[Number(select.value)];const files=version?.files||[];return files.find(file=>file.primary)||files[0];};
  const updateDownload=()=>{const file=getFile();download.disabled=!file;status.textContent=file?'Файл: '+file.filename:'У этой версии нет доступного файла.';};
  select.addEventListener('change',updateDownload);
  download.addEventListener('click',()=>{const file=getFile();if(!file?.url){status.textContent='Не удалось найти файл этой версии.';return;}const localUrl='/api/library/download?url='+encodeURIComponent(file.url)+'&filename='+encodeURIComponent(file.filename||'modrinth-file');const link=document.createElement('a');link.href=localUrl;link.download=file.filename||'modrinth-file';link.rel='noopener';document.body.append(link);link.click();link.remove();status.textContent='Загрузка через MARTATOR: '+(file.filename||'файл');});
  picker.append(label,select,download,status);host.append(picker);updateDownload();
 }catch(error){host.textContent=error.message||'Ошибка загрузки версий.';}
}
libraryEl('librarySearchForm')?.addEventListener('submit',event=>{event.preventDefault();libraryPage=0;loadModrinthProjects();});

/* Live search suggestions from Modrinth while the user types. */
(()=>{
 const input=libraryEl('librarySearch');if(!input||input.dataset.autocompleteReady)return;input.dataset.autocompleteReady='1';
 const wrap=document.createElement('div');wrap.className='library-search-wrap';input.parentNode.insertBefore(wrap,input);wrap.append(input);
 const list=document.createElement('div');list.className='library-suggestions';list.hidden=true;list.setAttribute('role','listbox');wrap.append(list);
 let timer=null,controller=null,items=[],active=-1;
 const close=()=>{list.hidden=true;active=-1;};
 const choose=item=>{input.value=item.title||item.name||'';close();libraryPage=0;loadModrinthProjects();input.focus();};
 const render=hits=>{items=hits||[];list.replaceChildren();active=-1;if(!items.length){close();return;}
  items.slice(0,7).forEach((item,index)=>{const option=document.createElement('button');option.type='button';option.className='library-suggestion';option.setAttribute('role','option');
   const icon=item.icon_url?document.createElement('img'):makeLibraryIconFallback();icon.className='library-suggestion-icon';if(item.icon_url){icon.src=item.icon_url;icon.alt='';icon.loading='lazy';icon.onerror=()=>icon.replaceWith(makeLibraryIconFallback());}else{icon.classList.add('library-suggestion-icon-fallback');}
   const textWrap=document.createElement('div');textWrap.className='library-suggestion-text';const title=document.createElement('strong');title.textContent=item.title||item.name||'Без названия';
   const desc=document.createElement('span');desc.textContent=(item.description||'Проект Modrinth').slice(0,105);textWrap.append(title,desc);
   option.append(icon,textWrap);option.addEventListener('mousedown',event=>event.preventDefault());option.addEventListener('click',()=>choose(item));list.append(option);
  });list.hidden=false;
 };
 input.addEventListener('input',()=>{
  clearTimeout(timer);if(controller)controller.abort();const query=input.value.trim();
  if(query.length<2){close();return;}
  timer=setTimeout(async()=>{
   controller=new AbortController();
   try{const facets=JSON.stringify([['project_type:'+libraryKind]]);
    const params=new URLSearchParams({query,facets,index:'relevance',limit:'7'});
    const response=await fetch('https://api.modrinth.com/v2/search?'+params.toString(),{headers:{'Accept':'application/json'},signal:controller.signal});
    if(!response.ok)throw new Error('suggestions');const data=await response.json();
    if(input.value.trim()===query)render(data.hits||[]);
   }catch(error){if(error.name!=='AbortError')close();}
  },260);
 });
 input.addEventListener('keydown',event=>{
  if(list.hidden||!items.length)return;
  if(event.key==='ArrowDown'){event.preventDefault();active=Math.min(active+1,Math.min(items.length,7)-1);}
  else if(event.key==='ArrowUp'){event.preventDefault();active=Math.max(active-1,0);}
  else if(event.key==='Escape'){close();return;}
  else if(event.key==='Enter'&&active>=0){event.preventDefault();choose(items[active]);return;}
  else return;
  [...list.children].forEach((node,index)=>node.classList.toggle('active',index===active));
 });
 document.addEventListener('click',event=>{if(!wrap.contains(event.target))close();});
 input.addEventListener('focus',()=>{if(input.value.trim().length>=2&&list.childElementCount)list.hidden=false;});
})();
libraryEl('libraryPrev')?.addEventListener('click',()=>{if(libraryPage>0){libraryPage--;loadModrinthProjects();}});
libraryEl('libraryNext')?.addEventListener('click',()=>{if((libraryPage+1)*20<libraryTotal){libraryPage++;loadModrinthProjects();}});
