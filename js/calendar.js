import {
  GoogleAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  linkWithPopup,
  reauthenticateWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  collection,
  doc,
  arrayUnion,
  getDoc,
  setDoc,
  deleteDoc,
  updateDoc,
  addDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { auth, db } from './firebase-app.js';
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
const facebookProvider = new FacebookAuthProvider();

const TOP_ADMIN_EMAIL = 'elrise.corp@gmail.com';
const EVENT_COLORS = new Set(['blue', 'red', 'orange', 'yellow', 'green', 'purple', 'pink']);
const grid = document.getElementById('calendar-grid');
const titles = document.querySelectorAll('.calendar-title');
const eventList = document.getElementById('event-list');
const eventListPrev = document.getElementById('event-list-prev');
const eventListNext = document.getElementById('event-list-next');
const eventForm = document.getElementById('event-form');
const occurrenceDeleteButton = document.getElementById('delete-event-occurrence');
const occurrenceActions = document.getElementById('event-detail-actions');
const googleCalendarActions = document.getElementById('google-calendar-actions');
const googleCalendarButton = document.getElementById('add-to-google-calendar');
const googleCalendarStatus = document.getElementById('google-calendar-status');
const cancelButton = document.getElementById('event-cancel');
const loginButton = document.getElementById('lock-toggle');
const loginStatus = document.getElementById('login-status');
const memberTools = document.getElementById('member-tools');
const loginOptions = document.getElementById('login-options');
const googleLoginButton = document.getElementById('google-login');
const facebookLoginButton = document.getElementById('facebook-login');
const adminPanel = document.getElementById('admin-panel');
const adminAddForm = document.getElementById('admin-add-form');
const adminEmailInput = document.getElementById('admin-email-input');
const adminList = document.getElementById('admin-list');
const adminListContent = document.getElementById('admin-list-content');
const adminListToggle = document.getElementById('admin-list-toggle');
const adminStatus = document.getElementById('admin-status');
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

let visibleMonth = new Date();
visibleMonth.setDate(1);
visibleMonth.setHours(0, 0, 0, 0);
let eventListMonth = '';
let eventListStartIndex = 0;
let eventsCache = [];
let currentUser = null;
let isAdmin = false;
let isMember = false;
let isTopAdmin = false;
let adminAccessError = false;
let adminUnsubscribe = null;
let memberAccessUnsubscribe = null;
let adminsCache = [];
let selectedAdminEmail = '';
let privateDetailsUnsubscribe = null;
let privateDetailsCache = new Map();
let privateDetailsLoaded = false;
let privateDetailsError = false;
let activeEvent = null;
let activeOccurrenceDate = null;

function pad(value) {
  return String(value).padStart(2, '0');
}

function dateKey(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

function localDateTimeKey(date) {
  return dateKey(date) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function monthKey(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1);
}

function appendTextWithLinks(element, value) {
  const text = String(value || '');
  const matcher = new RegExp(URL_PATTERN.source, URL_PATTERN.flags);
  let cursor = 0;
  let match;
  while ((match = matcher.exec(text))) {
    let urlText = match[0];
    const trailing = urlText.match(/[.,!?;:)\]}、。，！？；：）」』】〉》]+$/u)?.[0] || '';
    urlText = urlText.slice(0, urlText.length - trailing.length);
    if (!urlText) continue;
    element.appendChild(document.createTextNode(text.slice(cursor, match.index)));
    const anchor = document.createElement('a');
    anchor.href = /^www\./i.test(urlText) ? 'https://' + urlText : urlText;
    try {
      const parsed = new URL(anchor.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        element.appendChild(document.createTextNode(urlText));
      } else {
        anchor.textContent = urlText;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.addEventListener('click', (event) => event.stopPropagation());
        element.appendChild(anchor);
      }
    } catch {
      element.appendChild(document.createTextNode(urlText));
    }
    element.appendChild(document.createTextNode(trailing));
    cursor = match.index + match[0].length;
  }
  element.appendChild(document.createTextNode(text.slice(cursor)));
}

function emailKey(email) {
  return String(email || '').trim().toLowerCase();
}

function eventColor(item) {
  return EVENT_COLORS.has(item.color) ? item.color : 'blue';
}

function formatStartTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('ja-JP', {
    year: 'numeric', month: 'numeric', day: 'numeric',
    weekday: 'short', hour: '2-digit', minute: '2-digit'
  });
}

function formatEventTimeRange(startValue, endValue) {
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return formatDateTime(startValue) + '〜' + formatDateTime(endValue);
  }
  const startText = formatDateTime(startValue);
  const endText = start.toDateString() === end.toDateString()
    ? end.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })
    : formatDateTime(endValue);
  return startText + '〜' + endText;
}

