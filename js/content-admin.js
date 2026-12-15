import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, signOut, onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, onSnapshot, setDoc,
  writeBatch, runTransaction, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { defaultPeople, defaultRoles, defaultSupporters, chapterCategories, roleGroups } from './chapter-data.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDqVXBRQ0DCcoMN-GX-TvDvGOfODmhYH6Q',
  authDomain: 'manaolana-e271b.firebaseapp.com',
  projectId: 'manaolana-e271b',
  storageBucket: 'manaolana-e271b.firebasestorage.app',
  messagingSenderId: '608069404042',
  appId: '1:608069404042:web:3aa47231db701716233473',
  measurementId: 'G-QNJXJ8PG9K'
};
const TOP_ADMIN_EMAIL = 'elrise.corp@gmail.com';
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
const facebookProvider = new FacebookAuthProvider();

const loginActions = document.getElementById('content-login-actions');
const authenticated = document.getElementById('content-authenticated');
const userEmail = document.getElementById('content-user-email');
const status = document.getElementById('content-admin-status');
const toolsPanel = document.getElementById('content-admin-tools');
const importSection = document.getElementById('content-import');
const importButton = document.getElementById('content-import-defaults');
const memberForm = document.getElementById('member-editor-form');
const roleForm = document.getElementById('role-editor-form');
const supporterForm = document.getElementById('supporter-editor-form');
const memberList = document.getElementById('member-record-list');
const roleList = document.getElementById('role-record-list');
const supporterList = document.getElementById('supporter-record-list');
const memberStatus = document.getElementById('member-status');
const roleStatus = document.getElementById('role-status');
const supporterStatus = document.getElementById('supporter-status');
const memberSave = document.getElementById('member-save');
const roleSave = document.getElementById('role-save');
const supporterSave = document.getElementById('supporter-save');
const memberCancel = document.getElementById('member-cancel');
const roleCancel = document.getElementById('role-cancel');
const supporterCancel = document.getElementById('supporter-cancel');
const memberAdd = document.getElementById('member-add');
const roleAdd = document.getElementById('role-add');
const supporterAdd = document.getElementById('supporter-add');
const supporterImportSection = document.getElementById('supporter-import');
const supporterImportButton = document.getElementById('supporter-import-defaults');
const categorySelect = document.getElementById('member-category');
const groupSelect = document.getElementById('role-group');
const roleMemberSelect = document.getElementById('role-member');
const memberRecords = new Map();
const roleRecords = new Map();
const supporterRecords = new Map();
const unsubscribe = [];
let currentUser = null;
let isAdmin = false;

chapterCategories.forEach((category) => categorySelect.add(new Option(category.label, category.id)));
roleGroups.forEach((group) => groupSelect.add(new Option(group.label, group.id)));

function setStatus(element, message) {
  element.textContent = message;
}

function emailKey(email) {
  return String(email || '').trim().toLowerCase();
}

function clearSubscriptions() {
  unsubscribe.splice(0).forEach((stop) => stop());
  memberRecords.clear();
  roleRecords.clear();
  supporterRecords.clear();
}

function snapshotData(snapshot, map) {
  map.clear();
  snapshot.docs.forEach((entry) => map.set(entry.id, { id: entry.id, ...entry.data() }));
}

function appendAction(item, label, action, isDelete) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', action);
  if (isDelete) button.setAttribute('aria-label', label);
  return button;
}

