const cfg = window.APP_CONFIG;
const toman = n => new Intl.NumberFormat('fa-IR').format(n) + ' تومان';
const serviceList = document.querySelector('#servicesList');
const serviceSelect = document.querySelector('#serviceSelect');
const dateInput = document.querySelector('#date');
const timeSelect = document.querySelector('#time');
const form = document.querySelector('#bookingForm');
const statusEl = document.querySelector('#status');
let db = null;
let slotRequest = 0;

serviceList.innerHTML = cfg.SERVICES.map((s,i)=>`<article class="service"><span class="num">0${i+1} / SERVICE</span><h3>${s.name}</h3><p>${s.description}</p><strong>${toman(s.price)}</strong><p>مدت تقریبی: ${cfg.SLOT_MINUTES} دقیقه</p></article>`).join('');
serviceSelect.innerHTML = '<option value="">انتخاب خدمت</option>' + cfg.SERVICES.map(s=>`<option value="${s.id}">${s.name} — ${toman(s.price)}</option>`).join('');

if (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
  db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  statusEl.textContent = 'درخواست‌ها آنلاین ثبت می‌شوند؛ پس از تأیید متین، نوبت قطعی خواهد شد.';
} else {
  statusEl.textContent = 'برای ثبت درخواست از طریق واتساپ استفاده کن. رزرو در این حالت به‌صورت خودکار در تقویم ذخیره نمی‌شود.';
}

const localToday = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
dateInput.min = localToday();

function overlaps(start, end, booked) {
  return booked.some(b => start < new Date(b.ends_at) && end > new Date(b.starts_at));
}

async function makeSlots() {
  const requestId = ++slotRequest;
  timeSelect.innerHTML = '';
  if (!dateInput.value) {
    timeSelect.innerHTML = '<option value="">ابتدا تاریخ را انتخاب کن</option>';
    return;
  }
  const day = new Date(dateInput.value + 'T12:00:00');
  if (cfg.CLOSED_DAYS.includes(day.getDay())) {
    timeSelect.innerHTML = '<option value="">این روز تعطیل است</option>';
    return;
  }

  let booked = [];
  if (db) {
    timeSelect.innerHTML = '<option value="">در حال بررسی ساعت‌های آزاد…</option>';
    const { data, error } = await db.rpc('get_booked_slots', { p_day: dateInput.value });
    if (requestId !== slotRequest) return;
    if (error) {
      timeSelect.innerHTML = '<option value="">دریافت ساعت‌های آزاد ممکن نشد</option>';
      statusEl.textContent = 'ارتباط با سامانه نوبت‌دهی برقرار نشد. کمی بعد دوباره تلاش کن یا از واتساپ پیام بده.';
      return;
    }
    booked = data || [];
  }

  timeSelect.innerHTML = '';
  const now = new Date();
  let count = 0;
  for (let m=cfg.OPEN_HOUR*60; m+cfg.SLOT_MINUTES<=cfg.CLOSE_HOUR*60; m+=cfg.SLOT_MINUTES) {
    const h=String(Math.floor(m/60)).padStart(2,'0');
    const mm=String(m%60).padStart(2,'0');
    const value = `${h}:${mm}`;
    const start = new Date(`${dateInput.value}T${value}:00`);
    const end = new Date(start.getTime()+cfg.SLOT_MINUTES*60000);
    if (dateInput.value===localToday() && start<=now) continue;
    if (db && overlaps(start,end,booked)) continue;
    const option=document.createElement('option');
    option.value=value;
    option.textContent=value;
    timeSelect.append(option);
    count++;
  }
  if (!count) timeSelect.innerHTML='<option value="">برای این روز ساعت آزادی وجود ندارد</option>';
  else if (db) statusEl.textContent='ساعت‌های اشغال‌شده نمایش داده نمی‌شوند. درخواست پس از ثبت، در انتظار تأیید متین می‌ماند.';
}

dateInput.addEventListener('change', makeSlots);

form.addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(form);
  const service = cfg.SERVICES.find(x=>x.id===f.get('service'));
  if (!service || !f.get('date') || !f.get('time')) {
    statusEl.textContent='لطفاً خدمت، تاریخ و ساعت را کامل انتخاب کن.';
    return;
  }
  const payload = {
    name: String(f.get('name')||'').trim(),
    phone: String(f.get('phone')||'').trim(),
    service: service.name,
    date: f.get('date'),
    time: f.get('time'),
    note: String(f.get('note')||'').trim()
  };
  if (!payload.name || !payload.phone) {
    statusEl.textContent='نام و شماره تماس را وارد کن.';
    return;
  }

  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    if (db) {
      const {data: booked, error: availabilityError} = await db.rpc('get_booked_slots', {p_day: payload.date});
      if (availabilityError) throw availabilityError;
      const start = new Date(`${payload.date}T${payload.time}:00`);
      const end = new Date(start.getTime()+cfg.SLOT_MINUTES*60000);
      if (overlaps(start,end,booked||[])) {
        statusEl.textContent='این ساعت همین الان رزرو شده؛ لطفاً ساعت دیگری انتخاب کن.';
        await makeSlots();
        return;
      }
      const {data: appointment, error} = await db.from('appointments').insert({
        customer_name:payload.name, phone:payload.phone, service_name:payload.service,
        starts_at:start.toISOString(), ends_at:end.toISOString(), note:payload.note,
        status:'pending'
      }).select('tracking_code').single();
      if (error) {
        if (error.code==='23P01' || error.code==='23505') {
          statusEl.textContent='این ساعت توسط شخص دیگری درخواست شده است. لطفاً ساعت دیگری انتخاب کن.';
          await makeSlots();
          return;
        }
        throw error;
      }
      if (!appointment?.tracking_code) throw new Error('کد پیگیری دریافت نشد');
      statusEl.innerHTML = 'درخواست نوبت با موفقیت ثبت شد. نوبت پس از تأیید متین قطعی می‌شود.<br>کد پیگیری شما: <strong dir="ltr"></strong><br><a href="track.html">پیگیری وضعیت نوبت</a> — این کد را نگه دار.';
      statusEl.querySelector('strong').textContent = appointment.tracking_code;
      form.reset();
      await makeSlots();
      return;
    }

    const msg = `درخواست نوبت آرایشگاه متین صحرایی\nنام: ${payload.name}\nتلفن: ${payload.phone}\nخدمت: ${payload.service}\nتاریخ: ${payload.date}\nساعت: ${payload.time}\nتوضیحات: ${payload.note||'ندارد'}`;
    window.open(`https://wa.me/${cfg.WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,'_blank');
    statusEl.textContent='پیام آماده شد؛ پس از ارسال در واتساپ، متین باید ساعت را تأیید کند. این درخواست در تقویم آنلاین ذخیره نشده است.';
  } catch (err) {
    console.error(err);
    statusEl.textContent='ثبت آنلاین انجام نشد. لطفاً دوباره تلاش کن یا از طریق واتساپ پیام بده.';
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('#hamb').addEventListener('click',()=>{
  const nav=document.querySelector('#nav');
  nav.classList.toggle('open');
  document.querySelector('#hamb').setAttribute('aria-expanded',nav.classList.contains('open'));
});
document.querySelectorAll('#nav a').forEach(a=>a.addEventListener('click',()=>document.querySelector('#nav').classList.remove('open')));