function occurrenceDateTime(value, originalStart, occurrenceDate) {
  const date = new Date(value);
  const start = new Date(originalStart);
  const [year, month, day] = occurrenceDate.split('-').map(Number);
  if ([date, start].some((value) => Number.isNaN(value.getTime())) ||
      [year, month, day].some((value) => !Number.isInteger(value))) return value;
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const eventDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOffset = Math.round((eventDay - startDay) / 86400000);
  return new Date(year, month - 1, day + dayOffset, date.getHours(), date.getMinutes(), date.getSeconds());
}

function occursOn(item, date) {
  if (!item.start) return false;
  const start = new Date(item.start);
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (Number.isNaN(start.getTime())) return false;
  if (Array.isArray(item.excludedDates) && item.excludedDates.includes(dateKey(target))) return false;
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  if (target < startDay) return false;
  if (!item.repeat || item.repeat === 'なし') return dateKey(start) === dateKey(target);
  if (item.repeat === '毎日') return true;
  if (item.repeat === '毎週') return target.getDay() === startDay.getDay();
  if (item.repeat === '毎月') return target.getDate() === startDay.getDate();
  if (item.repeat === '毎年') return target.getMonth() === startDay.getMonth() && target.getDate() === startDay.getDate();
  return false;
}

function showEventDetail(item, occurrenceDate = dateKey(new Date(item.start))) {
  activeEvent = item;
  activeOccurrenceDate = occurrenceDate;
  const dialog = document.getElementById('event-detail-dialog');
  const titleElement = document.getElementById('event-detail-title');
  const content = document.getElementById('event-detail-content');
  titleElement.textContent = '';
  appendTextWithLinks(titleElement, item.title);
  content.textContent = '';
  const isRecurring = item.repeat && item.repeat !== 'なし';
  const occurrence = new Date(occurrenceDate + 'T00:00:00');
  occurrenceDeleteButton.hidden = !isAdmin || !isRecurring ||
    Number.isNaN(occurrence.getTime()) || !occursOn(item, occurrence);
  occurrenceActions.hidden = occurrenceDeleteButton.hidden;
  if (!occurrenceDeleteButton.hidden) {
    occurrenceDeleteButton.textContent =
      occurrence.toLocaleDateString('ja-JP') + ' の回だけ削除';
  }
  const startValue = isRecurring
    ? occurrenceDateTime(item.start, item.start, occurrenceDate)
    : item.start;
  const endValue = isRecurring
    ? occurrenceDateTime(item.end, item.start, occurrenceDate)
    : item.end;
  const rows = [
    ['開始', formatDateTime(startValue)],
    ['終了', formatDateTime(endValue)],
    ['対象者', (item.targets || []).join('・') || 'なし'],
    ['繰り返し', item.repeat || 'なし']
  ];
  const privateDetails = privateDetailsCache.get(item.id);
  googleCalendarButton.hidden = false;
  googleCalendarActions.hidden = false;
  googleCalendarStatus.textContent = '';
  if (isMember && !privateDetailsLoaded) {
    rows.push(['場所・メモ', privateDetailsError ? '読み込めませんでした。' : '読み込み中…']);
  } else if (isMember && privateDetailsLoaded) {
    if (privateDetails?.location) rows.push(['場所', privateDetails.location]);
    if (privateDetails?.memo) rows.push(['メモ', privateDetails.memo]);
  }
  rows.forEach(([label, value]) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    appendTextWithLinks(detail, value);
    row.append(term, detail);
    content.appendChild(row);
  });
  if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
  else dialog.setAttribute('open', '');
}