function renderMemberRecords() {
  memberList.replaceChildren();
  const records = Array.from(memberRecords.values()).sort((a, b) =>
    Number(a.visible === false) - Number(b.visible === false) ||
    chapterCategories.findIndex((entry) => entry.id === a.categoryId) - chapterCategories.findIndex((entry) => entry.id === b.categoryId) ||
    Number(a.order || 0) - Number(b.order || 0) || String(a.name).localeCompare(String(b.name), 'ja')
  );
  roleMemberSelect.replaceChildren(new Option('メンバーを選択', ''));
  records.forEach((member) => roleMemberSelect.add(new Option(
    member.name + (member.visible === false ? '（休止中）' : ''), member.id
  )));
  records.forEach((member) => {
    const item = document.createElement('li');
    if (member.visible === false) item.classList.add('content-record-list__item--inactive');
    const details = document.createElement('div');
    const name = document.createElement('span');
    name.className = 'content-record-name';
    name.textContent = member.name + (member.visible === false ? '（休止中）' : '');
    const category = chapterCategories.find((entry) => entry.id === member.categoryId);
    const meta = document.createElement('span');
    meta.className = 'content-record-meta';
    meta.textContent = (category ? category.label + ' · ' : '') + (member.company || '');
    details.append(name, meta);
    const actions = document.createElement('div');
    actions.className = 'content-record-actions';
    actions.append(
      appendAction(item, '編集', () => editMember(member)),
      appendAction(item, member.visible === false ? '再開' : '休止・退会', () => toggleMemberVisibility(member), true)
    );
    item.append(details, actions);
    memberList.appendChild(item);
  });
  renderRoleRecords();
}

function renderRoleRecords() {
  roleList.replaceChildren();
  const records = Array.from(roleRecords.values()).sort((a, b) =>
    Number(a.visible === false) - Number(b.visible === false) ||
    roleGroups.findIndex((entry) => entry.id === a.group) - roleGroups.findIndex((entry) => entry.id === b.group) ||
    Number(a.order || 0) - Number(b.order || 0)
  );
  records.forEach((role) => {
    const item = document.createElement('li');
    if (role.visible === false) item.classList.add('content-record-list__item--inactive');
    const details = document.createElement('div');
    const name = document.createElement('span');
    name.className = 'content-record-name';
    name.textContent = role.title + (role.visible === false ? '（休止中）' : '');
    const group = roleGroups.find((entry) => entry.id === role.group);
    const member = memberRecords.get(role.memberId);
    const meta = document.createElement('span');
    meta.className = 'content-record-meta';
    meta.textContent = (group ? group.label + ' · ' : '') + (member ? member.name : '未登録メンバー');
    details.append(name, meta);
    const actions = document.createElement('div');
    actions.className = 'content-record-actions';
    actions.append(
      appendAction(item, '編集', () => editRole(role)),
      appendAction(item, role.visible === false ? '再開' : '休止・退会', () => toggleRoleVisibility(role), true)
    );
    item.append(details, actions);
    roleList.appendChild(item);
  });
}

function renderSupporterRecords() {
  supporterList.replaceChildren();
  const records = Array.from(supporterRecords.values()).sort((a, b) =>
    Number(a.visible === false) - Number(b.visible === false) ||
    Number(a.order || 0) - Number(b.order || 0) || String(a.name).localeCompare(String(b.name), 'ja')
  );
  records.forEach((supporter) => {
    const item = document.createElement('li');
    if (supporter.visible === false) item.classList.add('content-record-list__item--inactive');
    const details = document.createElement('div');
    const name = document.createElement('span');
    name.className = 'content-record-name';
    name.textContent = supporter.name + (supporter.visible === false ? '（休止中）' : '');
    const meta = document.createElement('span');
    meta.className = 'content-record-meta';
    meta.textContent = [supporter.chapter, supporter.title, supporter.company].filter(Boolean).join(' · ');
    details.append(name, meta);
    const actions = document.createElement('div');
    actions.className = 'content-record-actions';
    actions.append(
      appendAction(item, '編集', () => editSupporter(supporter)),
      appendAction(item, supporter.visible === false ? '再開' : '休止・退会', () => toggleSupporterVisibility(supporter), true)
    );
    item.append(details, actions);
    supporterList.appendChild(item);
  });
}

