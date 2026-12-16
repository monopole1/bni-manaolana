const XML_NS = 'urn:schemas-microsoft-com:office:spreadsheet';
const DAY_MS = 24 * 60 * 60 * 1000;

function xmlRows(xmlText) {
  const parsed = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (parsed.querySelector('parsererror') || parsed.documentElement.localName !== 'Workbook') {
    throw new Error('PalmsのExcel XML形式を読み取れません。Palmsから出力した .xls ファイルを選んでください。');
  }
  const sheet = parsed.getElementsByTagNameNS(XML_NS, 'Worksheet')[0];
  if (!sheet) throw new Error('Excelシートが見つかりません。');
  return Array.from(sheet.getElementsByTagNameNS(XML_NS, 'Row')).map((row) => {
    const values = [];
    let nextColumn = 0;
    Array.from(row.children).filter((node) => node.namespaceURI === XML_NS && node.localName === 'Cell')
      .forEach((cell) => {
        const index = Number(cell.getAttributeNS(XML_NS, 'Index'));
        const column = index > 0 ? index - 1 : nextColumn;
        const data = Array.from(cell.children).find((node) => node.namespaceURI === XML_NS && node.localName === 'Data');
        if (data) values[column] = data.textContent.trim();
        const mergeAcross = Number(cell.getAttributeNS(XML_NS, 'MergeAcross')) || 0;
        nextColumn = column + mergeAcross + 1;
      });
    return values;
  });
}

function extractPalms(xmlText) {
  const rows = xmlRows(xmlText);
  let memberName = '';
  rows.some((row) => {
    const labelIndex = row.findIndex((value) => String(value || '').includes('メンバー:'));
    if (labelIndex < 0) return false;
    // PALMS merges the member label across several columns, so the name is
    // often not in the immediately adjacent array slot.
    memberName = String(row.slice(labelIndex + 1).find((value) => String(value || '').trim()) || '').trim();
    return true;
  });
  const headerIndex = rows.findIndex((row) => row.some((value) => value === 'ミーティングの日付'));
  if (headerIndex < 0) throw new Error('PALMS データの見出し行が見つかりません。');
  const header = rows[headerIndex];
  const col = (name) => header.findIndex((value) => value === name);
  const dateColumn = col('ミーティングの日付');
  const attendanceColumn = col('出欠');
  const visitorColumn = col('ビ');
  const oneToOneColumn = col('1to1');
  const tyfcbColumn = col('千円（千円未満切り捨て）');
  const ceuColumn = col('CEU');
  const internalReferralColumn = col('内与');
  const externalReferralColumn = col('外与');
  const required = [dateColumn, attendanceColumn, visitorColumn, oneToOneColumn, tyfcbColumn, ceuColumn, internalReferralColumn, externalReferralColumn];
  if (required.some((index) => index < 0)) throw new Error('必要なPALMS項目が不足しています。最新の個人用PALMSレポートを選んでください。');
  const meetingsByDate = new Map();
  let meetingDataEnded = false;
  let sponsorSection = false;
  let trainingSection = false;
  const sponsorshipDates = [];
  rows.slice(headerIndex + 1).forEach((row) => {
    const text = row.filter(Boolean).join(' ');
    if (text.includes('後援者の情報')) sponsorSection = true;
    if (text.includes('トレーニング')) trainingSection = true;
    if (sponsorSection && !trainingSection) {
      row.filter((value) => /^\d{4}-\d{2}-\d{2}/.test(value || '')).forEach((date) => sponsorshipDates.push(date.slice(0, 10)));
    }
    if (meetingDataEnded) return;
    const date = row[dateColumn];
    if (date === '合計') {
      meetingDataEnded = true;
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}/.test(date || '')) return;
    meetingsByDate.set(date.slice(0, 10), {
      date: date.slice(0, 10),
      attendance: String(row[attendanceColumn] || '').trim(),
      visitors: number(row[visitorColumn]),
      oneToOnes: number(row[oneToOneColumn]),
      tyfcbYen: number(row[tyfcbColumn]) * 1000,
      ceu: number(row[ceuColumn]),
      referrals: number(row[internalReferralColumn]) + number(row[externalReferralColumn])
    });
  });
  const meetings = [...meetingsByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!meetings.length) throw new Error('PALMS会議データが見つかりません。');
  const reportDate = rows.flat().find((value) => /^\d{4}-\d{2}-\d{2}T/.test(value || ''))?.slice(0, 10);
  return { meetings, sponsorshipDates, reportDate, memberName };
}