async function addActiveEventToGoogleCalendar() {
  if (!activeEvent || !activeOccurrenceDate) return;
  const item = activeEvent;
  const selectedOccurrenceDate = activeOccurrenceDate;
  googleCalendarButton.disabled = true;
  googleCalendarStatus.textContent = 'Googleカレンダーへ登録しています…';
  try {
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
    provider.setCustomParameters({ login_hint: currentUser?.email || '', prompt: 'select_account' });
    const user = currentUser;
    const hasGoogleProvider = user?.providerData?.some((item) => item.providerId === 'google.com');
    const result = !user
      ? await signInWithPopup(auth, provider)
      : (hasGoogleProvider
        ? await reauthenticateWithPopup(user, provider)
        : await linkWithPopup(user, provider));
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) throw new Error('Googleカレンダーへのアクセス許可を取得できませんでした。');

    const isRecurring = item.repeat && item.repeat !== 'なし';
    const start = isRecurring
      ? localDateTimeKey(occurrenceDateTime(item.start, item.start, selectedOccurrenceDate))
      : item.start;
    const end = isRecurring
      ? localDateTimeKey(occurrenceDateTime(item.end, item.start, selectedOccurrenceDate))
      : item.end;
    const privateDetails = isMember ? privateDetailsCache.get(item.id) : null;
    const eventBody = {
      summary: item.title,
      location: privateDetails?.location || '',
      description: privateDetails?.memo || '',
      start: { dateTime: `${start}:00+09:00`, timeZone: 'Asia/Tokyo' },
      end: { dateTime: `${end}:00+09:00`, timeZone: 'Asia/Tokyo' }
    };
    const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credential.accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventBody)
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error?.message || `Google Calendar API error (${response.status})`);
    }
    googleCalendarStatus.textContent = 'Googleカレンダーに登録しました。';
  } catch (error) {
    console.error('Failed to add event to Google Calendar:', error);
    googleCalendarStatus.textContent = error.code === 'auth/popup-closed-by-user'
      ? 'Googleカレンダーの許可がキャンセルされました。'
      : `登録できませんでした。${error.message || ''}`;
  } finally {
    googleCalendarButton.disabled = false;
  }
}

function clearEventForm() {
  eventForm.reset();
  eventForm.elements.id.value = '';
  cancelButton.hidden = true;
}

function setEditorVisible() {
  eventForm.hidden = !isMember;
  adminPanel.hidden = !isAdmin;
  memberTools.hidden = !isMember;
  loginOptions.hidden = true;
  loginStatus.textContent = currentUser
    ? (adminAccessError
      ? '管理者権限を確認できませんでした。Firestoreのルールを確認してください。'
      : (privateDetailsError
        ? '場所・メモを読み込めませんでした。Firestoreのルールを確認してください。'
        : (isAdmin ? currentUser.email + ' でログイン中（管理者・メンバー）'
          : (isMember ? currentUser.email + ' でログイン中（メンバー）'
            : 'メンバー権限がありません。管理者にご確認ください。'))))
    : '';
  const loginActionLabel = currentUser ? 'ログアウト' : 'ログイン';
  loginButton.setAttribute('aria-label', loginActionLabel);
  loginButton.title = loginActionLabel;
}

function renderAdminList() {
  adminList.textContent = '';
  const admins = [
    { email: TOP_ADMIN_EMAIL, isTop: true },
    ...adminsCache
      .filter((admin) => emailKey(admin.email) !== TOP_ADMIN_EMAIL)
      .map((admin) => ({ email: admin.email, isTop: false }))
  ];
  admins.sort((a, b) => a.isTop ? -1 : a.email.localeCompare(b.email));

  admins.forEach((admin) => {
    const item = document.createElement('li');
    const canDelete = !admin.isTop && emailKey(admin.email) !== emailKey(currentUser?.email);
    if (canDelete) {
      const selectButton = document.createElement('button');
      selectButton.type = 'button';
      selectButton.className = 'admin-select-button';
      selectButton.textContent = admin.email;
      selectButton.setAttribute('aria-pressed', String(emailKey(selectedAdminEmail) === emailKey(admin.email)));
      selectButton.addEventListener('click', () => {
        selectedAdminEmail = emailKey(selectedAdminEmail) === emailKey(admin.email) ? '' : admin.email;
        renderAdminList();
      });
      item.appendChild(selectButton);
    } else {
      const email = document.createElement('span');
      email.textContent = admin.email;
      item.appendChild(email);
    }
    if (admin.isTop) {
      const label = document.createElement('span');
      label.className = 'admin-root-label';
      label.textContent = 'Top Admin（削除不可）';
      item.appendChild(label);
    } else if (emailKey(admin.email) === emailKey(currentUser?.email)) {
      const label = document.createElement('span');
      label.className = 'admin-root-label';
      label.textContent = 'ログイン中';
      item.appendChild(label);
    } else {
      if (emailKey(selectedAdminEmail) === emailKey(admin.email)) {
        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'admin-remove-button';
        removeButton.setAttribute('aria-label', admin.email + ' を管理者から削除');
        removeButton.title = admin.email + ' を削除';
        removeButton.textContent = '削除';
        removeButton.addEventListener('click', () => removeAdmin(admin.email));
        item.appendChild(removeButton);
      }
    }
    adminList.appendChild(item);
  });
}

