import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getFirestore, collection, doc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { chapterCategories, roleGroups } from './chapter-data.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDqVXBRQ0DCcoMN-GX-TvDvGOfODmhYH6Q',
  authDomain: 'manaolana-e271b.firebaseapp.com',
  projectId: 'manaolana-e271b',
  storageBucket: 'manaolana-e271b.firebasestorage.app',
  messagingSenderId: '608069404042',
  appId: '1:608069404042:web:3aa47231db701716233473',
  measurementId: 'G-QNJXJ8PG9K'
};

const contentApp = initializeApp(firebaseConfig, 'chapter-content');
const db = getFirestore(contentApp);
const homepageSnapshots = {
  'https://taiko-densetsu.com/': 'taiko-densetsu.jpg',
  'https://tomoko-dreamtown.jp/': 'tomoko-dreamtown.jpg',
  'https://www.jw-advisers.co.jp/': 'jw-advisers.jpg',
  'https://sugakensetsu.jp/': 'suga-construction.jpg',
  'https://bancho-toushi.co.jp/': 'bancho-toushi-20261130.jpg',
  'http://inabatosou.com/': 'inaba-painting-20261130.jpg',
  'https://r.goope.jp/tigerworks': 'tigerworks.jpg',
  'https://elrise.co.jp': 'elrise-20261130.jpg',
  'https://www.as-interior.com/': 'as-interior.jpg',
  'https://w-life.co': 'w-life.jpg',
  'https://bula-earth.com/': 'bula-earth.jpg',
  'https://bidocoro.jp/': 'bidocoro.jpg',
  'https://qr.paps.jp/zbiPq': 'ayabe-store.jpg',
  'https://lit.link/uPYRV0vMhvZKXqU7Tdzq6Gk0AP52': 'ijima-laeeb-20261130.jpg'
};

let members = null;
let roles = null;
let supporters = null;
let isInitialized = false;

function safeUrl(value) {
  const url = String(value || '').trim();
  return /^https?:\/\//i.test(url) ? url : '';
}

