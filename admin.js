const c=window.APP_CONFIG;
let db=null;
const $=selector=>document.querySelector(selector);
const ADMIN_EMAIL='matisahray@gmail.com';

if(c?.SUPABASE_URL&&c?.SUPABASE_ANON_KEY){
  db=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);
}else{
  $('#loginStatus').textContent='تنظیمات Supabase کامل نیست.';
}

$('#login').addEventListener('click',async()=>{
  if(!db)return;
  const {data,error}=await db.auth.signInWithPassword({
    email:$('#email').value.trim(),
    password:$('#password').value
  });
  if(error){
    $('#loginStatus').textContent='ورود انجام نشد: '+error.message;
    return;
  }
  if(data.user?.email?.toLowerCase()!==ADMIN_EMAIL){
    await db.auth.signOut();
    $('#loginStatus').textContent='این حساب اجازه ورود به پنل مدیریت را ندارد.';
    return;
  }
  $('#loginStatus').textContent='ورود موفق';
  await show();
});

async function show(){
  const {data,error}=await db.auth.getUser();
  if(error||data.user?.email?.toLowerCase()!==ADMIN_EMAIL){
    $('#loginStatus').textContent='دسترسی غیرمجاز';
    return;
  }
  $('#loginBox').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  await load();
}

function makeActionButton(label,status,appointmentId){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.addEventListener('click',async()=>{
    button.disabled=true;
    const {error}=await db.from('appointments')
      .update({status})
      .eq('id',appointmentId);
    if(error){
      $('#adminStatus').textContent='تغییر وضعیت انجام نشد: '+error.message;
      button.disabled=false;
      return;
    }
    await load();
  });
  return button;
}

function makeAppointmentRow(appointment){
  const row=document.createElement('div');
  row.className='appt';

  const details=document.createElement('span');
  const date=document.createElement('span');
  date.textContent=new Date(appointment.starts_at).toLocaleString('fa-IR',{
    timeZone:'Asia/Tehran',
    dateStyle:'medium',
    timeStyle:'short'
  });
  details.append(date,document.createTextNode(' — '));
  details.append(document.createTextNode(String(appointment.customer_name||'نامشخص')));
  details.append(document.createTextNode(' ('));
  details.append(document.createTextNode(String(appointment.phone||'بدون شماره')));
  details.append(document.createTextNode(')'));

  const extra=document.createElement('small');
  extra.textContent=[
    appointment.service_name||'خدمت نامشخص',
    appointment.note||'',
    'وضعیت: '+String(appointment.status||'نامشخص')
  ].filter(Boolean).join(' | ');
  details.append(document.createElement('br'),extra);

  const actions=document.createElement('span');
  actions.append(
    makeActionButton('تأیید','confirmed',appointment.id),
    makeActionButton('لغو','cancelled',appointment.id)
  );

  row.append(details,actions);
  return row;
}

async function load(){
  if(!db)return;
  $('#adminStatus').textContent='در حال دریافت نوبت‌ها…';
  const {data,error}=await db.from('appointments')
    .select('*')
    .order('starts_at',{ascending:true});

  const container=$('#appointments');
  container.replaceChildren();

  if(error){
    $('#adminStatus').textContent='دریافت نوبت‌ها ممکن نشد: '+error.message;
    return;
  }

  const appointments=data||[];
  $('#adminStatus').textContent=appointments.length+' درخواست ثبت شده';
  if(!appointments.length){
    container.textContent='هنوز درخواستی وجود ندارد';
    return;
  }

  const rows=document.createDocumentFragment();
  appointments.forEach(appointment=>rows.append(makeAppointmentRow(appointment)));
  container.append(rows);
}

$('#refresh').addEventListener('click',load);
$('#logout').addEventListener('click',async()=>{
  await db.auth.signOut();
  $('#dashboard').classList.add('hidden');
  $('#loginBox').classList.remove('hidden');
  $('#loginStatus').textContent='از حساب خارج شدی.';
});