function subscribePrivateDetails() {
  if (privateDetailsUnsubscribe || !currentUser || !isMember) return;
  privateDetailsUnsubscribe = onSnapshot(collection(db, 'calendarPrivateDetails'), (snapshot) => {
    privateDetailsCache = new Map(snapshot.docs.map((detailDoc) => [detailDoc.id, detailDoc.data()]));
    privateDetailsLoaded = true;
    render();
    if (activeEvent && document.getElementById('event-detail-dialog').open) {
      showEventDetail(activeEvent, activeOccurrenceDate);
    }
  }, (error) => {
    console.error('Failed to load private calendar details:', error);
    privateDetailsError = true;
    privateDetailsLoaded = true;
    setEditorVisible();
    if (activeEvent && document.getElementById('event-detail-dialog').open) {
      showEventDetail(activeEvent, activeOccurrenceDate);
    }
  });
}

async function removeAdmin(email) {
  if (!isAdmin || !currentUser || emailKey(email) === TOP_ADMIN_EMAIL) return;
  if (!window.confirm('管理者 ' + email + ' を削除しますか？')) return;
  adminStatus.textContent = '';
  try {
    await deleteDoc(doc(db, 'calendarAdmins', emailKey(email)));
    await saveAudit('admin-delete', { email }, null);
    adminStatus.textContent = '管理者を削除しました。';
  } catch (error) {
    console.error('Failed to remove calendar admin:', error);
    adminStatus.textContent = '管理者を削除できませんでした。Firestoreのルールを確認してください。';
  }
}

adminAddForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = emailKey(adminEmailInput.value);
  if (!isAdmin || !currentUser || !email) return;
  if (email === TOP_ADMIN_EMAIL) {
    adminStatus.textContent = 'Top Adminはすでに登録されており、変更できません。';
    return;
  }
  adminStatus.textContent = '';
  try {
    const adminRef = doc(db, 'calendarAdmins', email);
    if ((await getDoc(adminRef)).exists()) {
      adminStatus.textContent = 'このメールアドレスはすでに管理者です。';
      return;
    }
    const record = {
      email,
      addedBy: currentUser.email || '',
      addedAt: serverTimestamp()
    };
    await setDoc(adminRef, record);
    await saveAudit('admin-add', null, record);
    adminEmailInput.value = '';
    adminStatus.textContent = '管理者を追加しました。';
  } catch (error) {
    console.error('Failed to add calendar admin:', error);
    adminStatus.textContent = '管理者を追加できませんでした。Firestoreのルールを確認してください。';
  }
});

loginButton.addEventListener('click', async () => {
  if (currentUser) {
    await signOut(auth);
    return;
  }
  loginOptions.hidden = !loginOptions.hidden;
});

async function loginWith(provider, providerName) {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (error.code === 'auth/popup-blocked') {
      loginStatus.textContent = 'ポップアップがブロックされています。ブラウザ設定を確認してください。';
      try {
        await signInWithRedirect(auth, provider);
      } catch (redirectError) {
        loginStatus.textContent = providerName + 'ログインに失敗しました。（' +
          (redirectError.code || '不明なエラー') + '）';
      }
    } else if (error.code === 'auth/internal-error') {
      console.error('Firebase ' + providerName + ' login error:', error);
      var details = error.message || '';
      if (error.customData) details += ' ' + JSON.stringify(error.customData);
      loginStatus.textContent =
        providerName + 'ログインがFirebase側で拒否されました。ブラウザコンソールの詳細を確認してください。' +
        (details ? ' 詳細：' + details : '');
    } else if (error.code === 'auth/unauthorized-domain') {
      loginStatus.textContent =
        'Firebaseの承認済みドメインに「' + window.location.hostname +
        '」を追加してください。';
    } else {
      console.error('Firebase ' + providerName + ' login error:', error);
      var responseDetails = error.customData && error.customData._tokenResponse
        ? JSON.stringify(error.customData._tokenResponse)
        : '';
      loginStatus.textContent = providerName + 'ログインに失敗しました。（' +
        (error.code || '不明なエラー') + '）' +
        (error.message ? ' ' + error.message : '') +
        (responseDetails ? ' ' + responseDetails : '');
    }
  }
}

googleLoginButton.addEventListener('click', () => loginWith(googleProvider, 'Google'));
facebookLoginButton.addEventListener('click', () => loginWith(facebookProvider, 'Facebook'));

getRedirectResult(auth).catch((error) => {
  console.error('Firebase redirect login error:', error);
  if (error.code === 'auth/unauthorized-domain') {
    loginStatus.textContent = 'このドメインはFirebaseの承認済みドメインに登録されていません。';
  } else if (error.code === 'auth/internal-error') {
    loginStatus.textContent =
      'ログインプロバイダーの設定エラーです。Firebase Authenticationで該当プロバイダーを有効化し、' +
      'OAuthリダイレクト設定と承認済みドメインを確認してください。';
  } else if (error.code) {
    loginStatus.textContent = 'ログインを完了できませんでした。（' + error.code + '）';
  }
});