function imageSource(value) {
  const photo = String(value || '').trim();
  if (/^https?:\/\//i.test(photo)) return photo;
  if (/^images\/[a-z0-9._-]+\.(?:png|jpe?g|webp)$/i.test(photo)) return photo;
  if (/^[a-z0-9._-]+\.(?:png|jpe?g|webp)$/i.test(photo)) return 'images/' + photo;
  return '';
}

function appendLines(element, value) {
  String(value || '').split(/\r?\n/).forEach((line, index) => {
    if (index) element.appendChild(document.createElement('br'));
    element.appendChild(document.createTextNode(line));
  });
}

function createPhoto(source, alt, size, showPending = false) {
  const photo = document.createElement('div');
  photo.className = 'photo';
  const src = imageSource(source);
  const showPendingLabel = () => {
    photo.classList.add('photo--pending');
    photo.replaceChildren();
    const label = document.createElement('span');
    label.textContent = '審査中';
    photo.appendChild(label);
  };
  if (src) {
    const image = document.createElement('img');
    image.src = src;
    image.alt = alt;
    image.width = size;
    image.height = size;
    image.loading = 'lazy';
    if (showPending) image.addEventListener('error', showPendingLabel, { once: true });
    photo.appendChild(image);
    if (showPending) {
      image.addEventListener('load', () => photo.classList.remove('photo--pending'), { once: true });
      photo.classList.add('photo--pending');
    }
  } else if (showPending) {
    showPendingLabel();
  } else {
    photo.innerHTML = '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>';
  }
  return photo;
}

function makeHomepagePreview(url, company) {
  const imageName = homepageSnapshots[url];
  if (!imageName) return null;
  const link = document.createElement('a');
  link.className = 'homepage-snapshot' + (imageName === 'suga-construction.jpg' ? ' homepage-snapshot--wide' : '');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', company + 'のホームページを開く');
  const image = document.createElement('img');
  image.src = 'images/homepage-snapshots/' + imageName;
  image.alt = company + 'のホームページスナップショット';
  image.width = 480;
  image.height = 270;
  image.loading = 'lazy';
  const label = document.createElement('span');
  label.textContent = 'サイトをプレビュー';
  link.append(image, label);
  return link;
}

function renderOfficer(role, person) {
  const item = document.createElement('li');
  item.className = 'officer';
  item.appendChild(createPhoto(person.photo, role.title + ' ' + person.name, 136, true));
  const title = document.createElement('p');
  title.className = 'officer__role';
  title.textContent = role.title;
  item.appendChild(title);
  const name = document.createElement('p');
  name.className = 'officer__name';
  name.textContent = person.name || '';
  item.appendChild(name);
  const company = document.createElement('p');
  company.className = 'officer__company';
  appendLines(company, [person.company, person.category].filter(Boolean).join('\n'));
  item.appendChild(company);
  const url = safeUrl(person.url);
  if (url) {
    const link = document.createElement('a');
    link.className = 'officer__link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'ホームページ';
    item.appendChild(link);
  }
  const preview = url && makeHomepagePreview(url, person.company || person.name);
  if (preview) item.appendChild(preview);
  const description = document.createElement('p');
  description.className = 'officer__text js-read-more-text';
  appendLines(description, person.text || '');
  if (person.contact) {
    description.appendChild(document.createElement('br'));
    const contactLabel = document.createElement('span');
    contactLabel.className = 'contact-list-label';
    contactLabel.textContent = 'コンタクトリスト';
    description.appendChild(contactLabel);
    description.appendChild(document.createElement('br'));
    appendLines(description, person.contact);
  }
  item.appendChild(description);
  const more = document.createElement('button');
  more.className = 'read-more js-read-more';
  more.type = 'button';
  more.setAttribute('aria-expanded', 'false');
  more.textContent = 'もっと読む';
  more.addEventListener('click', () => {
    const expanded = description.classList.toggle('is-expanded');
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? '閉じる' : 'もっと読む';
  });
  item.appendChild(more);
  return item;
}

function renderSupporter(supporter) {
  const item = document.createElement('li');
  item.className = 'officer';
  item.dataset.supporterId = supporter.id;
  item.appendChild(createPhoto(supporter.photo, supporter.title + ' ' + supporter.name, 136, true));
  const chapter = document.createElement('p');
  chapter.className = 'officer__chapter';
  chapter.textContent = supporter.chapter || '';
  item.appendChild(chapter);
  const title = document.createElement('p');
  title.className = 'officer__role';
  title.textContent = supporter.title || '';
  item.appendChild(title);
  const name = document.createElement('p');
  name.className = 'officer__name';
  name.textContent = supporter.name || '';
  item.appendChild(name);
  const company = document.createElement('p');
  company.className = 'officer__company';
  appendLines(company, [supporter.company, supporter.category].filter(Boolean).join('\n'));
  item.appendChild(company);
  const url = safeUrl(supporter.url);
  if (url) {
    const link = document.createElement('a');
    link.className = 'officer__link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'ホームページ';
    item.appendChild(link);
    const preview = makeHomepagePreview(url, supporter.company || supporter.name);
    if (preview) item.appendChild(preview);
  }
  const description = document.createElement('p');
  description.className = 'officer__text js-read-more-text';
  appendLines(description, supporter.text || '');
  if (supporter.contact) {
    description.appendChild(document.createElement('br'));
    const label = document.createElement('span');
    label.className = 'contact-list-label';
    label.textContent = 'コンタクトリスト';
    description.append(label, document.createElement('br'));
    appendLines(description, supporter.contact);
  }
  item.appendChild(description);
  const more = document.createElement('button');
  more.className = 'read-more js-read-more';
  more.type = 'button';
  more.setAttribute('aria-expanded', 'false');
  more.textContent = 'もっと読む';
  more.addEventListener('click', () => {
    const expanded = description.classList.toggle('is-expanded');
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? '閉じる' : 'もっと読む';
  });
  item.appendChild(more);
  return item;
}

function renderMember(member) {
  const item = document.createElement('li');
  item.className = 'member';
  item.dataset.homepage = safeUrl(member.url);
  const head = document.createElement('div');
  head.className = 'member__head';
  head.appendChild(createPhoto(member.photo, member.name + ' ' + member.category, 136, true));
  const info = document.createElement('div');
  info.className = 'member__info';
  const category = document.createElement('span');
  category.className = 'member__tag';
  category.textContent = member.category || '';
  const name = document.createElement('p');
  name.className = 'member__name';
  name.textContent = member.name || '';
  const company = document.createElement('p');
  company.className = 'member__company';
  company.textContent = member.company || '';
  info.append(category, name, company);
  head.appendChild(info);
  item.appendChild(head);
  const url = safeUrl(member.url);
  const preview = url && makeHomepagePreview(url, member.company || member.name);
  if (preview) item.appendChild(preview);
  else if (url) {
    const link = document.createElement('a');
    link.className = 'officer__link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'ホームページ';
    item.appendChild(link);
  }
  const description = document.createElement('p');
  description.className = 'member__text officer__text js-read-more-text';
  appendLines(description, member.text || '');
  if (member.contact) {
    description.appendChild(document.createElement('br'));
    const contactLabel = document.createElement('span');
    contactLabel.className = 'contact-list-label';
    contactLabel.textContent = 'コンタクトリスト';
    description.appendChild(contactLabel);
    description.appendChild(document.createElement('br'));
    appendLines(description, member.contact);
  }
  item.appendChild(description);
  const more = document.createElement('button');
  more.className = 'read-more js-read-more';
  more.type = 'button';
  more.setAttribute('aria-expanded', 'false');
  more.textContent = 'もっと読む';
  more.addEventListener('click', () => {
    const expanded = description.classList.toggle('is-expanded');
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? '閉じる' : 'もっと読む';
  });
  item.appendChild(more);
  return item;
}

function refreshInviterOptions(memberRecords, roleRecords) {
  const select = document.querySelector('select[name="inviter"]');
  if (!select) return;
  select.querySelectorAll('optgroup').forEach((group) => {
    if (['メンバー一覧', 'サポーター一覧'].includes(group.label)) group.remove();
  });
  const groups = [
    { label: 'メンバー一覧', names: memberRecords.filter((member) => member.visible !== false).map((member) => member.name) },
    { label: 'サポーター一覧', names: roleRecords.filter((role) => role.visible !== false && role.group === 'support').map((role) => {
      const member = memberRecords.find((entry) => entry.id === role.memberId);
      return member && member.visible !== false ? member.name : '';
    }) }
  ];
  groups.forEach((group) => {
    const names = Array.from(new Set(group.names.filter(Boolean)));
    if (!names.length) return;
    const optgroup = document.createElement('optgroup');
    optgroup.label = group.label;
    optgroup.dataset.dynamicMembers = 'true';
    names.forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      optgroup.appendChild(option);
    });
    select.insertBefore(optgroup, select.querySelector('option[value="その他"]') || null);
  });
}

