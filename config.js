// برای فعال کردن رزرو آنلاین، مقادیر پروژه Supabase خود را اینجا وارد کنید.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://boipswpkhlqrrdjhpzam.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_hbDhd1PnzzZuCGyEDqBxJg_CoJs3uWH',
  ADMIN_EMAIL: 'matisahray@gmail.com',
  AUTH_STORAGE_KEYS: {
    CUSTOMER: 'verno-customer-auth-v1',
    ADMIN: 'verno-admin-auth-v1'
  },
  WHATSAPP_NUMBER: '989033579587',
  BARBER_NAME: 'متین صحرایی',
  SLOT_MINUTES: 40,
  OPEN_HOUR: 9,
  CLOSE_HOUR: 21,
  CLOSED_DAYS: [5],
  SERVICES: [
    { id: 'fade', name: 'کوتاهی و فید', price: 250000, description: 'کوتاهی مدرن و سایه‌زنی دقیق' },
    { id: 'classic', name: 'کوتاهی کلاسیک', price: 200000, description: 'مدل مرتب و کلاسیک متناسب با چهره' },
    { id: 'beard', name: 'اصلاح و فرم‌دهی ریش', price: 150000, description: 'مرتب‌سازی و فرم‌دهی ریش' },
    { id: 'combo', name: 'مو + ریش', price: 350000, description: 'پکیج پیشنهادی کوتاهی مو و اصلاح ریش' },
    { id: 'style', name: 'استایل و حالت‌دهی مو', price: 100000, description: 'حالت‌دهی و فینیش نهایی' }
  ]
};