onAuthStateChanged(auth, async (user) => {
  if (adminUnsubscribe) {
    adminUnsubscribe();
    adminUnsubscribe = null;
  }
  if (privateDetailsUnsubscribe) {
    privateDetailsUnsubscribe();
    privateDetailsUnsubscribe = null;
  }
  if (memberAccessUnsubscribe) {
    memberAccessUnsubscribe();
    memberAccessUnsubscribe = null;
  }
  adminsCache = [];
  privateDetailsCache = new Map();
  privateDetailsLoaded = false;
  privateDetailsError = false;
  adminAccessError = false;
  currentUser = user;
  isTopAdmin = Boolean(user && emailKey(user.email) === TOP_ADMIN_EMAIL);
  isAdmin = isTopAdmin;
  isMember = false;
  if (activeEvent && document.getElementById('event-detail-dialog').open) {
    showEventDetail(activeEvent, activeOccurrenceDate);
  }
  setEditorVisible();
  render();
  if (user && !isTopAdmin && user.email) {
    try {
      const adminSnapshot = await getDoc(doc(db, 'calendarAdmins', emailKey(user.email)));
      if (auth.currentUser?.uid !== user.uid) return;
      isAdmin = adminSnapshot.exists();
    } catch (error) {
      console.error('Failed to check calendar admin access:', error);
      adminAccessError = true;
    }
  }
  if (user && user.email) {
    memberAccessUnsubscribe = onSnapshot(doc(db, 'memberAccess', emailKey(user.email)), (memberSnapshot) => {
      if (auth.currentUser?.uid !== user.uid) return;
      isMember = isAdmin || memberSnapshot.exists();
      if (isMember) {
        subscribePrivateDetails();
      } else if (privateDetailsUnsubscribe) {
        privateDetailsUnsubscribe();
        privateDetailsUnsubscribe = null;
        privateDetailsCache = new Map();
        privateDetailsLoaded = false;
      }
      setEditorVisible();
      render();
    }, (error) => {
      console.error('Failed to check member access:', error);
      if (!isAdmin) adminAccessError = true;
      setEditorVisible();
    });
  }
  if (user && isAdmin) {
    adminUnsubscribe = onSnapshot(collection(db, 'calendarAdmins'), async (snapshot) => {
      adminsCache = snapshot.docs.map((adminDoc) => ({
        email: String(adminDoc.data().email || adminDoc.id)
      }));
      if (!isTopAdmin && !adminsCache.some((admin) => emailKey(admin.email) === emailKey(currentUser?.email))) {
        isAdmin = false;
        try {
          const access = await getDoc(doc(db, 'memberAccess', emailKey(currentUser?.email)));
          isMember = access.exists();
          if (!isMember && privateDetailsUnsubscribe) {
            privateDetailsUnsubscribe();
            privateDetailsUnsubscribe = null;
            privateDetailsCache = new Map();
            privateDetailsLoaded = false;
          }
        } catch (error) {
          console.error('Failed to recheck member access:', error);
        }
        setEditorVisible();
        render();
      }
      renderAdminList();
    }, async (error) => {
      console.error('Failed to load calendar admins:', error);
      adminStatus.textContent = '管理者一覧を読み込めませんでした。Firestoreのルールを確認してください。';
      if (!isTopAdmin && currentUser?.email) {
        try {
          const currentAdmin = await getDoc(doc(db, 'calendarAdmins', emailKey(currentUser.email)));
          if (!currentAdmin.exists()) {
            isAdmin = false;
            adminUnsubscribe?.();
            adminUnsubscribe = null;
            setEditorVisible();
          }
        } catch (accessError) {
          console.error('Failed to recheck calendar admin access:', accessError);
        }
      }
    });
  }
  setEditorVisible();
  renderAdminList();
});

cancelButton.addEventListener('click', clearEventForm);

adminListToggle.addEventListener('click', () => {
  const isExpanded = adminListToggle.getAttribute('aria-expanded') === 'true';
  adminListContent.hidden = isExpanded;
  adminListToggle.setAttribute('aria-expanded', String(!isExpanded));
  const label = isExpanded ? '管理者一覧・追加・削除を表示' : '管理者一覧・追加・削除を非表示';
  adminListToggle.setAttribute('aria-label', label);
  adminListToggle.title = label;
});