function editMember(member) {
  memberForm.hidden = false;
  memberForm.elements.id.value = member.id;
  ['name', 'kana', 'company', 'category', 'categoryId', 'url', 'text', 'contact', 'order'].forEach((key) => {
    memberForm.elements[key].value = member[key] ?? (key === 'order' ? 0 : '');
  });
  memberForm.elements.photoUrl.value = member.photo || '';
  memberForm.elements.photoFile.value = '';
  memberSave.textContent = '変更を保存';
  memberCancel.hidden = false;
  memberForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function editRole(role) {
  roleForm.hidden = false;
  roleForm.elements.id.value = role.id;
  ['group', 'title', 'memberId', 'order'].forEach((key) => {
    roleForm.elements[key].value = role[key] ?? (key === 'order' ? 0 : '');
  });
  roleSave.textContent = '変更を保存';
  roleCancel.hidden = false;
  roleForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function editSupporter(supporter) {
  supporterForm.hidden = false;
  supporterForm.elements.id.value = supporter.id;
  ['name', 'kana', 'chapter', 'title', 'company', 'category', 'url', 'text', 'contact', 'order'].forEach((key) => {
    supporterForm.elements[key].value = supporter[key] ?? (key === 'order' ? 0 : '');
  });
  supporterForm.elements.photoUrl.value = supporter.photo || '';
  supporterForm.elements.photoFile.value = '';
  supporterSave.textContent = '変更を保存';
  supporterCancel.hidden = false;
  supporterForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetMemberForm() {
  memberForm.reset();
  memberForm.hidden = true;
  memberForm.elements.id.value = '';
  memberSave.textContent = 'メンバーを追加';
  memberCancel.hidden = true;
}

function resetRoleForm() {
  roleForm.reset();
  roleForm.hidden = true;
  roleForm.elements.id.value = '';
  roleSave.textContent = '役職を追加';
  roleCancel.hidden = true;
}

function resetSupporterForm() {
  supporterForm.reset();
  supporterForm.hidden = true;
  supporterForm.elements.id.value = '';
  supporterSave.textContent = 'サポーターを追加';
  supporterCancel.hidden = true;
}

function createAudit(batch, action, before, after) {
  const auditSnapshot = (value) => {
    if (!value) return null;
    const { createdAt, updatedAt, ...data } = value;
    return data;
  };
  const auditRef = doc(collection(db, 'calendarAudit'));
  batch.set(auditRef, {
    action,
    before: auditSnapshot(before),
    after: auditSnapshot(after),
    actorUid: currentUser.uid,
    actorEmail: currentUser.email || '',
    actorName: currentUser.displayName || '',
    createdAt: serverTimestamp()
  });
}

async function toggleMemberVisibility(member) {
  const isActive = member.visible !== false;
  const action = isActive ? '休止・退会' : '再開';
  if (!window.confirm('メンバー「' + member.name + '」を' + action + 'しますか？' +
    (isActive ? 'データは保持され、サイト上では非表示になります。' : 'サイト上に再表示されます。'))) return;
  try {
    const batch = writeBatch(db);
    const { id, ...memberData } = member;
    const updated = { ...memberData, visible: !isActive, updatedAt: serverTimestamp(), updatedBy: currentUser.email || '' };
    batch.set(doc(db, 'chapterMembers', member.id), updated);
    createAudit(batch, isActive ? 'chapter-member-deactivate' : 'chapter-member-reactivate', member, { ...updated, id });
    await batch.commit();
    setStatus(memberStatus, isActive ? 'メンバーを休止・退会扱いにし、サイト上で非表示にしました。' : 'メンバーを再開し、サイトに表示しました。');
  } catch (error) {
    console.error('Failed to change chapter member visibility:', error);
    setStatus(memberStatus, 'メンバーの表示状態を変更できませんでした。Firestoreのルールを確認してください。');
  }
}

async function toggleRoleVisibility(role) {
  const isActive = role.visible !== false;
  const action = isActive ? '休止・退会' : '再開';
  if (!window.confirm('役職「' + role.title + '」を' + action + 'しますか？' +
    (isActive ? 'データは保持され、サイト上では非表示になります。' : 'サイト上に再表示されます。'))) return;
  try {
    const batch = writeBatch(db);
    const { id, ...roleData } = role;
    const updated = { ...roleData, visible: !isActive, updatedAt: serverTimestamp(), updatedBy: currentUser.email || '' };
    batch.set(doc(db, 'chapterOfficers', role.id), updated);
    createAudit(batch, isActive ? 'chapter-role-deactivate' : 'chapter-role-reactivate', role, { ...updated, id });
    await batch.commit();
    setStatus(roleStatus, isActive ? '役職を休止・退会扱いにし、サイト上で非表示にしました。' : '役職を再開し、サイトに表示しました。');
  } catch (error) {
    console.error('Failed to change chapter role visibility:', error);
    setStatus(roleStatus, '役職の表示状態を変更できませんでした。Firestoreのルールを確認してください。');
  }
}

async function toggleSupporterVisibility(supporter) {
  const isActive = supporter.visible !== false;
  const action = isActive ? '休止・退会' : '再開';
  if (!window.confirm('チャプターサポーター「' + supporter.name + '」を' + action + 'しますか？' +
    (isActive ? 'データは保持され、サイト上では非表示になります。' : 'サイト上に再表示されます。'))) return;
  try {
    const batch = writeBatch(db);
    const { id, ...supporterData } = supporter;
    const updated = { ...supporterData, visible: !isActive, updatedAt: serverTimestamp(), updatedBy: currentUser.email || '' };
    batch.set(doc(db, 'chapterSupporters', supporter.id), updated);
    createAudit(batch, isActive ? 'chapter-supporter-deactivate' : 'chapter-supporter-reactivate', supporter, { ...updated, id });
    await batch.commit();
    setStatus(supporterStatus, isActive ? 'サポーターを休止・退会扱いにし、サイト上で非表示にしました。' : 'サポーターを再開し、サイトに表示しました。');
  } catch (error) {
    console.error('Failed to change chapter supporter visibility:', error);
    setStatus(supporterStatus, 'サポーターの表示状態を変更できませんでした。Firestoreのルールを確認してください。');
  }
}

async function emailMemberPhotoToTopAdmin(file, memberName, memberCompany) {
  if (!file) return '';
  if (!currentUser) throw new Error('ログイン状態を確認できません。再度ログインしてください。');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('写真はJPEG・PNG・WebP形式で、5MB以内にしてください。');
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.(?:jpe?g|png|webp)$/i.test(file.name)) {
    throw new Error('ファイル名は英数字・ハイフン・アンダースコアで付け、拡張子をjpg、jpeg、png、webpのいずれかにしてください。');
  }
  const fileData = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('写真ファイルを読み込めませんでした。'));
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.readAsDataURL(file);
  });
  const idToken = await currentUser.getIdToken();
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, '0')).join('');
  await new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      const form = document.createElement('form');
      const frameName = 'member-photo-email-' + nonce;
      const timeout = window.setTimeout(() => finish(new Error('写真メールの送信がタイムアウトしました。')), 60000);
      frame.name = frameName;
      frame.title = '写真送信結果';
      frame.style.display = 'none';
      form.method = 'POST';
      form.action = 'https://script.google.com/macros/s/AKfycbyVyhKm0G616hhd1b1mvXszEm0KLyIWjOdyafRWwL_TdY2LAUICd4xpuMq9wa1pZB0S/exec';
      form.target = frameName;
      form.enctype = 'application/x-www-form-urlencoded';
      form.style.display = 'none';
      [['action', 'member_photo'], ['nonce', nonce], ['idToken', idToken], ['filename', file.name], ['mimeType', file.type],
        ['memberName', memberName], ['memberCompany', memberCompany], ['fileData', fileData]]
        .forEach(([name, value]) => {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = name;
          input.value = value;
          form.appendChild(input);
        });
      function finish(error, result) {
        window.clearTimeout(timeout);
        window.removeEventListener('message', handleMessage);
        frame.remove();
        form.remove();
        if (error) reject(error);
        else resolve(result);
      }
      function handleMessage(event) {
        if ((event.origin !== 'https://script.google.com' && !event.origin.endsWith('.googleusercontent.com')) ||
            !event.data || event.data.type !== 'bni-member-photo-email-response' || event.data.nonce !== nonce) return;
        if (!event.data.success) {
          const messages = {
            admin_authentication_failed: '管理者の確認に失敗しました。再ログインしてからお試しください。',
            photo_email_failed: 'Top Adminへの写真メールを送信できませんでした。Apps Scriptのメール権限を確認してください。',
            invalid_photo: '写真を送信できませんでした。ファイル名・形式・サイズを確認してください。'
          };
          finish(new Error(messages[event.data.errorCode] || '写真メールを送信できませんでした。'));
          return;
        }
        finish(null, true);
      }
      window.addEventListener('message', handleMessage);
      document.body.append(frame, form);
      form.submit();
  });
  return file.name;
}

memberForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin || !currentUser) return;
  setStatus(memberStatus, '保存しています…');
  memberSave.disabled = true;
  try {
    const formData = new FormData(memberForm);
    const existingId = String(formData.get('id') || '');
    const id = existingId || doc(collection(db, 'chapterMembers')).id;
    const existing = memberRecords.get(id);
    const file = memberForm.elements.photoFile.files[0];
    const url = String(formData.get('url') || '').trim();
    const photoInput = String(formData.get('photoUrl') || '').trim();
    if (url && !/^https?:\/\//i.test(url)) throw new Error('ホームページURLは http:// または https:// で入力してください。');
    if (photoInput && !/^https?:\/\//i.test(photoInput) && !/^(?:images\/)?[a-z0-9._-]+\.(?:png|jpe?g|webp)$/i.test(photoInput)) {
      throw new Error('写真は http(s) のURL、または画像ファイル名で入力してください。');
    }
    const name = String(formData.get('name') || '').trim();
    const company = String(formData.get('company') || '').trim();
    const categoryId = String(formData.get('categoryId') || '');
    if (!name || !company || !chapterCategories.some((entry) => entry.id === categoryId)) {
      throw new Error('氏名、会社名、掲載カテゴリーを入力してください。');
    }
    if (file) {
      setStatus(memberStatus, '写真をTop Adminへ送信しています…');
    }
    const uploadedPhoto = await emailMemberPhotoToTopAdmin(file, name, company);
    const record = {
      name,
      kana: String(formData.get('kana') || '').trim(),
      company,
      category: String(formData.get('category') || '').trim(),
      categoryId,
      url,
      text: String(formData.get('text') || '').trim(),
      contact: String(formData.get('contact') || '').trim(),
      photo: uploadedPhoto || photoInput || (existing && existing.photo) || '',
      order: Number(formData.get('order') || 0),
      visible: existing ? existing.visible !== false : true,
      createdAt: existing && existing.createdAt ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.email || ''
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'chapterMembers', id), record);
    createAudit(batch, existing ? 'chapter-member-update' : 'chapter-member-create', existing, { id, ...record });
    await batch.commit();
    resetMemberForm();
    setStatus(memberStatus, uploadedPhoto
      ? '写真をTop Adminへメール送信し、メンバー情報に「' + uploadedPhoto + '」を登録しました。GitHubのimages/へ同じファイル名でアップロードすると写真が表示されます。'
      : 'メンバー情報を保存しました。サイトに反映されています。');
  } catch (error) {
    console.error('Failed to save chapter member:', error);
    setStatus(memberStatus, error.message || 'メンバー情報を保存できませんでした。Firestoreのルールを確認してください。');
  } finally {
    memberSave.disabled = false;
  }
});

roleForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin || !currentUser) return;
  setStatus(roleStatus, '保存しています…');
  roleSave.disabled = true;
  try {
    const formData = new FormData(roleForm);
    const existingId = String(formData.get('id') || '');
    const id = existingId || doc(collection(db, 'chapterOfficers')).id;
    const existing = roleRecords.get(id);
    const record = {
      group: String(formData.get('group') || ''),
      title: String(formData.get('title') || '').trim(),
      memberId: String(formData.get('memberId') || ''),
      order: Number(formData.get('order') || 0),
      visible: existing ? existing.visible !== false : true,
      createdAt: existing && existing.createdAt ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.email || ''
    };
    if (!roleGroups.some((entry) => entry.id === record.group) || !memberRecords.has(record.memberId) || !record.title) {
      throw new Error('チーム、役職名、メンバーを選択してください。');
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'chapterOfficers', id), record);
    createAudit(batch, existing ? 'chapter-role-update' : 'chapter-role-create', existing, { id, ...record });
    await batch.commit();
    resetRoleForm();
    setStatus(roleStatus, '役職情報を保存しました。サイトに反映されています。');
  } catch (error) {
    console.error('Failed to save chapter role:', error);
    setStatus(roleStatus, error.message || '役職情報を保存できませんでした。Firestoreのルールを確認してください。');
  } finally {
    roleSave.disabled = false;
  }
});

supporterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin || !currentUser) return;
  setStatus(supporterStatus, '保存しています…');
  supporterSave.disabled = true;
  try {
    const formData = new FormData(supporterForm);
    const existingId = String(formData.get('id') || '');
    const id = existingId || doc(collection(db, 'chapterSupporters')).id;
    const existing = supporterRecords.get(id);
    const file = supporterForm.elements.photoFile.files[0];
    const url = String(formData.get('url') || '').trim();
    const photoInput = String(formData.get('photoUrl') || '').trim();
    if (url && !/^https?:\/\//i.test(url)) throw new Error('ホームページURLは http:// または https:// で入力してください。');
    if (photoInput && !/^https?:\/\//i.test(photoInput) && !/^(?:images\/)?[a-z0-9._-]+\.(?:png|jpe?g|webp)$/i.test(photoInput)) {
      throw new Error('写真は http(s) のURL、または画像ファイル名で入力してください。');
    }
    const name = String(formData.get('name') || '').trim();
    const company = String(formData.get('company') || '').trim();
    const chapter = String(formData.get('chapter') || '').trim();
    const title = String(formData.get('title') || '').trim();
    if (!name || !company || !chapter || !title) throw new Error('氏名、チャプター名、役職名、会社名を入力してください。');
    if (file) setStatus(supporterStatus, '写真をTop Adminへ送信しています…');
    const uploadedPhoto = await emailMemberPhotoToTopAdmin(file, name, company);
    const record = {
      name,
      kana: String(formData.get('kana') || '').trim(),
      chapter,
      title,
      company,
      category: String(formData.get('category') || '').trim(),
      url,
      text: String(formData.get('text') || '').trim(),
      contact: String(formData.get('contact') || '').trim(),
      photo: uploadedPhoto || photoInput || (existing && existing.photo) || '',
      order: Number(formData.get('order') || 0),
      visible: existing ? existing.visible !== false : true,
      createdAt: existing && existing.createdAt ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.email || ''
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'chapterSupporters', id), record);
    createAudit(batch, existing ? 'chapter-supporter-update' : 'chapter-supporter-create', existing, { id, ...record });
    await batch.commit();
    resetSupporterForm();
    setStatus(supporterStatus, uploadedPhoto
      ? '写真をTop Adminへメール送信し、サポーター情報に「' + uploadedPhoto + '」を登録しました。GitHubのimages/へ同じファイル名で追加すると表示されます。'
      : 'サポーター情報を保存しました。サイトに反映されています。');
  } catch (error) {
    console.error('Failed to save chapter supporter:', error);
    setStatus(supporterStatus, error.message || 'サポーター情報を保存できませんでした。Firestoreのルールを確認してください。');
  } finally {
    supporterSave.disabled = false;
  }
});

memberCancel.addEventListener('click', resetMemberForm);
roleCancel.addEventListener('click', resetRoleForm);
supporterCancel.addEventListener('click', resetSupporterForm);
memberAdd.addEventListener('click', () => {
  resetMemberForm();
  memberForm.hidden = false;
  memberForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  memberForm.elements.name.focus({ preventScroll: true });
});
roleAdd.addEventListener('click', () => {
  resetRoleForm();
  roleForm.hidden = false;
  roleForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  roleForm.elements.group.focus({ preventScroll: true });
});
supporterAdd.addEventListener('click', () => {
  resetSupporterForm();
  supporterForm.hidden = false;
  supporterForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  supporterForm.elements.name.focus({ preventScroll: true });
});

