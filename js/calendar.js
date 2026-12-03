(function () {
  'use strict';

  var GITHUB_OWNER = 'monopole1';
  var GITHUB_REPO = 'bni-manaolana';
  var GITHUB_BRANCH = 'main';
  var EVENTS_FILE = 'calendar-events.json';
  var authToken = sessionStorage.getItem('bniCalendarPat') || '';
  var eventsCache = [];
  var STORAGE_KEY = 'bniManaolanaCalendarEvents';
  var LOCK_STATE_KEY = 'bniCalendarLockState';
  var MAX_ATTEMPTS = 5;
  var LOCK_MS = 15 * 60 * 1000;

  var grid = document.getElementById('calendar-grid');
  var title = document.getElementById('calendar-title');
  var eventList = document.getElementById('event-list');
  var passwordForm = document.getElementById('calendar-password');
  var passwordInput = document.getElementById('calendar-password-input');
  var passwordStatus = document.getElementById('password-status');
  var eventForm = document.getElementById('event-form');
  var lockToggle = document.getElementById('lock-toggle');
  var cancelButton = document.getElementById('event-cancel');
  var loadedAt = Date.now();
  var unlocked = sessionStorage.getItem('bniCalendarUnlocked') === 'true';
  var visibleMonth = new Date();
  visibleMonth.setDate(1);
  visibleMonth.setHours(0, 0, 0, 0);

  function readEvents() {
    return eventsCache;
  }

  async function loadEvents() {
    try {
      var response = await fetch(EVENTS_FILE + '?v=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) {
        if (response.status === 404) eventsCache = [];
        else throw new Error('予定を読み込めませんでした。');
      } else {
        var result = await response.json();
        eventsCache = Array.isArray(result) ? result : [];
      }
    } catch (error) {
      eventsCache = [];
      var empty = document.getElementById('event-list');
      if (empty) empty.dataset.loadError = error.message;
    }
    render();
  }

  function encodeBase64Utf8(text) {
    var bytes = new TextEncoder().encode(text);
    var binary = '';
    bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
    return btoa(binary);
  }

  async function githubRequest(url, options) {
    options = options || {};
    options.headers = Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + authToken,
      'X-GitHub-Api-Version': '2022-11-28'
    }, options.headers || {});
    var response = await fetch(url, options);
    var result = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(result.message || 'GitHubへの保存に失敗しました。');
    return result;
  }

  async function commitEvents(events) {
    if (!authToken) throw new Error('管理者PATでロック解除してください。');
    var baseUrl = 'https://api.github.com/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/contents/' + EVENTS_FILE;
    var existing = await githubRequest(baseUrl + '?ref=' + encodeURIComponent(GITHUB_BRANCH)).catch(function (error) {
      if (String(error.message).includes('Not Found')) return null;
      throw error;
    });

    var record = existing && typeof existing.sha === 'string' ? existing.sha : undefined;
    var payload = {
      message: 'Update chapter calendar',
      content: encodeBase64Utf8(JSON.stringify(events, null, 2) + '\n'),
      branch: GITHUB_BRANCH
    };
    if (record) payload.sha = record;
    await githubRequest(baseUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  }

  async function saveEventOnGit(record) {
    var events = readEvents().map(function (item) { return Object.assign({}, item); });
    var index = events.findIndex(function (item) { return item.id === record.id; });
    if (!record.id) record.id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    if (index !== -1) events[index] = record;
    else events.push(record);
    await commitEvents(events);
    await loadEvents();
  }

  async function deleteEventOnGit(id) {
    var events = readEvents().filter(function (item) { return item.id !== id; });
    await commitEvents(events);
    await loadEvents();
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function monthKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1);
  }

  function showEventDetail(item) {
    var dialog = document.getElementById('event-detail-dialog');
    var titleElement = document.getElementById('event-detail-title');
    var content = document.getElementById('event-detail-content');
    titleElement.textContent = item.title;
    content.textContent = '';
    [
      ['開始', formatDateTime(item.start)],
      ['終了', formatDateTime(item.end)],
      ['対象者', (item.targets || []).join('・') || 'なし'],
      ['繰り返し', item.repeat || 'なし']
    ].forEach(function (row) {
      var itemElement = document.createElement('div');
      var term = document.createElement('dt');
      var value = document.createElement('dd');
      term.textContent = row[0];
      value.textContent = row[1];
      itemElement.append(term, value);
      content.appendChild(itemElement);
    });
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function formatDateTime(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return value;
    return date.toLocaleString('ja-JP', {
      year: 'numeric', month: 'numeric', day: 'numeric',
      weekday: 'short', hour: '2-digit', minute: '2-digit'
    });
  }

  function inMonth(item, yearMonth) {
    if (!item.start) return false;
    var start = item.start.slice(0, 7);
    if (item.repeat === 'なし' || !item.repeat) return start === yearMonth;
    return item.start.slice(0, 7) <= yearMonth;
  }

  function occursOn(item, date) {
    if (!item.start) return false;
    var start = new Date(item.start);
    var target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (isNaN(start.getTime())) return false;
    var startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    if (target < startDay) return false;
    if (!item.repeat || item.repeat === 'なし') return dateKey(start) === dateKey(target);
    if (item.repeat === '毎日') return true;
    if (item.repeat === '毎週') return target.getDay() === startDay.getDay();
    if (item.repeat === '毎月') return target.getDate() === startDay.getDate();
    if (item.repeat === '毎年') {
      return target.getMonth() === startDay.getMonth() && target.getDate() === startDay.getDate();
    }
    return false;
  }

  function setUnlocked(value) {
    unlocked = value;
    if (value) sessionStorage.setItem('bniCalendarUnlocked', 'true');
    else {
      sessionStorage.removeItem('bniCalendarUnlocked');
      sessionStorage.removeItem('bniCalendarPat');
      authToken = '';
    }
    passwordForm.hidden = true;
    eventForm.hidden = !value;
    lockToggle.textContent = value ? 'ロックする' : 'ログイン';
  }

  function readLockState() {
    try {
      var localState = JSON.parse(localStorage.getItem(LOCK_STATE_KEY) || 'null');
      var sessionState = JSON.parse(sessionStorage.getItem(LOCK_STATE_KEY) || 'null');
      var localLockedUntil = localState && typeof localState.lockedUntil === 'number' ? localState.lockedUntil : 0;
      var sessionLockedUntil = sessionState && typeof sessionState.lockedUntil === 'number' ? sessionState.lockedUntil : 0;
      var attempts = Math.max(
        localState && localState.attempts || 0,
        sessionState && sessionState.attempts || 0
      );
      return { attempts: attempts, lockedUntil: Math.max(localLockedUntil, sessionLockedUntil) };
    } catch (error) {
      return { attempts: 0, lockedUntil: 0 };
    }
  }

  function writeLockState(state) {
    localStorage.setItem(LOCK_STATE_KEY, JSON.stringify(state));
    sessionStorage.setItem(LOCK_STATE_KEY, JSON.stringify(state));
  }

  passwordForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!event.isTrusted || navigator.webdriver) {
      passwordStatus.textContent = '自動操作は利用できません。';
      return;
    }
    var state = readLockState();
    var now = Date.now();

    if (state.lockedUntil && now < state.lockedUntil) {
      var remaining = Math.ceil((state.lockedUntil - now) / 60000);
      passwordStatus.textContent = '試行回数が上限に達しました。' + remaining + '分後に再試行してください。';
      return;
    }
    if (state.lockedUntil && now >= state.lockedUntil) {
      state = { attempts: 0, lockedUntil: 0 };
      writeLockState(state);
    }

    if (now - loadedAt < 800) {
      passwordStatus.textContent = 'しばらく待ってから再試行してください。';
      return;
    }

    if (passwordForm.elements.company_website.value) {
      passwordStatus.textContent = '不正なリクエストです。';
      return;
    }

    try {
      authToken = passwordInput.value.trim();
      if (!authToken) throw new Error('PATを入力してください。');
      var verifyUrl = 'https://api.github.com/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO;
      await githubRequest(verifyUrl);
      sessionStorage.setItem('bniCalendarPat', authToken);
      writeLockState({ attempts: 0, lockedUntil: 0 });
      passwordInput.value = '';
      passwordStatus.textContent = '';
      setUnlocked(true);
      return;
    } catch (error) {
      passwordStatus.textContent = error.message || 'サーバーに接続できません。';
    }

    state.attempts = (state.attempts || 0) + 1;
    if (state.attempts >= MAX_ATTEMPTS) {
      state.lockedUntil = now + LOCK_MS;
      passwordStatus.textContent = '試行回数が上限に達しました。15分間ロックします。';
    } else {
      passwordStatus.textContent = 'パスワードが違います。（残り' + (MAX_ATTEMPTS - state.attempts) + '回）';
    }
    writeLockState(state);
  });

  lockToggle.addEventListener('click', function () {
    if (unlocked) {
      setUnlocked(false);
      passwordInput.value = '';
      passwordStatus.textContent = '';
      return;
    }

    if (passwordForm.hidden) {
      passwordForm.hidden = false;
      lockToggle.textContent = '閉じる';
      passwordInput.focus();
    } else {
      passwordForm.hidden = true;
      lockToggle.textContent = 'ログイン';
      passwordStatus.textContent = '';
    }
  });

  function clearEventForm() {
    eventForm.reset();
    eventForm.elements.id.value = '';
    cancelButton.hidden = true;
  }

  cancelButton.addEventListener('click', clearEventForm);

  eventForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!unlocked) return;

    var formData = new FormData(eventForm);
    var titleValue = String(formData.get('title') || '').trim();
    var startValue = String(formData.get('start') || '');
    var endValue = String(formData.get('end') || '');
    var repeatValue = String(formData.get('repeat') || 'なし');
    var targets = formData.getAll('targets');
    if (!titleValue || !startValue || !endValue || !targets.length) {
      window.alert('タイトル、開始・終了日時、対象者をすべて入力してください。');
      return;
    }
    if (new Date(endValue) < new Date(startValue)) {
      window.alert('終了日時は開始日時より後にしてください。');
      return;
    }

    var id = String(formData.get('id') || '');
    var record = { id: id, title: titleValue, start: startValue, end: endValue, repeat: repeatValue, targets: targets };
    try {
      await saveEventOnGit(record);
    } catch (error) {
      window.alert(error.message || '予定を保存できませんでした。');
      return;
    }
    clearEventForm();
    render();
  });

  function renderList() {
    eventList.textContent = '';
    var key = monthKey(visibleMonth);
    var events = readEvents().filter(function (item) { return inMonth(item, key); })
      .sort(function (a, b) { return (a.start || '').localeCompare(b.start || ''); });

    if (!events.length) {
      var empty = document.createElement('p');
      empty.className = 'event-empty';
      empty.textContent = 'この月の予定はありません。';
      eventList.appendChild(empty);
      return;
    }

    events.forEach(function (item) {
      var row = document.createElement('article');
      row.className = 'event-list-item';

      var time = document.createElement('time');
      time.dateTime = item.start;
      time.textContent = formatDateTime(item.start) + '〜' + formatDateTime(item.end);

      var details = document.createElement('div');
      var name = document.createElement('p');
      name.textContent = item.title;
      var targets = document.createElement('small');
      targets.textContent = '対象：' + (item.targets || []).join('・') + '／繰り返し：' + (item.repeat || 'なし');
      details.append(name, targets);
      row.append(time, details);
      row.addEventListener('click', function () { showEventDetail(item); });

      if (unlocked) {
        var actions = document.createElement('div');
        actions.className = 'event-list-actions';
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = '編集';
        edit.addEventListener('click', function (event) { event.stopPropagation(); });
        edit.addEventListener('click', function () {
          eventForm.elements.title.value = item.title;
          eventForm.elements.start.value = item.start;
          eventForm.elements.end.value = item.end;
          eventForm.elements.repeat.value = item.repeat || 'なし';
          eventForm.elements.id.value = item.id;
          Array.from(eventForm.elements.targets).forEach(function (checkbox) {
            checkbox.checked = (item.targets || []).includes(checkbox.value);
          });
          cancelButton.hidden = false;
          eventForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        var remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '削除';
        remove.addEventListener('click', function (event) { event.stopPropagation(); });
        remove.addEventListener('click', async function () {
          if (!window.confirm('この予定を削除しますか？')) return;
          try {
            await deleteEventOnGit(item.id);
            clearEventForm();
          } catch (error) {
            window.alert(error.message || '予定を削除できませんでした。');
          }
        });
        actions.append(edit, remove);
        row.appendChild(actions);
      }
      eventList.appendChild(row);
    });
  }

  function renderCalendar() {
    title.textContent = visibleMonth.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long' });
    grid.textContent = '';

    var first = new Date(visibleMonth);
    var start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    var today = dateKey(new Date());
    var events = readEvents();

    for (var i = 0; i < 42; i++) {
      var date = new Date(start);
      date.setDate(start.getDate() + i);
      var day = document.createElement('button');
      day.type = 'button';
      day.className = 'calendar-day';
      day.setAttribute('role', 'gridcell');
      if (date.getMonth() !== visibleMonth.getMonth()) day.classList.add('is-outside');
      if (dateKey(date) === today) day.classList.add('is-today');

      var number = document.createElement('span');
      number.className = 'calendar-day-number';
      number.textContent = String(date.getDate());
      day.appendChild(number);

      var dayEvents = events.filter(function (item) { return occursOn(item, date); })
        .sort(function (a, b) { return (a.start || '').localeCompare(b.start || ''); });
      dayEvents.slice(0, 3).forEach(function (item) {
        var label = document.createElement('span');
        label.className = 'calendar-event';
        label.textContent = item.title;
        label.title = item.title + '\n' + formatDateTime(item.start) + '〜' + formatDateTime(item.end);
        label.addEventListener('mouseenter', function () {
          label.title = item.title + '\n開始：' + formatDateTime(item.start) + '\n終了：' + formatDateTime(item.end) +
            '\n対象：' + (item.targets || []).join('・') + '\n繰り返し：' + (item.repeat || 'なし');
        });
        label.addEventListener('click', function (event) {
          event.stopPropagation();
          showEventDetail(item);
        });
        day.appendChild(label);
      });
      if (dayEvents.length > 3) {
        var more = document.createElement('span');
        more.className = 'calendar-event';
        more.textContent = 'ほか' + (dayEvents.length - 3) + '件';
        day.appendChild(more);
      }

      day.addEventListener('click', function (selectedDate) {
        return function () {
          if (selectedDate.getMonth() !== visibleMonth.getMonth()) {
            visibleMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
            render();
          }
          if (unlocked) {
            var local = selectedDate.getFullYear() + '-' + pad(selectedDate.getMonth() + 1) + '-' + pad(selectedDate.getDate()) + 'T09:00';
            eventForm.elements.start.value = local;
            eventForm.elements.end.value = local.replace('T09:00', 'T10:00');
            eventForm.elements.title.focus();
          }
        };
      }(date));
      grid.appendChild(day);
    }
  }

  function render() {
    renderCalendar();
    renderList();
  }

  document.getElementById('prev-month').addEventListener('click', function () {
    visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
    render();
  });
  document.getElementById('next-month').addEventListener('click', function () {
    visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
    render();
  });
  document.getElementById('today-month').addEventListener('click', function () {
    visibleMonth = new Date();
    visibleMonth.setDate(1);
    visibleMonth.setHours(0, 0, 0, 0);
    render();
  });
  var detailDialog = document.getElementById('event-detail-dialog');
  var detailClose = document.getElementById('event-detail-close');
  if (detailClose) detailClose.addEventListener('click', function () { detailDialog.close(); });
  if (detailDialog) detailDialog.addEventListener('click', function (event) {
    if (event.target === detailDialog) detailDialog.close();
  });

  setUnlocked(unlocked);
  loadEvents();
})();
