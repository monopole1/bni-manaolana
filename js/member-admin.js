import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const app = initializeApp({
  apiKey: 'AIzaSyDqVXBRQ0DCcoMN-GX-TvDvGOfODmhY6HQ',
  authDomain: 'manaolana-e271b.firebaseapp.com',
  projectId: 'manaolana-e271b',
  storageBucket: 'manaolana-e271b.firebasestorage.app',
  messagingSenderId: '608069404042',
  appId: '1:608069404042:web:3aa47231db701716233473'
});
const auth = getAuth(app);
const db = getFirestore(app);
const TOP_ADMIN_EMAIL = 'elrise.corp@gmail.com';
const status = document.getElementById('member-admin-status');
const feedback = document.getElementById('member-admin-feedback');
const content = document.getElementById('member-admin-content');
const login = document.getElementById('member-admin-login');
const form = document.getElementById('member-access-form');
const memberSelect = form.elements.memberId;
const list = document.getElementById('member-access-list');
let currentUser = null;
let isAdmin = false;
let adminEmails = new Set();
let members = [];

const emailKey = (email) => String(email || '').trim().toLowerCase();

async function loadMembers() {
  const snapshot = await getDocs(collection(db, 'chapterMembers'));
  members = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
    .filter((member) => member.visible !== false && Number.isInteger(member.order) && member.order > 0)
    .sort((a, b) => a.order - b.order || String(a.name || '').localeCompare(String(b.name || ''), 'ja'));
  memberSelect.replaceChildren(new Option('選択してください', ''));
  members.forEach((member) => memberSelect.add(new Option(member.name || member.id, member.id)));
}

async function renderAccessList() {
  const [accessSnapshot, adminsSnapshot] = await Promise.all([
    getDocs(collection(db, 'memberAccess')),
    getDocs(collection(db, 'calendarAdmins'))
  ]);
  adminEmails = new Set(adminsSnapshot.docs.map((item) => emailKey(item.data().email || item.id)));
  adminEmails.add(TOP_ADMIN_EMAIL);
  const existingAccess = accessSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  list.replaceChildren();
  existingAccess
    .sort((a, b) => String(a.email || a.id).localeCompare(String(b.email || b.id)))
    .forEach((access) => {
      const row = document.createElement('li');
      const text = document.createElement('span');
      const member = members.find((entry) => entry.id === access.memberId);
      text.textContent = (access.email || access.id) + ' — ' + (member?.name || 'サイトメンバー未設定');
      row.appendChild(text);
      if (!adminEmails.has(emailKey(access.email || access.id))) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '権限を削除';
        remove.addEventListener('click', async () => {
          if (!window.confirm((access.email || access.id) + ' のメンバー権限を削除しますか？')) return;
          try {
            await deleteDoc(doc(db, 'memberAccess', access.id));
            feedback.textContent = 'メンバー権限を削除しました。';
            await renderAccessList();
          } catch (error) {
            console.error('Failed to remove member access:', error);
            feedback.textContent = '削除できませんでした。Firestoreルールを確認してください。';
          }
        });
        row.appendChild(remove);
      }
      list.appendChild(row);
    });
  if (!list.children.length) {
    const empty = document.createElement('li');
    empty.textContent = 'メンバー権限の登録はありません。';
    list.appendChild(empty);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin || !currentUser) return;
  const email = emailKey(form.elements.email.value);
  const memberId = String(memberSelect.value || '');
  if (!email || !memberId) return;
  try {
    const alreadyAssigned = (await getDocs(collection(db, 'memberAccess'))).docs
      .some((item) => item.id !== email && item.data().memberId === memberId);
    if (alreadyAssigned) {
      feedback.textContent = 'このサイトメンバーはすでに別のメールアドレスに紐づいています。';
      return;
    }
    await setDoc(doc(db, 'memberAccess', email), {
      email,
      memberId,
      addedBy: currentUser.email || '',
      addedAt: serverTimestamp()
    });
    form.reset();
    feedback.textContent = 'メンバー権限を付与しました。';
    await renderAccessList();
  } catch (error) {
    console.error('Failed to grant member access:', error);
    feedback.textContent = '登録できませんでした。Firestoreルールを確認してください。';
  }
});

async function loginWith(provider) {
  try { await signInWithPopup(auth, provider); }
  catch (error) { console.error('Member admin login failed:', error); status.textContent = 'ログインできませんでした（' + (error.code || '不明なエラー') + '）。'; }
}
document.getElementById('member-admin-google').addEventListener('click', () => loginWith(new GoogleAuthProvider()));
document.getElementById('member-admin-facebook').addEventListener('click', () => loginWith(new FacebookAuthProvider()));

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  isAdmin = false;
  content.hidden = true;
  login.hidden = Boolean(user);
  if (!user) { status.textContent = 'ログインしてください。'; return; }
  try {
    const email = emailKey(user.email);
    const adminSnapshot = email === TOP_ADMIN_EMAIL ? null : await getDoc(doc(db, 'calendarAdmins', email));
    isAdmin = email === TOP_ADMIN_EMAIL || Boolean(adminSnapshot?.exists());
    if (auth.currentUser?.uid !== user.uid) return;
    if (!isAdmin) {
      status.textContent = 'この画面は管理者専用です。';
      const logout = document.createElement('button');
      logout.textContent = 'ログアウト';
      logout.addEventListener('click', () => signOut(auth));
      status.append(' ', logout);
      return;
    }
    await loadMembers();
    await renderAccessList();
    content.hidden = false;
    status.textContent = user.email + ' でログイン中';
  } catch (error) {
    console.error('Failed to initialize member access admin:', error);
    status.textContent = '管理者情報を確認できませんでした。Firestoreルールを確認してください。';
  }
});