supporterImportButton.addEventListener('click', async () => {
  if (!isAdmin || !currentUser) return;
  supporterImportButton.disabled = true;
  setStatus(supporterStatus, '既存サポーターを登録しています…');
  try {
    await runTransaction(db, async (transaction) => {
      const markerRef = doc(db, 'siteContentMeta', 'supportersImported');
      const marker = await transaction.get(markerRef);
      if (marker.exists()) return;
      const entries = await Promise.all(Object.entries(defaultSupporters).map(async ([id]) =>
        [id, await transaction.get(doc(db, 'chapterSupporters', id))]
      ));
      const now = serverTimestamp();
      entries.forEach(([id, snapshot]) => {
        if (snapshot.exists()) return;
        const supporter = defaultSupporters[id];
        transaction.set(doc(db, 'chapterSupporters', id), {
          ...supporter,
          visible: true,
          createdAt: now,
          updatedAt: now,
          updatedBy: currentUser.email || ''
        });
      });
      transaction.set(markerRef, { importedAt: now, importedBy: currentUser.email || '', version: 1 });
    });
    setStatus(supporterStatus, '既存サポーターを管理画面へ登録しました。');
  } catch (error) {
    console.error('Failed to import chapter supporters:', error);
    setStatus(supporterStatus, '既存サポーターを登録できませんでした。Firestoreのルールを確認してください。');
  } finally {
    supporterImportButton.disabled = false;
  }
});

async function importDefaults() {
  if (!isAdmin) return;
  importButton.disabled = true;
  setStatus(status, '現在のメンバーと役職を初期登録しています…');
  try {
    const [membersSnapshot, rolesSnapshot] = await Promise.all([
      getDocs(collection(db, 'chapterMembers')),
      getDocs(collection(db, 'chapterOfficers'))
    ]);
    if (!membersSnapshot.empty || !rolesSnapshot.empty) {
      setStatus(status, 'Firestoreに既存データがあるため、初期登録を中止しました。現在のデータを確認してください。');
      return;
    }
    const seeded = await runTransaction(db, async (transaction) => {
      const markerRef = doc(db, 'siteContentMeta', 'defaultsImported');
      const marker = await transaction.get(markerRef);
      if (marker.exists()) return false;
      const initialOrders = {
        'cat-food': ['ayabe'],
        'cat-realestate': ['suga', 'ohashiTakao', 'watanabe', 'shiraishi', 'inaba'],
        'cat-finance': ['watanabeShota', 'ueda'],
        'cat-health': ['ijima'],
        'cat-business': ['ohashiTomoko', 'hashimoto', 'kawata']
      };
      Object.entries(defaultPeople).forEach(([id, person]) => {
        const order = initialOrders[person.categoryId].indexOf(id);
        transaction.set(doc(db, 'chapterMembers', id), {
          ...person,
          order: order < 0 ? 0 : order,
          visible: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: currentUser.email || ''
        });
      });
      defaultRoles.forEach((role) => transaction.set(doc(db, 'chapterOfficers', role.id), {
        group: role.group,
        title: role.title,
        memberId: role.memberId,
        order: role.order,
        visible: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.email || ''
      }));
      transaction.set(markerRef, { importedAt: serverTimestamp(), importedBy: currentUser.email || '', version: 1 });
      return true;
    });
    setStatus(status, seeded ? '初期データを登録しました。' : '初期データは登録済みです。');
  } catch (error) {
    console.error('Failed to import chapter defaults:', error);
    setStatus(status, '初期登録に失敗しました。Firestoreのルールを確認してください。');
  } finally {
    importButton.disabled = false;
  }
}
importButton.addEventListener('click', importDefaults);

