const cfg=window.APP_CONFIG;
const ADMIN_EMAIL=String(cfg.ADMIN_EMAIL||'').toLowerCase();
const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{
  auth:{storageKey:cfg.AUTH_STORAGE_KEYS.CUSTOMER}
});
const $=s=>document.querySelector(s),authBox=$('#authBox'),dashboard=$('#dashboard'),message=$('#authMessage');
function setTab(tab){const login=tab==='login';$('#loginForm').classList.toggle('hidden',!login);$('#signupForm').classList.toggle('hidden',login);$('#showLogin').classList.toggle('active',login);$('#showSignup').classList.toggle('active',!login);message.textContent='';}
$('#showLogin').onclick=()=>setTab('login');$('#showSignup').onclick=()=>setTab('signup');
setTab(new URLSearchParams(location.search).get('mode')==='signup'?'signup':'login');

$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget),email=String(f.get('email')||'').trim().toLowerCase();
  message.textContent='در حال ورود…';
  const {data,error}=await db.auth.signInWithPassword({email,password:f.get('password')});
  if(error){message.textContent='ایمیل یا رمز عبور صحیح نیست.';return;}
  if(data.user?.email?.toLowerCase()===ADMIN_EMAIL){
    await db.auth.signOut();
    message.textContent='حساب مدیریت فقط از طریق پنل مدیریت قابل ورود است.';
    return;
  }
  if(!data.user.email_confirmed_at){await db.auth.signOut();message.textContent='ابتدا ایمیلت را تأیید کن و سپس وارد شو.';return;}
  if(new URLSearchParams(location.search).get('next')==='booking'){location.replace('index.html#booking');return;}
  await render(data.user);
});

$('#signupForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  const email=String(f.get('email')||'').trim().toLowerCase();
  const password=String(f.get('password')||'');
  const name=String(f.get('name')||'').trim();
  const phone=String(f.get('phone')||'').trim();

  if(!email){message.textContent='لطفاً ایمیل معتبر وارد کن.';return;}
  if(password.length<8){message.textContent='رمز عبور باید حداقل ۸ کاراکتر باشد.';return;}

  message.textContent='در حال بررسی ایمیل و ساخت حساب…';
  const {data,error}=await db.auth.signUp({
    email,
    password,
    options:{
      emailRedirectTo:location.origin+location.pathname,
      data:{full_name:name,phone}
    }
  });

  if(error){
    const msg=String(error.message||'').toLowerCase();
    if(msg.includes('already registered')||msg.includes('already been registered')||msg.includes('user already')||msg.includes('email_exists')){
      message.textContent='این ایمیل قبلاً ثبت‌نام شده است. برای ورود از بخش «ورود» استفاده کن.';
    }else{
      message.textContent='ثبت‌نام انجام نشد: '+error.message;
    }
    return;
  }

  // Supabase در حالت تأیید ایمیل، برای جلوگیری از افشای وجود حساب،
  // ممکن است به‌جای خطا یک کاربر ساختگی با identities خالی برگرداند.
  // این حالت یعنی ایمیل از قبل در Auth ثبت شده است.
  if(data.user && Array.isArray(data.user.identities) && data.user.identities.length===0){
    message.textContent='این ایمیل قبلاً ثبت‌نام شده است. امکان ساخت حساب دوم با همین ایمیل وجود ندارد؛ از بخش «ورود» استفاده کن.';
    e.currentTarget.querySelector('[name="password"]').value='';
    return;
  }

  if(!data.user){
    message.textContent='پاسخ ثبت‌نام از سرور دریافت نشد. لطفاً دوباره تلاش کن.';
    return;
  }

  message.textContent='ثبت‌نام انجام شد. ایمیل تأیید برایت ارسال شد؛ صندوق ورودی و پوشه هرزنامه را بررسی کن. پس از تأیید ایمیل می‌توانی وارد شوی.';
  e.currentTarget.reset();
  setTab('login');
});

const appointmentLabels={pending:'در انتظار تأیید',confirmed:'تأیید شده',cancelled:'لغو شده'};
let savedAppointments=[];
let activeAppointmentFilter='all';

function updateAppointmentStats(data){
  const counts={
    all:data.length,
    confirmed:data.filter(a=>a.status==='confirmed').length,
    pending:data.filter(a=>a.status==='pending').length,
    cancelled:data.filter(a=>a.status==='cancelled').length
  };
  $('#countAll').textContent=String(counts.all);
  $('#countConfirmed').textContent=String(counts.confirmed);
  $('#countPending').textContent=String(counts.pending);
  $('#countCancelled').textContent=String(counts.cancelled);
  $('#appointmentsTotal').textContent=new Intl.NumberFormat('fa-IR').format(counts.all)+' نوبت';
}