async function saveAudit(action, before, after) {
  await addDoc(collection(db, 'calendarAudit'), {
    action,
    before: before || null,
    after: after || null,
    actorUid: currentUser.uid,
    actorEmail: currentUser.email || '',
    actorName: currentUser.displayName || '',
    createdAt: serverTimestamp()
  });
}

eventForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isMember || !currentUser) return;
  const formData = new FormData(eventForm);
  const titleValue = String(formData.get('title') || '').trim();
  const startValue = String(formData.get('start') || '');
  const endValue = String(formData.get('end') || '');
  const repeatValue = String(formData.get('repeat') || 'なし');
  const colorValue = String(formData.get('color') || 'blue');
  const locationValue = String(formData.get('location') || '').trim();
  const memoValue = String(formData.get('memo') || '').trim();
  const targets = formData.getAll('targets');
  if (!titleValue || !startValue || !endValue || !targets.length) {
    window.alert('タイトル、開始・終了日時、対象者をすべて入力してください。');
    return;
  }
  if (new Date(endValue) < new Date(startValue)) {
    window.alert('終了日時は開始日時より後にしてください。');
    return;
  }
  if (!EVENT_COLORS.has(colorValue)) {
    window.alert('色を選択してください。');
    return;
  }

  const id = String(formData.get('id') || '');
  if (id && !isAdmin) return;
  const record = {
    id: id || crypto.randomUUID(),
    title: titleValue,
    start: startValue,
    end: endValue,
    repeat: repeatValue,
    color: colorValue,
    targets,
    updatedAt: serverTimestamp(),
    updatedBy: isAdmin ? {
      uid: currentUser.uid,
      email: currentUser.email || '',
      name: currentUser.displayName || ''
    } : { uid: currentUser.uid }
  };
  if (!id) {
    record.createdAt = serverTimestamp();
    record.createdBy = { uid: currentUser.uid };
  }
  const privateRecord = {
    location: locationValue,
    memo: memoValue,
    updatedAt: serverTimestamp(),
    updatedBy: currentUser.uid
  };
  const eventRef = doc(db, 'calendarEvents', record.id);
  const privateDetailsRef = doc(db, 'calendarPrivateDetails', record.id);
  const before = id ? eventsCache.find((item) => item.id === id) || null : null;
  try {
    const batch = writeBatch(db);
    batch.set(eventRef, record, { merge: true });
    if (locationValue || memoValue) {
      batch.set(privateDetailsRef, privateRecord);
    } else if (isAdmin) {
      batch.delete(privateDetailsRef);
    }
    await batch.commit();
    if (isAdmin) await saveAudit(id ? 'edit' : 'create', before, record);
    clearEventForm();
  } catch (error) {
    window.alert('予定を保存できませんでした。');
  }
});

async function deleteEvent(item) {
  if (!isAdmin || !currentUser) return;
  if (!window.confirm('この予定を削除しますか？')) return;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'calendarEvents', item.id));
    batch.delete(doc(db, 'calendarPrivateDetails', item.id));
    await batch.commit();
    await saveAudit('delete', item, null);
    clearEventForm();
  } catch (error) {
    window.alert('予定を削除できませんでした。');
  }
}

async function deleteEventOccurrence(item, occurrenceDate) {
  if (!isAdmin || !currentUser || !item.repeat || item.repeat === 'なし') return;
  const existingExcludedDates = Array.isArray(item.excludedDates) ? item.excludedDates : [];
  if (existingExcludedDates.includes(occurrenceDate)) return;
  const dateLabel = new Date(occurrenceDate + 'T00:00:00').toLocaleDateString('ja-JP');
  if (!window.confirm(dateLabel + ' の回だけを削除しますか？ほかの開催回は残ります。')) return;

  occurrenceDeleteButton.disabled = true;
  const excludedDates = [...new Set([...existingExcludedDates, occurrenceDate])];
  try {
    await updateDoc(doc(db, 'calendarEvents', item.id), {
      excludedDates: arrayUnion(occurrenceDate),
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: currentUser.uid,
        email: currentUser.email || '',
        name: currentUser.displayName || ''
      }
    });
  } catch (error) {
    console.error('Failed to delete recurring event occurrence:', error);
    window.alert('この回だけ削除できませんでした。');
    return;
  } finally {
    occurrenceDeleteButton.disabled = false;
  }

  detailDialog.close();
  activeEvent = null;
  activeOccurrenceDate = null;
  try {
    await saveAudit('delete-occurrence', { id: item.id, occurrenceDate }, {
      id: item.id,
      excludedDates
    });
  } catch (error) {
    console.error('Failed to audit recurring event occurrence deletion:', error);
    window.alert('この回は削除しましたが、変更記録を保存できませんでした。');
  }
}

