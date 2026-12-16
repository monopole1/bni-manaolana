import { GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { collection, doc, getDoc, getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { auth, db } from './firebase-app.js';
const status = document.getElementById('traffic-status');
const login = document.getElementById('traffic-login');
const content = document.getElementById('traffic-content');
const monthSelect = document.getElementById('traffic-month');
const monthLabels = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];

function renderReport(report) {
  const monthText = report.month.replace('-', '年') + '月';
  document.getElementById('traffic-month-heading').textContent = monthText + 'の月間実績';
  const monthPeriod = document.getElementById('traffic-month-period');
  if (!Array.isArray(report.monthlyMetrics)) {
    monthPeriod.textContent = '月間実績が含まれていない旧データです。マイページからPALMSを再取り込みしてください。';
  } else {
    monthPeriod.textContent = report.monthlyMeetings
      ? '対象期間：' + report.monthStart.replaceAll('-', '/') + ' 〜 ' + report.monthEnd.replaceAll('-', '/') + '（会議 ' + report.monthlyMeetings + ' 回）'
      : '対象期間：' + report.monthStart.replaceAll('-', '/') + ' 〜 ' + report.monthEnd.replaceAll('-', '/') + '（PALMSに当月の会議データがありません）';
  }
  const monthlyTable = document.getElementById('traffic-month-table-body');
  monthlyTable.replaceChildren();
  if (!Array.isArray(report.monthlyMetrics)) {
    const row = document.createElement('tr');
    const message = document.createElement('td');
    message.colSpan = 2;
    message.textContent = 'マイページからPALMSを再取り込みすると、月間実績が表示されます。';
    row.appendChild(message);
    monthlyTable.appendChild(row);
  } else report.monthlyMetrics.forEach((item) => {
    const row = document.createElement('tr');
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = item.label;
    const actual = document.createElement('td');
    if (item.value === null || (report.monthlyMeetings === 0 && item.key !== 'sponsors')) {
      actual.textContent = 'データなし';
    } else if (item.key === 'tyfcb') {
      actual.textContent = Math.round(item.value).toLocaleString('ja-JP') + ' 円';
    } else if (item.key === 'attendance') {
      actual.textContent = item.value.toFixed(1) + '%（出席 ' + report.monthlyAttended + ' / 会議 ' + report.monthlyMeetings + ' 回）';
    } else {
      actual.textContent = item.value + ' ' + item.unit;
    }
    row.append(label, actual);
    monthlyTable.appendChild(row);
  });

  const periodStart = report.periodStart || report.coverageFrom;
  const periodEnd = report.periodEnd || report.coverageTo;
  document.getElementById('traffic-period').textContent = periodStart && periodEnd
    ? '対象期間：' + periodStart.replaceAll('-', '/') + ' 〜 ' + periodEnd.replaceAll('-', '/') + '（会議 ' + report.meetingsInPeriod + ' 回）' +
      (report.periodIncomplete ? ' ※6か月分の会議データが不足している可能性があり、スコアは暫定です。' : '')
    : '集計対象期間にPALMSデータがありません。';
  const total = document.getElementById('traffic-total');
  total.className = 'traffic-total traffic-total--' + report.color;
  total.replaceChildren(document.createTextNode(monthText + ' 総合スコア'));
  const score = document.createElement('strong');
  score.textContent = report.totalScore + ' / 100';
  total.appendChild(score);

  const chart = document.getElementById('traffic-chart');
  const table = document.getElementById('traffic-table-body');
  chart.replaceChildren();
  table.replaceChildren();
  const maximums = { visitors:25, tyfcb:5, oneToOnes:20, referrals:25, sponsors:5, ceu:10, attendance:10 };
  report.metrics.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'traffic-bar-item';
    row.setAttribute('role','listitem');
    const label = document.createElement('span');
    label.className = 'traffic-bar-label';
    label.textContent = item.label;
    const track = document.createElement('div');
    track.className = 'traffic-bar-track';
    track.setAttribute('role','img');
    track.setAttribute('aria-label', item.label + ' ' + item.score + '点、' + item.color);
    const fill = document.createElement('div');
    fill.className = 'traffic-bar-fill traffic-bar-fill--' + item.color;
    fill.style.width = Math.max(0, Math.min(100, item.score / maximums[item.key] * 100)) + '%';
    track.appendChild(fill);
    const barScore = document.createElement('strong');
    barScore.className = 'traffic-bar-score';
    barScore.textContent = item.score + ' / ' + maximums[item.key];
    row.append(label, track, barScore);
    chart.appendChild(row);

    const tableRow = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = item.label;
    const value = document.createElement('td');
    const numeric = item.key === 'tyfcb' ? Math.round(item.value).toLocaleString('ja-JP')
      : item.key === 'attendance' ? item.value.toFixed(1)
      : item.key === 'oneToOnes' || item.key === 'referrals' || item.key === 'ceu' ? item.value.toFixed(2)
      : String(item.value);
    value.textContent = numeric + ' ' + item.unit;
    const points = document.createElement('td');
    points.textContent = item.score + ' / ' + maximums[item.key];
    const color = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'traffic-pill traffic-pill--' + item.color;
    pill.textContent = ({ green:'緑', yellow:'黄', red:'赤', gray:'対象外' })[item.color];
    color.appendChild(pill);
    tableRow.append(name, value, points, color);
    table.appendChild(tableRow);
  });
}