function number(value) {
  const parsed = Number(String(value || '0').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function localDateKey(date) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function metric(key, label, value, score, color, unit = '') {
  return { key, label, value, score, color, unit };
}

function actualMetric(key, label, value, unit = '') {
  return { key, label, value, unit };
}

function buildMonthReport(palms, year, month) {
  const end = new Date(year, month, 0);
  const start = new Date(year, month - 6, 1);
  const monthStart = new Date(year, month - 1, 1);
  const startKey = localDateKey(start);
  const endKey = localDateKey(end);
  const monthStartKey = localDateKey(monthStart);
  const monthMeetings = palms.meetings.filter((item) => item.date >= monthStartKey && item.date <= endKey);
  const windowMeetings = palms.meetings.filter((item) => item.date >= startKey && item.date <= endKey);
  const periodWeeks = Math.max(1, (end.getTime() - start.getTime() + DAY_MS) / DAY_MS / 7);
  const total = (key) => windowMeetings.reduce((sum, item) => sum + item[key], 0);
  const monthTotal = (key) => monthMeetings.reduce((sum, item) => sum + item[key], 0);
  const monthAttended = monthMeetings.filter((item) => ['出', '代'].includes(item.attendance)).length;
  const monthlyMetrics = [
    actualMetric('visitors', 'ビジター数', monthTotal('visitors'), '人'),
    actualMetric('tyfcb', 'TYFCB', monthTotal('tyfcbYen'), '円'),
    actualMetric('oneToOnes', '1to1', monthTotal('oneToOnes'), '回'),
    actualMetric('referrals', 'リファーラル', monthTotal('referrals'), '件'),
    actualMetric('sponsors', 'スポンサー数', palms.sponsorshipDates.filter((date) => date >= monthStartKey && date <= endKey).length, '人'),
    actualMetric('ceu', 'CEU', monthTotal('ceu'), 'CEU'),
    actualMetric('attendance', '出席率', monthMeetings.length ? monthAttended / monthMeetings.length * 100 : null, '%')
  ];
  const visitors = total('visitors');
  const tyfcb = total('tyfcbYen');
  const oneToOnes = total('oneToOnes') / periodWeeks;
  const referrals = total('referrals') / periodWeeks;
  const sponsors = palms.sponsorshipDates.filter((date) => date >= startKey && date <= endKey).length;
  const ceu = total('ceu') / periodWeeks;
  const attended = windowMeetings.filter((item) => ['出', '代'].includes(item.attendance)).length;
  const attendance = windowMeetings.length ? attended / windowMeetings.length * 100 : 0;
  const metrics = [
    visitors >= 5 ? metric('visitors', 'ビジター数（6か月）', visitors, 25, 'green', '人')
      : visitors === 4 ? metric('visitors', 'ビジター数（6か月）', visitors, 20, 'green', '人')
      : visitors === 3 ? metric('visitors', 'ビジター数（6か月）', visitors, 15, 'yellow', '人')
      : visitors === 2 ? metric('visitors', 'ビジター数（6か月）', visitors, 10, 'yellow', '人')
      : visitors === 1 ? metric('visitors', 'ビジター数（6か月）', visitors, 5, 'red', '人')
      : metric('visitors', 'ビジター数（6か月）', visitors, 0, 'gray', '人'),
    tyfcb >= 5700000 ? metric('tyfcb', 'TYFCB（6か月）', tyfcb, 5, 'green', '円')
      : tyfcb >= 2850000 ? metric('tyfcb', 'TYFCB（6か月）', tyfcb, 4, 'green', '円')
      : tyfcb >= 950000 ? metric('tyfcb', 'TYFCB（6か月）', tyfcb, 3, 'yellow', '円')
      : tyfcb >= 380000 ? metric('tyfcb', 'TYFCB（6か月）', tyfcb, 2, 'yellow', '円')
      : tyfcb >= 1000 ? metric('tyfcb', 'TYFCB（6か月）', tyfcb, 1, 'red', '円')
      : metric('tyfcb', 'TYFCB（6か月）', tyfcb, 0, 'gray', '円'),
    oneToOnes >= 1 ? metric('oneToOnes', '1to1（週当たり）', oneToOnes, 20, 'green', '回/週')
      : oneToOnes >= .75 ? metric('oneToOnes', '1to1（週当たり）', oneToOnes, 15, 'yellow', '回/週')
      : oneToOnes >= .5 ? metric('oneToOnes', '1to1（週当たり）', oneToOnes, 10, 'yellow', '回/週')
      : oneToOnes >= .25 ? metric('oneToOnes', '1to1（週当たり）', oneToOnes, 5, 'red', '回/週')
      : metric('oneToOnes', '1to1（週当たり）', oneToOnes, 0, 'gray', '回/週'),
    referrals >= 1.25 ? metric('referrals', 'リファーラル（週当たり）', referrals, 25, 'green', '件/週')
      : referrals >= 1 ? metric('referrals', 'リファーラル（週当たり）', referrals, 20, 'green', '件/週')
      : referrals >= .75 ? metric('referrals', 'リファーラル（週当たり）', referrals, 15, 'yellow', '件/週')
      : referrals >= .5 ? metric('referrals', 'リファーラル（週当たり）', referrals, 10, 'yellow', '件/週')
      : referrals >= .25 ? metric('referrals', 'リファーラル（週当たり）', referrals, 5, 'red', '件/週')
      : metric('referrals', 'リファーラル（週当たり）', referrals, 0, 'gray', '件/週'),
    sponsors >= 1 ? metric('sponsors', 'スポンサー数（6か月）', sponsors, 5, 'green', '人')
      : metric('sponsors', 'スポンサー数（6か月）', sponsors, 0, 'red', '人'),
    ceu > .5 ? metric('ceu', 'CEU（週当たり）', ceu, 10, 'green', 'CEU/週')
      : ceu > 0 ? metric('ceu', 'CEU（週当たり）', ceu, 5, 'yellow', 'CEU/週')
      : metric('ceu', 'CEU（週当たり）', ceu, 0, 'red', 'CEU/週'),
    attendance >= 96 ? metric('attendance', '出席率（6か月）', attendance, 10, 'green', '%')
      : attendance >= 88 ? metric('attendance', '出席率（6か月）', attendance, 5, 'yellow', '%')
      : metric('attendance', '出席率（6か月）', attendance, 0, 'red', '%')
  ];
  const totalScore = metrics.reduce((sum, item) => sum + item.score, 0);
  const color = totalScore >= 70 ? 'green' : totalScore >= 50 ? 'yellow' : totalScore >= 30 ? 'red' : 'gray';
  const expectedWeeks = Math.round((end.getTime() - start.getTime() + DAY_MS) / DAY_MS / 7);
  return {
    month: year + '-' + String(month).padStart(2, '0'),
    monthlyMetrics,
    monthlyMeetings: monthMeetings.length,
    monthlyAttended: monthAttended,
    monthStart: monthStartKey,
    monthEnd: endKey,
    metrics,
    totalScore,
    color,
    meetingsInPeriod: windowMeetings.length,
    attendedMeetings: attended,
    periodIncomplete: windowMeetings.length < Math.max(1, expectedWeeks - 4),
    periodStart: startKey,
    periodEnd: endKey,
    coverageFrom: windowMeetings[0]?.date || '',
    coverageTo: windowMeetings.at(-1)?.date || ''
  };
}

export async function parsePalmsFile(file) {
  if (!file || !file.name.toLowerCase().endsWith('.xls')) {
    throw new Error('Palmsから出力した .xls ファイルを選んでください。');
  }
  const text = await file.text();
  const palms = extractPalms(text);
  const months = new Set(palms.meetings.map((meeting) => meeting.date.slice(0, 7)));
  const sorted = [...months].sort();
  if (!sorted.length) throw new Error('集計対象の月がありません。');
  const [firstYear, firstMonth] = sorted[0].split('-').map(Number);
  const lastMonthKey = palms.reportDate ? palms.reportDate.slice(0, 7) : sorted[sorted.length - 1];
  const [lastYear, lastMonth] = lastMonthKey.split('-').map(Number);
  const reports = [];
  for (let year = firstYear, month = firstMonth; year < lastYear || (year === lastYear && month <= lastMonth);) {
    reports.push(buildMonthReport(palms, year, month));
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return { reports, reportDate: palms.reportDate || '', meetingCount: palms.meetings.length, memberName: palms.memberName };
}