function appointmentCard(appointment){
  const item=document.createElement('article');
  item.className='appointment-card status-'+(appointment.status||'unknown');

  const top=document.createElement('div');
  top.className='appointment-card-top';

  const service=document.createElement('h3');
  service.className='appointment-service';
  service.textContent=appointment.service_name||'خدمت ثبت‌شده';

  const badge=document.createElement('span');
  badge.className='appointment-status status-'+(appointment.status||'unknown');
  badge.textContent=appointmentLabels[appointment.status]||'وضعیت نامشخص';
  top.append(service,badge);

  const details=document.createElement('div');
  details.className='appointment-details';

  const date=new Date(appointment.starts_at);
  const dateText=new Intl.DateTimeFormat('fa-IR',{
    weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Tehran'
  }).format(date);
  const timeText=new Intl.DateTimeFormat('fa-IR',{
    hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Tehran'
  }).format(date);

  const dateDetail=document.createElement('div');
  dateDetail.className='appointment-detail';
  const dateIcon=document.createElement('span');
  dateIcon.className='appointment-detail-icon';
  dateIcon.textContent='▦';
  const dateCopy=document.createElement('span');
  dateCopy.textContent=dateText;
  dateDetail.append(dateIcon,dateCopy);

  const timeDetail=document.createElement('div');
  timeDetail.className='appointment-detail';
  const timeIcon=document.createElement('span');
  timeIcon.className='appointment-detail-icon';
  timeIcon.textContent='◷';
  const timeCopy=document.createElement('span');
  timeCopy.textContent=timeText;
  timeDetail.append(timeIcon,timeCopy);

  details.append(dateDetail,timeDetail);
  item.append(top,details);

  const now=new Date();
  const isPast=date.getTime()<now.getTime();
  const timing=document.createElement('span');
  timing.className='appointment-timing '+(isPast?'is-past':'is-upcoming');
  timing.textContent=isPast?'نوبت گذشته':'نوبت پیشِ‌رو';
  item.append(timing);
  return item;
}

function renderAppointmentList(){
  const box=$('#myAppointments');
  box.replaceChildren();
  const filtered=activeAppointmentFilter==='all'
    ?savedAppointments
    :savedAppointments.filter(a=>a.status===activeAppointmentFilter);

  const now=Date.now();
  filtered.sort((a,b)=>{
    const aTime=new Date(a.starts_at).getTime();
    const bTime=new Date(b.starts_at).getTime();
    const aPast=aTime<now,bPast=bTime<now;
    if(aPast!==bPast)return aPast?1:-1;
    return aPast?bTime-aTime:aTime-bTime;
  });

  if(!filtered.length){
    const empty=document.createElement('div');
    empty.className='appointments-empty';
    const mark=document.createElement('span');
    mark.className='appointments-empty-mark';
    mark.textContent='—';
    const title=document.createElement('strong');
    title.textContent=activeAppointmentFilter==='all'?'هنوز نوبتی ثبت نکرده‌ای':'نوبتی با این وضعیت پیدا نشد';
    const copy=document.createElement('p');
    copy.textContent=activeAppointmentFilter==='all'
      ?'بعد از رزرو، جزئیات و وضعیت نوبتت در همین قسمت نمایش داده می‌شود.'
      :'برای این فیلتر موردی وجود ندارد. وضعیت دیگری را انتخاب کن.';
    empty.append(mark,title,copy);
    box.append(empty);
    return;
  }

  const fragment=document.createDocumentFragment();
  filtered.forEach(appointment=>fragment.append(appointmentCard(appointment)));
  box.append(fragment);
}

document.querySelectorAll('.appointment-filters [data-filter]').forEach(button=>{
  button.addEventListener('click',()=>{
    activeAppointmentFilter=button.dataset.filter;
    document.querySelectorAll('.appointment-filters [data-filter]').forEach(filterButton=>{
      const selected=filterButton===button;
      filterButton.classList.toggle('active',selected);
      filterButton.setAttribute('aria-pressed',String(selected));
    });
    renderAppointmentList();
  });
});

async function render(user){
  authBox.classList.add('hidden');
  dashboard.classList.remove('hidden');
  $('#welcome').textContent=user.user_metadata?.full_name||'خوش آمدی';
  $('#userEmail').textContent=user.email||'';
  $('#bookingMessage').textContent='در حال دریافت نوبت‌ها…';

  const {data,error}=await db.from('appointments')
    .select('id,service_name,starts_at,ends_at,status,created_at')
    .eq('user_id',user.id)
    .order('starts_at',{ascending:true});

  if(error){
    savedAppointments=[];
    updateAppointmentStats([]);
    $('#bookingMessage').textContent='دریافت نوبت‌ها ممکن نشد. لطفاً صفحه را دوباره بارگذاری کن.';
    const box=$('#myAppointments');
    box.replaceChildren();
    const errorText=document.createElement('p');
    errorText.className='appointments-empty';
    errorText.textContent='فعلاً امکان نمایش نوبت‌ها وجود ندارد.';
    box.append(errorText);
    return;
  }

  savedAppointments=data||[];
  updateAppointmentStats(savedAppointments);
  $('#bookingMessage').textContent=savedAppointments.length
    ?'وضعیت تمام درخواست‌هایت از سامانه نوبت‌دهی دریافت شده است.'
    :'هنوز نوبتی در حساب تو ثبت نشده است.';
  renderAppointmentList();
}
$('#logout').onclick=async()=>{await db.auth.signOut();dashboard.classList.add('hidden');authBox.classList.remove('hidden');setTab('login');};
(async()=>{
  const {data}=await db.auth.getUser();
  if(data.user){
    if(data.user.email?.toLowerCase()===ADMIN_EMAIL){await db.auth.signOut();return;}
    if(!data.user.email_confirmed_at){await db.auth.signOut();return;}
    if(new URLSearchParams(location.search).get('next')==='booking'){location.replace('index.html#booking');return;}
    await render(data.user);
  }else if(new URLSearchParams(location.search).get('next')==='booking'){
    message.textContent='برای رزرو نوبت ابتدا وارد حساب کاربری‌ات شو.';
  }
})();
