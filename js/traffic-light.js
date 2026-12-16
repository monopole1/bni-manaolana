import { GoogleAuthProvider, FacebookAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { collection, doc, getDoc, getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { auth, db } from './firebase-app.js';
const status = document.getElementById('traffic-status');
const login = document.getElementById('traffic-login');
const content = document.getElementById('traffic-content');
const monthSelect = document.getElementById('traffic-month');
function formatMonthlyValue(item, report) {
  if (item.value === null || (report.monthlyMeetings === 0 && item.key !== 'sponsors')) return 'データなし';
  if (item.key === 'tyfcb') return Math.round(item.value).toLocaleString('ja-JP') + ' 円';
  if (item.key === 'attendance') {
    return item.value.toFixed(1) + '%（' + report.monthlyAttended + '/' + report.monthlyMeetings + '回）';
  }
  return item.value + ' ' + item.unit;
}

function formatSixMonthValue(item, report) {
  if (item.key === 'tyfcb') return Math.round(item.value).toLocaleString('ja-JP') + ' 円';
  if (item.key === 'attendance') {
    const attended = report.attendedMeetings ?? Math.round(item.value * report.meetingsInPeriod / 100);
    return item.value.toFixed(1) + '%（出席 ' + attended + '/' + report.meetingsInPeriod + ' 回）';
  }
  const formatted = ['oneToOnes', 'referrals', 'ceu'].includes(item.key)
    ? item.value.toFixed(2)
    : String(item.value);
  return formatted + ' ' + item.unit;
}

function renderReport(report, reports = []) {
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
  const monthlyChart = document.getElementById('traffic-month-chart');
  monthlyChart.replaceChildren();
  if (!Array.isArray(report.monthlyMetrics)) {
    const message = document.createElement('p');
    message.className = 'traffic-period';
    message.textContent = 'マイページからPALMSを再取り込みすると、月別グラフが表示されます。';
    monthlyChart.appendChild(message);
  } else {
    const monthlyReports = reports.filter((entry) => Array.isArray(entry.monthlyMetrics));
    report.monthlyMetrics.forEach((item) => {
      const values = monthlyReports.map((entry) => entry.monthlyMetrics.find((metric) => metric.key === item.key));
      const maxValue = Math.max(1, ...values.map((value) => Number.isFinite(value?.value) ? value.value : 0));
      const card = document.createElement('section');
      card.className = 'traffic-month-metric';
      card.setAttribute('role', 'listitem');
      const heading = document.createElement('h3');
      heading.textContent = item.label;
      card.appendChild(heading);
      monthlyReports.forEach((entry, index) => {
        const monthMetric = values[index];
        const row = document.createElement('div');
        row.className = 'traffic-month-bar' + (entry.month === report.month ? ' traffic-month-bar--selected' : '');
        const label = document.createElement('span');
        label.className = 'traffic-month-bar__month';
        label.textContent = Number(entry.month.slice(5, 7)) + '月';
        const track = document.createElement('span');
        track.className = 'traffic-month-bar__track';
        const fill = document.createElement('span');
        fill.className = 'traffic-month-bar__fill';
        const value = Number.isFinite(monthMetric?.value) ? monthMetric.value : 0;
        fill.style.width = Math.max(0, Math.min(100, value / maxValue * 100)) + '%';
        track.appendChild(fill);
        const actual = document.createElement('span');
        actual.className = 'traffic-month-bar__value';
        actual.textContent = monthMetric ? formatMonthlyValue(monthMetric, entry) : 'データなし';
        row.append(label, track, actual);
        card.appendChild(row);
      });
      monthlyChart.appendChild(card);
    });
  }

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
  chart.replaceChildren();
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
    const actualText = formatSixMonthValue(item, report);
    track.setAttribute('aria-label', item.label + ' 実績 ' + actualText + '、評価 ' + item.score + '点、' + item.color);
    const fill = document.createElement('div');
    fill.className = 'traffic-bar-fill traffic-bar-fill--' + item.color;
    fill.style.width = Math.max(0, Math.min(100, item.score / maximums[item.key] * 100)) + '%';
    track.appendChild(fill);
    const barScore = document.createElement('strong');
    barScore.className = 'traffic-bar-score';
    barScore.textContent = item.score + ' / ' + maximums[item.key] + ' 点';
    const actual = document.createElement('span');
    actual.className = 'traffic-bar-value';
    actual.textContent = actualText;
    row.append(label, track, actual, barScore);
    chart.appendChild(row);
  });
}

monthSelect.addEventListener('change', () => {
  const report = window.memberTrafficReports?.find((item) => item.month === monthSelect.value);
  if (report) renderReport(report, window.memberTrafficReports);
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
    renderReport(reports.at(-1), reports);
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
