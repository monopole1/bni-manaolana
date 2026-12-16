import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, getDoc, updateDoc, collection, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { parsePalmsFile } from './member-traffic.js';

const app = initializeApp({ apiKey:'AIzaSyDqVXBRQ0DCcoMN-GX-TvDvGOfODmhYH6Q', authDomain:'manaolana-e271b.firebaseapp.com', projectId:'manaolana-e271b', storageBucket:'manaolana-e271b.firebasestorage.app', messagingSenderId:'608069404042', appId:'1:608069404042:web:3aa47231db701716233473' });
const auth = getAuth(app);
const db = getFirestore(app);
const status = document.getElementById('mypage-status');
const login = document.getElementById('mypage-login');
const content = document.getElementById('mypage-content');
const profileForm = document.getElementById('profile-form');
const profileFeedback = document.getElementById('profile-feedback');
const palmsForm = document.getElementById('palms-form');
const palmsFeedback = document.getElementById('palms-feedback');
let currentUser = null;
let memberId = '';

const emailKey = (email) => String(email || '').trim().toLowerCase();
const normalizeName = (name) => String(name || '').replace(/[\s　]/g, '').toLowerCase();

async function loginWith(provider) {
  try { await signInWithPopup(auth, provider); }
  catch (error) { console.error('My page login failed:', error); status.textContent = 'ログインできませんでした（' + (error.code || '不明なエラー') + '）。'; }
}
document.getElementById('mypage-google').addEventListener('click', () => loginWith(new GoogleAuthProvider()));
document.getElementById('mypage-facebook').addEventListener('click', () => loginWith(new FacebookAuthProvider()));

profileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!currentUser || !memberId) return;
  const form = new FormData(profileForm);
  const url = String(form.get('url') || '').trim();
  const record = {
    name: String(form.get('name') || '').trim(),
    kana: String(form.get('kana') || '').trim(),
    company: String(form.get('company') || '').trim(),
    url: url && !/^https?:\/\//i.test(url) ? 'https://' + url : url,
    text: String(form.get('text') || '').trim(),
    contact: String(form.get('contact') || '').trim(),
    updatedAt: serverTimestamp(),
    updatedBy: currentUser.email || ''
  };
  profileFeedback.textContent = '';
  try {
    await updateDoc(doc(db, 'chapterMembers', memberId), record);
    profileFeedback.textContent = 'プロフィールを保存しました。';
  } catch (error) {
    console.error('Failed to update member profile:', error);
    profileFeedback.textContent = 'プロフィールを保存できませんでした。Firestoreルールを確認してください。';
  }
});

palmsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!currentUser || !memberId) return;
  const file = palmsForm.elements.file.files?.[0];
  if (!file) return;
  const submit = palmsForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  palmsFeedback.textContent = 'PALMSデータを読み込んでいます…';
  try {
    const linkedMember = await getDoc(doc(db, 'chapterMembers', memberId));
    if (!linkedMember.exists()) throw new Error('権限に紐づくサイトメンバー情報が見つかりません。管理者にご確認ください。');
    const result = await parsePalmsFile(file);
    if (!result.memberName) throw new Error('PALMSファイル内でメンバー名を確認できませんでした。');
    if (normalizeName(result.memberName) !== normalizeName(linkedMember.data().name)) {
      throw new Error('PALMSファイルのメンバー名と、ログインアカウントに紐づくサイトプロフィールが一致しません。管理者にご確認ください。');
    }
    for (const report of result.reports) {
      const reportId = currentUser.uid + '_' + report.month;
      await setDoc(doc(collection(db, 'memberTrafficLights'), reportId), {
        ...report,
        ownerUid: currentUser.uid,
        email: currentUser.email || '',
        displayName: linkedMember.data().name || currentUser.displayName || '',
        sourceFileName: file.name,
        importedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    palmsFeedback.textContent = result.reports.length + 'か月分の集計を保存しました。トラフィックライトページで確認できます。';
    palmsForm.reset();
  } catch (error) {
    console.error('Failed to import PALMS report:', error);
    palmsFeedback.textContent = error.message || 'PALMSファイルを取り込めませんでした。';
  } finally {
    submit.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  memberId = '';
  content.hidden = true;
  login.hidden = Boolean(user);
  if (!user) { status.textContent = 'ログインしてください。'; return; }
  try {
    const email = emailKey(user.email);
    const [access, admin] = await Promise.all([
      getDoc(doc(db, 'memberAccess', email)),
      getDoc(doc(db, 'calendarAdmins', email))
    ]);
    const allowed = access.exists() || admin.exists() || email === 'elrise.corp@gmail.com';
    if (auth.currentUser?.uid !== user.uid) return;
    if (!allowed) { status.textContent = 'メンバー権限がありません。管理者にご確認ください。'; return; }
    if (!access.exists()) {
      status.textContent = 'プロフィールを利用するには、管理者がこのアカウントにサイトメンバーを紐づける必要があります。';
      return;
    }
    memberId = String(access.data().memberId || '');
    const memberSnapshot = await getDoc(doc(db, 'chapterMembers', memberId));
    if (!memberSnapshot.exists()) throw new Error('サイトメンバー情報を読み込めません。管理者にご確認ください。');
    const member = memberSnapshot.data();
    ['name','kana','company','url','text','contact'].forEach((key) => { profileForm.elements[key].value = member[key] || ''; });
    status.textContent = user.email + ' のマイページ';
    const logout = document.createElement('button');
    logout.type = 'button';
    logout.textContent = 'ログアウト';
    logout.addEventListener('click', () => signOut(auth));
    status.append(' ', logout);
    content.hidden = false;
  } catch (error) {
    console.error('Failed to load member page:', error);
    status.textContent = error.message || 'マイページを読み込めませんでした。Firestoreルールを確認してください。';
  }
});
