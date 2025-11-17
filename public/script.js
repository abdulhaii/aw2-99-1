// =============== Firebase Config ===============
// ❗️❗️ هام: استبدل القيم التالية بقيم مشروعك في Firebase
const firebaseConfig = {
  apiKey: "AIzaSyDDy3S-NjjnCdisvnH3_1fuXjApLkbA1Lk",
  authDomain: "led32-e1fca.firebaseapp.com",
  databaseURL: "https://led32-e1fca-default-rtdb.firebaseio.com",
  projectId: "led32-e1fca",
  storageBucket: "led32-e1fca.firebasestorage.app",
  messagingSenderId: "526870704605",
  appId: "1:526870704605:web:18ac4ac34fafa959c00634"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig );
const auth = firebase.auth();
const db = firebase.database();

const FB_URL = firebaseConfig.databaseURL;
let currentStatus = { led1: 'OFF', led2: 'OFF' };
let isUpdating  = false;
let updateInterval;
let userToken = null; // لتخزين توكن المصادقة

const logsContainer = document.getElementById('serial-output');
const loginContainer = document.getElementById('login-container');
const controlPanel = document.getElementById('control-panel');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const logoutButton = document.getElementById('logout-button');

// =============== Authentication ===============
auth.onAuthStateChanged(user => {
  if (user) {
    // المستخدم مسجل دخوله
    user.getIdToken().then(token => {
      userToken = token;
      loginContainer.style.display = 'none';
      controlPanel.style.display = 'block';
      startAutoUpdate();
    });
  } else {
    // المستخدم غير مسجل دخوله
    userToken = null;
    loginContainer.style.display = 'block';
    controlPanel.style.display = 'none';
    stopAutoUpdate();
  }
});

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  
  auth.signInWithEmailAndPassword(email, password)
    .catch(error => {
      loginError.textContent = 'فشل تسجيل الدخول. تأكد من البريد وكلمة المرور.';
      console.error('Login Error:', error);
    });
});

logoutButton.addEventListener('click', () => {
  auth.signOut();
});


// =============== واجهة المستخدم ===============
function updateUIStatus(ledNumber, status) {
  const el = document.getElementById(`led${ledNumber}-status`);
  if (status === 'ON') {
    el.textContent = '🟢 مضاء';
    el.className = 'status-badge status-on';
  } else {
    el.textContent = '🔴 مطفأ';
    el.className = 'status-badge status-off';
  }
  el.classList.add('status-change');
  setTimeout(() => el.classList.remove('status-change'), 500);
}

function updateConnectionStatus(st, msg) {
  const el = document.getElementById('connection-status');
  switch (st) {
    case 'connected':
      el.textContent = '🟢 متصل';
      el.className = 'connected';
      break;
    case 'disconnected':
      el.textContent = '🔴 غير متصل';
      el.className = 'disconnected';
      break;
    case 'connecting':
      el.textContent = '🔄 جاري الاتصال...';
      el.className = 'connecting';
      break;
    default:
      el.textContent = msg || '❓ حالة غير معروفة';
  }
}

function updateLastUpdateTime() {
  const now = new Date();
  document.getElementById('last-update').textContent =
    now.toLocaleString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function showLoading(show = true) {
  document.getElementById('loading-overlay').classList.toggle('show', show);
}

function toggleButtons(disabled = false) {
  document.querySelectorAll('#control-panel button').forEach(b => b.disabled = disabled);
}

// =============== Firebase REST (with Auth) ===============
async function fetchLEDStatus() {
  try {
    updateConnectionStatus('connecting');
    const [r1, r2] = await Promise.all([
      fetch(`${FB_URL}/leds/1/status.json`),
      fetch(`${FB_URL}/leds/2/status.json`)
    ]);
    if (!r1.ok || !r2.ok) throw new Error('FB read error');
    const s1 = await r1.json();
    const s2 = await r2.json();
    currentStatus.led1 = s1;
    currentStatus.led2 = s2;
    updateUIStatus(1, s1);
    updateUIStatus(2, s2);
    updateConnectionStatus('connected');
    updateLastUpdateTime();
  } catch (err) {
    console.error(err);
    updateConnectionStatus('disconnected');
  }
}

async function updateLED(ledNumber, status) {
  if (isUpdating || !userToken) return;
  isUpdating = true;
  showLoading(true);
  toggleButtons(true);
  try {
    // إضافة توكن المصادقة إلى الطلب
    const resp = await fetch(`${FB_URL}/leds/${ledNumber}/status.json?auth=${userToken}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(status)
    });
    if (!resp.ok) throw new Error('FB write error (check rules & auth)');
    currentStatus[`led${ledNumber}`] = status;
    updateUIStatus(ledNumber, status);
    updateLastUpdateTime();
    setTimeout(fetchLEDStatus, 1000);
  } catch (err) {
    alert('خطأ في التحديث: ' + err.message);
  } finally {
    isUpdating = false;
    showLoading(false);
    toggleButtons(false);
  }
}

// =============== Logs Firebase =================
async function fetchLogs(){
  try {
    const res = await fetch(`${FB_URL}/logs.json`);
    if(!res.ok) throw new Error('Failed to fetch logs');
    const data = await res.json();
    logsContainer.textContent = '';
    if(data){
      const keys = Object.keys(data).sort((a,b)=>parseInt(a)-parseInt(b));
      keys.forEach(k => {
        logsContainer.textContent += data[k] + "\n";
      });
      logsContainer.scrollTop = logsContainer.scrollHeight;
    }
  } catch(err){
    console.error(err);
  }
}

async function clearLogs(){
  if(!confirm("هل تريد حقًا مسح جميع سجلات Serial من Firebase؟") || !userToken) return;
  try {
    const res = await fetch(`${FB_URL}/logs.json?auth=${userToken}`, { method: "DELETE" });
    if(!res.ok) throw new Error("فشل في مسح Logs");
    logsContainer.textContent = '';
    alert("تم مسح Logs بنجاح ✅");
  } catch(err){
    console.error(err);
    alert("حدث خطأ أثناء المسح: " + err.message);
  }
}

// =============== التحديث التلقائي ===============
function startAutoUpdate() {
  if (updateInterval) clearInterval(updateInterval); // منع التكرار
  fetchLEDStatus();
  fetchLogs();
  updateInterval = setInterval(() => { fetchLEDStatus(); fetchLogs(); }, 3000);
}
function stopAutoUpdate() {
  clearInterval(updateInterval);
  updateInterval = null;
}
function handleVisibilityChange() {
  if (!userToken) return; // لا تفعل شيئًا إذا لم يكن المستخدم مسجلاً
  document.hidden ? stopAutoUpdate() : startAutoUpdate();
}
function handleOnline() {
  if (!userToken) return;
  updateConnectionStatus('connecting');
  startAutoUpdate();
}
function handleOffline() {
  updateConnectionStatus('disconnected', '📵 لا يوجد اتصال');
  stopAutoUpdate();
}

// =============== التشغيل =================
document.addEventListener('DOMContentLoaded', () => {
  // لا تبدأ التحديث التلقائي هنا، بل انتظر تسجيل الدخول
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('beforeunload', stopAutoUpdate);
});