function renderList() {
  eventList.textContent = '';
  eventList.style.height = 'auto';
  eventList.style.maxHeight = 'none';
  eventListPrev.disabled = true;
  eventListNext.disabled = true;
  const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const lastDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0);
  const events = [];
  for (let day = new Date(firstDay); day <= lastDay; day.setDate(day.getDate() + 1)) {
    for (const item of eventsCache) {
      if (!occursOn(item, day)) continue;
      const occurrenceDate = dateKey(day);
      events.push({
        item,
        occurrenceDate,
        start: item.repeat && item.repeat !== 'なし'
          ? localDateTimeKey(occurrenceDateTime(item.start, item.start, occurrenceDate))
          : item.start,
        end: item.repeat && item.repeat !== 'なし'
          ? localDateTimeKey(occurrenceDateTime(item.end, item.start, occurrenceDate))
          : item.end
      });
    }
  }
  events.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  if (!events.length) {
    const empty = document.createElement('p');
    empty.className = 'event-empty';
    empty.textContent = 'この月の予定はありません。';
    eventList.appendChild(empty);
    return;
  }

  events.forEach(({ item, occurrenceDate, start, end }) => {
    const row = document.createElement('article');
    row.className = 'event-list-item event-list-item--' + eventColor(item);
    const time = document.createElement('time');
    time.dateTime = start;
    time.textContent = formatEventTimeRange(start, end);
    const details = document.createElement('div');
    const name = document.createElement('p');
    appendTextWithLinks(name, item.title);
    const targets = document.createElement('small');
    targets.textContent = '対象：' + ((item.targets || []).join('・') || 'なし');
    details.append(name, targets);
    if (isMember && privateDetailsLoaded) {
      const privateDetails = privateDetailsCache.get(item.id);
      const location = document.createElement('small');
      location.className = 'event-list-private';
      location.appendChild(document.createTextNode('場所：'));
      appendTextWithLinks(location, privateDetails?.location || '未設定');
      const memo = document.createElement('small');
      memo.className = 'event-list-private';
      memo.appendChild(document.createTextNode('メモ：'));
      appendTextWithLinks(memo, privateDetails?.memo || '未設定');
      details.append(location, memo);
    }
    row.append(time, details);
    row.addEventListener('click', () => showEventDetail(item, occurrenceDate));

    if (isAdmin) {
      const actions = document.createElement('div');
      actions.className = 'event-list-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = '編集';
      edit.addEventListener('click', (event) => {
        event.stopPropagation();
        eventForm.elements.title.value = item.title;
        eventForm.elements.start.value = item.start;
        eventForm.elements.end.value = item.end;
        eventForm.elements.repeat.value = item.repeat || 'なし';
        eventForm.elements.color.value = eventColor(item);
        const privateDetails = privateDetailsCache.get(item.id);
        eventForm.elements.location.value = privateDetails?.location || '';
        eventForm.elements.memo.value = privateDetails?.memo || '';
        eventForm.elements.id.value = item.id;
        Array.from(eventForm.elements.targets).forEach((checkbox) => {
          checkbox.checked = (item.targets || []).includes(checkbox.value);
        });
        cancelButton.hidden = false;
        eventForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '削除';
      remove.addEventListener('click', (event) => {
        event.stopPropagation();
        deleteEvent(item);
      });
      actions.append(edit, remove);
      row.appendChild(actions);
    }
    eventList.appendChild(row);
  });

  const rows = Array.from(eventList.querySelectorAll('.event-list-item'));
  const currentMonth = monthKey(visibleMonth);
  if (eventListMonth !== currentMonth || eventListStartIndex >= rows.length) {
    eventListMonth = currentMonth;
    const now = new Date();
    const nextIndex = events.findIndex(({ start }) => new Date(start) >= now);
    eventListStartIndex = nextIndex < 0 ? 0 : nextIndex;
  }
  eventListStartIndex = Math.min(eventListStartIndex, Math.max(0, rows.length - 1));
  const listStyle = window.getComputedStyle(eventList);
  const rowGap = parseFloat(listStyle.rowGap) || 0;
  const visibleRows = Math.min(3, rows.length);
  const visibleHeight = rows.slice(0, visibleRows)
    .reduce((height, row) => height + row.getBoundingClientRect().height, 0) + rowGap * Math.max(0, visibleRows - 1);
  eventList.style.maxHeight = 'none';
  eventList.style.height = visibleHeight + 'px';
  const updateListControls = () => {
    eventListPrev.disabled = eventListStartIndex <= 0;
    eventListNext.disabled = eventListStartIndex + 3 >= rows.length;
  };
  eventList.onscroll = () => {
    const visibleIndex = rows.findIndex((row) =>
      row.offsetTop + row.offsetHeight - rows[0].offsetTop > eventList.scrollTop + 1);
    if (visibleIndex >= 0) eventListStartIndex = visibleIndex;
    updateListControls();
  };
  const moveListByThree = (direction) => {
    const nextIndex = Math.max(0, Math.min(rows.length - 1, eventListStartIndex + direction * 3));
    eventListStartIndex = nextIndex;
    eventList.scrollTop = rows[nextIndex].offsetTop - rows[0].offsetTop;
    updateListControls();
  };
  eventListPrev.onclick = () => moveListByThree(-1);
  eventListNext.onclick = () => moveListByThree(1);
  if (rows.length) eventList.scrollTop = rows[eventListStartIndex].offsetTop - rows[0].offsetTop;
  updateListControls();
}

function renderCalendar() {
  titles.forEach((title) => { title.textContent = visibleMonth.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long' }); });
  grid.textContent = '';
  const first = new Date(visibleMonth);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  const today = dateKey(new Date());

  for (let i = 0; i < 42; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const day = document.createElement('button');
    day.type = 'button';
    day.className = 'calendar-day';
    day.setAttribute('role', 'gridcell');
    if (date.getMonth() !== visibleMonth.getMonth()) day.classList.add('is-outside');
    if (dateKey(date) === today) day.classList.add('is-today');
    const number = document.createElement('span');
    number.className = 'calendar-day-number';
    number.textContent = String(date.getDate());
    day.appendChild(number);

    const dayEvents = eventsCache
      .filter((item) => occursOn(item, date))
      .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    dayEvents.slice(0, 3).forEach((item) => {
      const label = document.createElement('span');
      label.className = 'calendar-event calendar-event--' + eventColor(item);
      const eventTitle = document.createElement('span');
      eventTitle.className = 'calendar-event__title';
      eventTitle.textContent = item.title;
      const eventTime = document.createElement('span');
      eventTime.className = 'calendar-event__time';
      eventTime.textContent = formatStartTime(item.start);
      label.append(eventTitle, eventTime);
      label.title = item.title + '\n開始：' + formatDateTime(item.start) +
        '\n終了：' + formatDateTime(item.end) +
        '\n対象：' + (item.targets || []).join('・');
      label.addEventListener('click', (event) => {
        event.stopPropagation();
        showEventDetail(item, dateKey(date));
      });
      day.appendChild(label);
    });
    if (dayEvents.length > 3) {
      const more = document.createElement('span');
      more.className = 'calendar-event';
      more.textContent = 'ほか' + (dayEvents.length - 3) + '件';
      day.appendChild(more);
    }

    day.addEventListener('click', () => {
      if (date.getMonth() !== visibleMonth.getMonth()) {
        visibleMonth = new Date(date.getFullYear(), date.getMonth(), 1);
        render();
      }
      if (isMember) {
        eventForm.elements.start.value = dateKey(date) + 'T09:00';
        eventForm.elements.end.value = dateKey(date) + 'T10:00';
        eventForm.elements.title.focus();
      }
    });
    grid.appendChild(day);
  }
}

function render() {
  renderCalendar();
  renderList();
}

document.querySelectorAll('[data-month-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const action = button.dataset.monthAction;
    if (action === 'prev') visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
    if (action === 'next') visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
    if (action === 'today') {
      visibleMonth = new Date();
      visibleMonth.setDate(1);
      visibleMonth.setHours(0, 0, 0, 0);
    }
    render();
  });
});

const detailDialog = document.getElementById('event-detail-dialog');
document.getElementById('event-detail-close').addEventListener('click', () => detailDialog.close());
googleCalendarButton.addEventListener('click', addActiveEventToGoogleCalendar);
occurrenceDeleteButton.addEventListener('click', () => {
  if (activeEvent && activeOccurrenceDate) {
    deleteEventOccurrence(activeEvent, activeOccurrenceDate);
  }
});
detailDialog.addEventListener('click', (event) => {
  if (event.target === detailDialog) detailDialog.close();
});

onSnapshot(collection(db, 'calendarEvents'), (snapshot) => {
  eventsCache = snapshot.docs.map((snapshotDoc) => ({ id: snapshotDoc.id, ...snapshotDoc.data() }));
  render();
}, (error) => {
  loginStatus.textContent = '予定を読み込めませんでした。Firestoreの設定を確認してください。';
});

setEditorVisible();
render();