function renderChapterContent(memberRecords, roleRecords) {
  const activeMembers = memberRecords.filter((person) => person.visible !== false);
  const activeRoles = roleRecords.filter((role) => role.visible !== false);
  const peopleById = new Map(activeMembers.map((person) => [person.id, person]));
  const officerLists = document.querySelectorAll('#team .officer-grid');
  roleGroups.forEach((group, index) => {
    const grid = officerLists[index];
    if (!grid) return;
    const groupRoles = activeRoles.filter((role) => role.group === group.id)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    grid.replaceChildren(...groupRoles.map((role) => {
      const person = peopleById.get(role.memberId);
      return person ? renderOfficer(role, person) : null;
    }).filter(Boolean));
  });
  chapterCategories.forEach((category) => {
    const grid = document.querySelector('#' + category.id + ' .member-grid');
    if (!grid) return;
    const categoryMembers = activeMembers.filter((member) => member.categoryId === category.id)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    grid.replaceChildren(...categoryMembers.map(renderMember));
  });
  refreshInviterOptions(memberRecords, roleRecords);
  const supporterGrid = document.querySelector('#chapter-supporters .officer-grid');
  if (supporterGrid && supporters) {
    const supporterIds = new Set(supporters.map((entry) => entry.id));
    supporterGrid.querySelectorAll('[data-supporter-id]').forEach((item) => {
      if (supporterIds.has(item.dataset.supporterId)) item.remove();
    });
    const activeSupporters = supporters.filter((entry) => entry.visible !== false)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    activeSupporters.forEach((entry) => supporterGrid.appendChild(renderSupporter(entry)));
  }
}

function useLiveContent() {
  if (!isInitialized || !members || !roles) return;
  const memberRecords = members.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
  const roleRecords = roles.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
  renderChapterContent(memberRecords, roleRecords);
}

onSnapshot(doc(db, 'siteContentMeta', 'defaultsImported'), (snapshot) => {
  isInitialized = snapshot.exists();
  useLiveContent();
}, (error) => console.error('Failed to load chapter content setup state:', error));
onSnapshot(collection(db, 'chapterMembers'), (snapshot) => {
  members = snapshot.docs;
  useLiveContent();
}, (error) => console.error('Failed to load chapter members:', error));
onSnapshot(collection(db, 'chapterOfficers'), (snapshot) => {
  roles = snapshot.docs;
  useLiveContent();
}, (error) => console.error('Failed to load chapter roles:', error));
onSnapshot(collection(db, 'chapterSupporters'), (snapshot) => {
  supporters = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }));
  useLiveContent();
}, (error) => console.error('Failed to load chapter supporters:', error));