function startContentListeners() {
  clearSubscriptions();
  unsubscribe.push(onSnapshot(collection(db, 'chapterMembers'), (snapshot) => {
    snapshotData(snapshot, memberRecords);
    renderMemberRecords();
  }, (error) => {
    console.error('Failed to read chapter members for admin:', error);
    setStatus(status, 'メンバー情報を読み込めませんでした。Firestoreのルールを確認してください。');
  }));
  unsubscribe.push(onSnapshot(collection(db, 'chapterOfficers'), (snapshot) => {
    snapshotData(snapshot, roleRecords);
    renderRoleRecords();
  }, (error) => {
    console.error('Failed to read chapter roles for admin:', error);
    setStatus(status, '役職情報を読み込めませんでした。Firestoreのルールを確認してください。');
  }));
  unsubscribe.push(onSnapshot(collection(db, 'chapterSupporters'), (snapshot) => {
    snapshotData(snapshot, supporterRecords);
    renderSupporterRecords();
  }, (error) => {
    console.error('Failed to read chapter supporters for admin:', error);
    setStatus(supporterStatus, 'サポーター情報を読み込めませんでした。Firestoreのルールを確認してください。');
  }));
  unsubscribe.push(onSnapshot(doc(db, 'siteContentMeta', 'defaultsImported'), (snapshot) => {
    importSection.hidden = snapshot.exists();
  }, (error) => console.error('Failed to read content import status:', error)));
  unsubscribe.push(onSnapshot(doc(db, 'siteContentMeta', 'supportersImported'), (snapshot) => {
    supporterImportSection.hidden = snapshot.exists();
  }, (error) => console.error('Failed to read supporter import status:', error)));
}

async function loginWith(provider, providerName) {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (error.code === 'auth/popup-blocked') {
      status.textContent = 'ポップアップがブロックされています。ブラウザ設定を確認してください。';
      try { await signInWithRedirect(auth, provider); } catch (redirectError) {
        status.textContent = providerName + 'ログインに失敗しました。（' + (redirectError.code || '不明なエラー') + '）';
      }
    } else if (error.code === 'auth/unauthorized-domain') {
      status.textContent = 'Firebaseの承認済みドメインに「' + location.hostname + '」を追加してください。';
    } else {
      console.error('Content admin login failed:', error);
      status.textContent = providerName + 'ログインに失敗しました。（' + (error.code || '不明なエラー') + '）';
    }
  }
}

document.getElementById('content-google-login').addEventListener('click', () => loginWith(googleProvider, 'Google'));
document.getElementById('content-facebook-login').addEventListener('click', () => loginWith(facebookProvider, 'Facebook'));
document.getElementById('content-logout').addEventListener('click', () => signOut(auth));
getRedirectResult(auth).catch((error) => {
  console.error('Content admin redirect login failed:', error);
  status.textContent = 'ログインを完了できませんでした。（' + (error.code || '不明なエラー') + '）';
});

onAuthStateChanged(auth, async (user) => {
  clearSubscriptions();
  currentUser = user;
  isAdmin = false;
  toolsPanel.hidden = true;
  importSection.hidden = true;
  memberList.replaceChildren();
  roleList.replaceChildren();
  supporterList.replaceChildren();
  loginActions.hidden = Boolean(user);
  authenticated.hidden = !user;
  if (!user) {
    userEmail.textContent = '';
    status.textContent = '';
    return;
  }
  userEmail.textContent = user.email || '';
  try {
    isAdmin = emailKey(user.email) === TOP_ADMIN_EMAIL ||
      Boolean(user.email && (await getDoc(doc(db, 'calendarAdmins', emailKey(user.email)))).exists());
    if (auth.currentUser?.uid !== user.uid) return;
  } catch (error) {
    console.error('Failed to check content admin permission:', error);
    status.textContent = '管理者権限を確認できませんでした。カレンダーのFirestore設定を確認してください。';
    return;
  }
  if (!isAdmin) {
    status.textContent = '閲覧権限のみです。カレンダーに登録された管理者アカウントでログインしてください。';
    return;
  }
  status.textContent = '管理者としてログインしています。';
  toolsPanel.hidden = false;
  startContentListeners();
});
