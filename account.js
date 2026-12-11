const cfg=window.APP_CONFIG,db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=s=>document.querySelector(s),authBox=$('#authBox'),dashboard=$('#dashboard'),message=$('#authMessage');
const adminEmail='matisahray@gmail.com';
function setTab(tab){const login=tab==='login';$('#loginForm').classList.toggle('hidden',!login);$('#signupForm').classList.toggle('hidden',login);$('#showLogin').classList.toggle('active',login);$('#showSignup').classList.toggle('active',!login);message.textContent='';}
$('#showLogin').onclick=()=>setTab('login');$('#showSignup').onclick=()=>setTab('signup');

$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget),email=String(f.get('email')||'').trim().toLowerCase();
  message.textContent='در حال ورود…';
  const {data,error}=await db.auth.signInWithPassword({email,password:f.get('password')});
  if(error){message.textContent='ایمیل یا رمز عبور صحیح نیست.';return;}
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

function statusText(s){return {pending:'در انتظار تأیید متین',confirmed:'تأیید شده',cancelled:'لغو شده'}[s]||s;}
async function render(user){
  authBox.classList.add('hidden');dashboard.classList.remove('hidden');
  $('#welcome').textContent=user.user_metadata?.full_name||'خوش آمدی';
  $('#userEmail').textContent=user.email||'';
  const {data,error}=await db.from('appointments').select('id,service_name,starts_at,ends_at,status,created_at').eq('user_id',user.id).order('starts_at',{ascending:false});
  const box=$('#myAppointments');box.replaceChildren();
  if(error){$('#bookingMessage').textContent='دریافت نوبت‌ها ممکن نشد: '+error.message;return;}
  $('#bookingMessage').textContent=data.length+' نوبت در حساب تو ثبت شده است.';
  if(!data.length){box.textContent='هنوز نوبتی ثبت نکرده‌ای.';return;}
  for(const a of data){
    const item=document.createElement('div');item.className='booking-item';
    const d=new Date(a.starts_at);
    item.textContent=a.service_name+' | '+new Intl.DateTimeFormat('fa-IR',{dateStyle:'full',timeStyle:'short',timeZone:'Asia/Tehran'}).format(d)+' | '+statusText(a.status);
    box.append(item);
  }
}
$('#logout').onclick=async()=>{await db.auth.signOut();dashboard.classList.add('hidden');authBox.classList.remove('hidden');setTab('login');};
(async()=>{
  const {data}=await db.auth.getUser();
  if(data.user){
    if(!data.user.email_confirmed_at){await db.auth.signOut();return;}
    if(new URLSearchParams(location.search).get('next')==='booking'){location.replace('index.html#booking');return;}
    await render(data.user);
  }else if(new URLSearchParams(location.search).get('next')==='booking'){
    message.textContent='برای رزرو نوبت ابتدا وارد حساب کاربری‌ات شو.';
  }
})();