monthSelect.addEventListener('change', () => {
  const report = window.memberTrafficReports?.find((item) => item.month === monthSelect.value);
  if (report) renderReport(report);
});

async function loginWith(provider) {
  try { await signInWithPopup(auth, provider); }
  catch (error) { console.error('Traffic light login failed:', error); status.textContent = 'ログインできませんでした（' + (error.code || '不明なエラー') + '）。'; }
}
document.getElementById('traffic-google').addEventListener('click', () => loginWith(new GoogleAuthProvider()));
document.getElementById('traffic-facebook').addEventListener('click', () => loginWith(new FacebookAuthProvider()));

onAuthStateChanged(auth, async (user) => {
  content.hidden = true;
  login.hidden = Boolean(user);
  if (!user) { status.textContent = 'ログインしてください。'; return; }
  try {
    const access = await getDoc(doc(db, 'memberAccess', String(user.email || '').toLowerCase()));
    const admins = await getDoc(doc(db, 'calendarAdmins', String(user.email || '').toLowerCase()));
    const allowed = access.exists() || admins.exists() || String(user.email || '').toLowerCase() === 'elrise.corp@gmail.com';
    if (auth.currentUser?.uid !== user.uid) return;
    if (!allowed) { status.textContent = 'メンバー権限がありません。管理者にご確認ください。'; return; }
    const reportQuery = query(collection(db, 'memberTrafficLights'), where('ownerUid', '==', user.uid));
    const snapshot = await getDocs(reportQuery);
    const reports = snapshot.docs.map((item) => item.data()).sort((a, b) => a.month.localeCompare(b.month));
    if (!reports.length) {
      status.textContent = 'まだPALMSレポートがありません。';
      content.hidden = false;
      return;
    }
    window.memberTrafficReports = reports;
    monthSelect.replaceChildren(...reports.map((report) => new Option(report.month.replace('-', '年') + '月', report.month)));
    monthSelect.value = reports.at(-1).month;
    renderReport(reports.at(-1));
    status.textContent = user.email + ' のレポート';
    const logout = document.createElement('button');
    logout.type = 'button';
    logout.textContent = 'ログアウト';
    logout.addEventListener('click', () => signOut(auth));
    status.append(' ', logout);
    content.hidden = false;
  } catch (error) {
    console.error('Failed to load member traffic lights:', error);
    status.textContent = 'レポートを読み込めませんでした。Firestoreルールを確認してください。';
  }
});
