// スマホ用ハンバーガーメニューの開閉
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getFirestore,
  doc,
  collection,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyDqVXBRQ0DCcoMN-GX-TvDvGOfODmhYH6Q",
  authDomain: "manaolana-e271b.firebaseapp.com",
  projectId: "manaolana-e271b",
  storageBucket: "manaolana-e271b.firebasestorage.app",
  messagingSenderId: "608069404042",
  appId: "1:608069404042:web:3aa47231db701716233473",
  measurementId: "G-QNJXJ8PG9K"
};

const counterApp = initializeApp(firebaseConfig, 'hope-counter');
const visitorAppsScriptUrl = 'https://script.google.com/macros/s/AKfycbyVyhKm0G616hhd1b1mvXszEm0KLyIWjOdyafRWwL_TdY2LAUICd4xpuMq9wa1pZB0S/exec';
const visitorRecaptchaSiteKey = '6LeNiD4uAAAAAPPKyapbdlHFIr5sHy5U-0Zrx8eA';
var visitorRecaptchaReady = null;

function getVisitorRecaptchaToken() {
  if (!visitorAppsScriptUrl || !visitorRecaptchaSiteKey) {
    return Promise.reject(new Error('Visitor application settings are incomplete'));
  }

  if (!visitorRecaptchaReady) {
    visitorRecaptchaReady = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://www.google.com/recaptcha/api.js?render=' + encodeURIComponent(visitorRecaptchaSiteKey);
      script.async = true;
      script.defer = true;
      script.onload = function () {
        if (!window.grecaptcha) {
          reject(new Error('reCAPTCHA did not initialize'));
          return;
        }
        window.grecaptcha.ready(resolve);
      };
      script.onerror = function () {
        reject(new Error('Could not load reCAPTCHA'));
      };
      document.head.appendChild(script);
    });
  }

  return visitorRecaptchaReady.then(function () {
    return new Promise(function (resolve, reject) {
      window.grecaptcha.ready(function () {
        window.grecaptcha.execute(visitorRecaptchaSiteKey, { action: 'visitor_application' })
          .then(resolve)
          .catch(reject);
      });
    });
  });
}

function sendVisitorApplicationToScript(payload, recaptchaToken) {
  return new Promise(function (resolve, reject) {
    var randomBytes = new Uint8Array(16);
    window.crypto.getRandomValues(randomBytes);
    var nonce = Array.from(randomBytes, function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
    var frame = document.createElement('iframe');
    var requestForm = document.createElement('form');
    var frameName = 'visitor-application-' + nonce;
    var timeout = window.setTimeout(function () {
      finish(new Error('Visitor application request timed out'));
    }, 30000);

    frame.name = frameName;
    frame.title = '申込送信結果';
    frame.style.display = 'none';
    requestForm.method = 'POST';
    requestForm.action = visitorAppsScriptUrl;
    requestForm.target = frameName;
    requestForm.enctype = 'application/x-www-form-urlencoded';
    requestForm.style.display = 'none';

    [
      ['payload', JSON.stringify(payload)],
      ['recaptchaToken', recaptchaToken],
      ['nonce', nonce]
    ].forEach(function (entry) {
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = entry[0];
      input.value = entry[1];
      requestForm.appendChild(input);
    });

    function finish(error, result) {
      window.clearTimeout(timeout);
      window.removeEventListener('message', handleMessage);
      if (requestForm.parentNode) requestForm.parentNode.removeChild(requestForm);
      if (frame.parentNode) frame.parentNode.removeChild(frame);
      if (error) reject(error);
      else resolve(result);
    }

    function handleMessage(event) {
      if ((event.origin !== 'https://script.google.com' && !event.origin.endsWith('.googleusercontent.com')) ||
          !event.data || event.data.type !== 'bni-visitor-application-response' ||
          event.data.nonce !== nonce) {
        return;
      }
      finish(null, {
        success: event.data.success === true,
        errorCode: typeof event.data.errorCode === 'string' ? event.data.errorCode : '',
        stage: typeof event.data.stage === 'string' ? event.data.stage : ''
      });
    }

    window.addEventListener('message', handleMessage);
    document.body.appendChild(frame);
    document.body.appendChild(requestForm);
    requestForm.submit();
  });
}

const counterDb = getFirestore(counterApp);
const hopeCounterRef = doc(counterDb, 'globalStats', 'hopeCounter');
const hopeCounterElement = document.getElementById('logo-animation-counter');

function renderHopeCount(count) {
  if (!hopeCounterElement) return;
  var safeCount = Number.isFinite(count) && count >= 0 ? count : 0;
  hopeCounterElement.textContent = safeCount.toLocaleString('ja-JP') + ' 希望';
  hopeCounterElement.setAttribute('aria-label', '全体の希望カウンター：' + safeCount.toLocaleString('ja-JP') + '回');
}

onSnapshot(hopeCounterRef, function (snapshot) {
  renderHopeCount(snapshot.exists() ? snapshot.data().count : 0);
}, function () {
  renderHopeCount(0);
});

async function incrementHopeCount() {
  try {
    await runTransaction(counterDb, async function (transaction) {
      var snapshot = await transaction.get(hopeCounterRef);
      var count = snapshot.exists() ? Number(snapshot.data().count || 0) : 0;
      transaction.set(hopeCounterRef, {
        count: count + 1,
        updatedAt: serverTimestamp()
      }, { merge: true });
    });
  } catch (error) {
    // ネットワークやルール拒否時もページ表示を継続
  }
}

window.incrementHopeCounter = incrementHopeCount;
incrementHopeCount();

(function () {
  var btn = document.querySelector('.menu-toggle');
  var nav = document.getElementById('gnav');
  if (!btn || !nav) return;

  function setOpen(open) {
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
    nav.classList.toggle('is-open', open);
  }

  btn.addEventListener('click', function () {
    setOpen(btn.getAttribute('aria-expanded') !== 'true');
  });

  // メニュー内のリンクを押したら閉じる
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setOpen(false);
  });

  // Escキーで閉じる
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setOpen(false);
  });

  // PC幅に戻ったら状態をリセット
  window.matchMedia('(min-width: 901px)').addEventListener('change', function (mq) {
    if (mq.matches) setOpen(false);
  });
})();

// Show the back-to-top button after scrolling and hide it at the page top.
(function () {
  var button = document.querySelector('.back-to-top');
  if (!button) return;

  function updateVisibility() {
    button.classList.toggle('is-visible', window.scrollY > 120);
  }

  window.addEventListener('scroll', updateVisibility, { passive: true });
  updateVisibility();

  button.addEventListener('click', function () {
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  });
})();

// Search text in the page and move through highlighted matches.
(function () {
  var form = document.querySelector('.site-search');
  var input = document.getElementById('site-search-input');
  var status = form && form.querySelector('.site-search__status');
  var content = document.body;
  if (!form || !input || !status || !content) return;

  var matches = [];
  var currentIndex = -1;
  var currentQuery = '';

  function clearMatches() {
    matches.forEach(function (match) {
      if (match.parentNode) {
        var parent = match.parentNode;
        parent.replaceChild(document.createTextNode(match.textContent), match);
        parent.normalize();
      }
    });
    matches = [];
    currentIndex = -1;
  }

  function setCurrentMatch(index) {
    if (!matches.length) return;
    currentIndex = (index + matches.length) % matches.length;
    matches.forEach(function (match, matchIndex) {
      match.classList.toggle('is-current', matchIndex === currentIndex);
    });
    var hiddenSection = matches[currentIndex].parentElement.closest('[hidden]');
    if (hiddenSection) {
      var toggle = document.querySelector('[aria-controls="' + hiddenSection.id + '"]');
      if (toggle) toggle.click();
    }
    matches[currentIndex].scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center'
    });
    status.textContent = matches.length + '件見つかりました（' + (currentIndex + 1) + '/' + matches.length + '）';
  }

  function search(query) {
    clearMatches();
    currentQuery = query;
    if (!query) {
      status.textContent = '検索する文字を入力してください。';
      return;
    }

    var pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    var walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var parent = node.parentElement;
        if (!parent || !node.nodeValue.trim() ||
            parent.closest('.site-header, script, style, noscript, template, audio[hidden], [aria-hidden="true"]')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var textNodes = [];
    var node;
    while ((node = walker.nextNode())) textNodes.push(node);

    textNodes.forEach(function (textNode) {
      var text = textNode.nodeValue;
      var fragment = document.createDocumentFragment();
      var lastIndex = 0;
      var match;
      pattern.lastIndex = 0;
      while ((match = pattern.exec(text))) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
        var mark = document.createElement('mark');
        mark.className = 'search-match';
        mark.textContent = match[0];
        fragment.appendChild(mark);
        matches.push(mark);
        lastIndex = match.index + match[0].length;
      }
      if (matches.length && lastIndex > 0) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
        textNode.replaceWith(fragment);
      }
    });

    if (!matches.length) {
      status.textContent = '「' + query + '」は見つかりませんでした。';
      return;
    }
    setCurrentMatch(0);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var query = input.value.trim();
    if (query && query === currentQuery && matches.length) {
      setCurrentMatch(currentIndex + 1);
      return;
    }
    search(query);
  });

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && matches.length && input.value.trim() === currentQuery) {
      event.preventDefault();
      setCurrentMatch(currentIndex + (event.shiftKey ? -1 : 1));
    }
  });

  input.addEventListener('input', function () {
    if (input.value.trim() !== currentQuery) {
      clearMatches();
      currentQuery = '';
      status.textContent = '';
    }
  });
})();

// ポッドキャストの音源は再生操作まで読み込まない
(function () {
  var button = document.querySelector('.origin__play');
  var player = document.getElementById('origin-player');
  if (!button || !player) return;

  button.addEventListener('click', function () {
    if (!player.src) {
      player.src = button.dataset.audioSrc;
      player.load();
    }
    player.hidden = false;
    button.hidden = true;
    player.play().catch(function () {
      // ブラウザの自動再生制限時は表示された再生バーから操作可能
    });
  });
})();

// BNIの沿革を開閉
(function () {
  var button = document.querySelector('.history__toggle');
  var more = document.getElementById('history-more');
  if (!button || !more) return;

  button.addEventListener('click', function () {
    var expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    more.hidden = !expanded;
    button.innerHTML = expanded ? '沿革を閉じる <span aria-hidden="true">▾</span>' : '残り20件の沿革をすべて見る <span aria-hidden="true">▾</span>';
  });
})();

// BNIミッションのコアバリューを開閉
(function () {
  var button = document.querySelector('.mission__toggle');
  var more = document.getElementById('mission-more');
  if (!button || !more) return;

  button.addEventListener('click', function () {
    var expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    more.hidden = !expanded;
    button.innerHTML = expanded ? 'Close Core Values <span aria-hidden="true">▾</span>' : 'Explore Our Core Values <span aria-hidden="true">▾</span>';
  });
})();

// スクロール終端へ到達するたび、フッターを上から下へ波で見せる
(function () {
  var footer = document.querySelector('.site-footer');
  var reveal = footer && footer.querySelector('.footer-ocean-reveal');
  if (!footer || !reveal) return;

  reveal.querySelectorAll('.sea-creature').forEach(function (creature) {
    var angle = Math.random() * Math.PI * 2;
    var distance = 70 + Math.random() * 150;
    creature.style.setProperty('--creature-duration', (1.2 + Math.random() * 1.4) + 's');
    creature.style.setProperty('--creature-delay', (.1 + Math.random() * .4) + 's');
    creature.style.setProperty('--creature-drift', (Math.cos(angle) * distance) + 'px');
    creature.style.setProperty('--creature-rise', (Math.sin(angle) * distance) + 'px');
    creature.style.setProperty('--creature-rotate', ((Math.random() - .5) * 50) + 'deg');
    creature.style.setProperty('--creature-end-rotate', ((Math.random() - .5) * 100) + 'deg');
  });

  var foam = reveal.querySelector('.footer-ocean-reveal__foam');
  for (var i = 0; i < 1000; i++) {
    var bubble = document.createElement('i');
    bubble.className = 'footer-bubble';
    bubble.style.setProperty('--bubble-x', (Math.random() * 100) + '%');
    bubble.style.setProperty('--bubble-size', (3 + Math.random() * 12) + 'px');
    bubble.style.setProperty('--bubble-delay', (Math.random() * .35) + 's');
    bubble.style.setProperty('--bubble-drift', ((Math.random() - .5) * 90) + 'px');
    if (foam) foam.appendChild(bubble);
  }

  var wasAtEnd = false;
  var waveTimer;
  function randomWaveShape() {
    var points = ['0% 46%'];
    for (var point = 1; point < 13; point++) {
      var x = Math.round(point * 100 / 12);
      var y = Math.round(24 + Math.random() * 30);
      points.push(x + '% ' + y + '%');
    }
    points.push('100% 100%', '0% 100%');
    return 'polygon(' + points.join(',') + ')';
  }
  function playAtScrollEnd() {
    var distance = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
    var atEnd = distance <= 8;
    if (!atEnd || wasAtEnd) {
      wasAtEnd = atEnd;
      return;
    }
    wasAtEnd = true;
    window.clearInterval(waveTimer);
    var foam = reveal.querySelector('.footer-ocean-reveal__foam');
    if (foam) {
      foam.style.clipPath = randomWaveShape();
      waveTimer = window.setInterval(function () {
        foam.style.clipPath = randomWaveShape();
      }, 140);
      window.setTimeout(function () { window.clearInterval(waveTimer); }, 2400);
    }
    reveal.classList.remove('is-open', 'creatures-visible');
    void reveal.offsetWidth;
    reveal.classList.add('creatures-visible');
    window.setTimeout(function () {
      reveal.classList.add('is-open');
    }, 500);
  }
  window.addEventListener('scroll', playAtScrollEnd, { passive: true });
  window.addEventListener('resize', playAtScrollEnd);
})();

// 波が引いた後、星を持った人物がサーフィンしてロゴに着地する
(function () {
  var logoWrap = document.querySelector('.hero__logo-wrap');
  var logo = logoWrap && logoWrap.querySelector('.hero__logo');
  if (!logoWrap || !logo) return;

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  logoWrap.classList.add('is-awaiting-surfer');
  logoWrap.setAttribute('role', 'button');
  logoWrap.setAttribute('tabindex', '0');
  logoWrap.setAttribute('aria-label', 'トップ画像のサーフィン演出を再生');
  var surfer = document.createElement('img');
  surfer.src = 'images/logo-surfer.png';
  surfer.alt = '';
  surfer.setAttribute('aria-hidden', 'true');
  var startTimer;
  var landingTimer;
  var flight;

  function playSurfer() {
    window.clearTimeout(startTimer);
    window.clearTimeout(landingTimer);
    if (flight) flight.cancel();
    if (surfer.parentNode) surfer.parentNode.removeChild(surfer);
    logoWrap.classList.remove('is-surfer-arrived');
    logoWrap.classList.add('is-awaiting-surfer');

    var rect = logo.getBoundingClientRect();
    var surferSize = Math.max(150, rect.width * .7);
    var endX = rect.left + rect.width * .15;
    var endY = rect.top - rect.height * .01;
    var startX = window.innerWidth + surferSize * .1;
    var startY = Math.min(window.innerHeight - surferSize * .78, rect.top + rect.height * .62);
    surfer.className = 'hero-surfer';
    surfer.style.setProperty('--surfer-size', surferSize + 'px');
    document.body.appendChild(surfer);

    flight = surfer.animate([
      { transform: 'translate3d(' + startX + 'px,' + startY + 'px,0) rotate(-13deg) scale(.78)', opacity: 0 },
      { transform: 'translate3d(' + (startX - window.innerWidth * .18) + 'px,' + (startY - 34) + 'px,0) rotate(-7deg) scale(.84)', opacity: 1, offset: .14 },
      { transform: 'translate3d(' + (endX + (startX - endX) * .54) + 'px,' + (startY + 18) + 'px,0) rotate(8deg) scale(.9)', opacity: 1, offset: .42 },
      { transform: 'translate3d(' + (endX + (startX - endX) * .22) + 'px,' + (endY - 42) + 'px,0) rotate(-5deg) scale(.96)', opacity: 1, offset: .72 },
      { transform: 'translate3d(' + (endX + 8) + 'px,' + (endY - 8) + 'px,0) rotate(-1deg) scale(.995)', opacity: 1, offset: .86 },
      { transform: 'translate3d(' + (endX + 2) + 'px,' + (endY - 2) + 'px,0) rotate(0deg) scale(1)', opacity: .72, offset: .98 },
      { transform: 'translate3d(' + endX + 'px,' + endY + 'px,0) rotate(0deg) scale(1)', opacity: 0 }
    ], {
      duration: 3400,
      easing: 'cubic-bezier(.2,.72,.18,1)',
      fill: 'forwards'
    });
    var currentFlight = flight;

    // 着地少し前から完成ロゴを重ね、両者をクロスフェードさせる
    landingTimer = window.setTimeout(function () {
      if (flight !== currentFlight) return;
      logoWrap.classList.remove('is-awaiting-surfer');
      logoWrap.classList.add('is-surfer-arrived');
      surfer.classList.add('is-landing');
    }, 1760);

    currentFlight.onfinish = function () {
      if (flight !== currentFlight) return;
      if (surfer.parentNode) surfer.parentNode.removeChild(surfer);
      flight = null;
    };
  }

  logoWrap.addEventListener('click', function () {
    window.incrementHopeCounter();
    playSurfer();
  });
  logoWrap.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    window.incrementHopeCounter();
    playSurfer();
  });
  startTimer = window.setTimeout(playSurfer, 2750);
})();

// 役職・メンバー情報を一元化し、追加分も含めて指定順に描画
(function () {
  var people = {
    watanabe: { photo: 'member-01.png', name: '渡辺 将基', kana: 'わたなべ まさき', company: '株式会社大向電設', category: '商工業施設電気工事', url: 'https://taiko-densetsu.com/', text: '「遊ざる者、働くべからず」をモットーに、栃木県那須塩原市・山形県新庄市で電気工事店を営んでおります。電気工事は難しいですよね？節電をやる？補助金は使える？小さなことでも、一度ご相談ください。', contact: '電気設備工事・エアコン工事' },
    ohashiTomoko: { photo: 'member-04.png', name: '大橋 智子', kana: 'おおはし ともこ', company: '行政書士大橋智子事務所', category: '夢をかなえるまちづくり行政書士', url: 'https://tomoko-dreamtown.jp/', text: '相続・遺言・終活を中心に、任意後見・死後事務など、人生の「もしも」に備えるお手伝いをしています。親の相続が心配な方、遺言を書いておきたい方、ひとり暮らしの将来が不安な方など、家族のこれからを考え始めた方をご紹介ください。', contact: 'カフェやサロン・飲食店、福祉・介護事業・保育施設、建設業' },
    watanabeShota: { photo: 'member-06.png', name: '渡部 翔大', kana: 'わたなべ しょうた', company: 'ファイナンシャルアドバイザー', category: '証券業', url: 'https://www.jw-advisers.co.jp/', text: '豊かな暮らしを実現するための頼れる伴走者として、お客様に常に寄り添い、将来ビジョンに沿った資産運用・資産保全・お金に関する問題全体に的確なソリューションを提供いたします。', contact: '公認会計士・税理士・不動産業・銀行員・信託銀行員' },
    suga: { photo: 'member-02.png', name: '須賀 修一', kana: 'すが しゅういち', company: '株式会社須賀建設', category: '高性能住宅新築リフォーム', url: 'https://sugakensetsu.jp/', text: '冬暖かく夏涼しい。そんな高性能で快適な家に住んでみませんか？新築はもちろん、リフォームでも実現できます。地熱利用２４時間換気で空気もキレイに、おうち時間の充実ならお任せください。', contact: '保険代理店・ファイナンシャルプランナー' },
    shiraishi: { photo: 'member-08.png', name: '白石 龍馬', kana: 'しらいし りょうま', company: '株式会社番町投資不動産', category: '不動産トータルコーディネーター', url: 'https://bancho-toushi.co.jp/', text: '不動産を通じて、お客様の資産を最適化。ヒアリングから人生設計、金融機関開拓、物件選定、建築設計、管理、アフターフォロー、相続・資産継承まで一気通貫で展開しています。', contact: '住宅販売・士業・FP・保険業・IFA等' },
    inaba: { photo: 'member-07.png', name: '稲葉 俊桓', kana: 'いなば としゆき', company: '稲葉塗装工業株式会社', category: '建築・塗装', url: 'http://inabatosou.com/', text: '『塗装明るい街くり』塗装実績1300棟以上！最先端ハイグレード塗装を安心価格にてご提案します。', contact: '工務店・建設業・不動産業・工場・企業' },
    ijima: { photo: 'member-05.png', name: '飯島 諸', kana: 'いいじま りょう', company: '合同会社ライーブ', category: '残置物撤去', url: 'https://lit.link/uPYRV0vMhvZKXqU7Tdzq6Gk0AP52', text: '残置物撤去、引越しに伴う付帯業務をノンストップで行い、価格・スピード感・窓口統一の安心感をご提供します。', contact: '不動産業・士業・解体業' },
    hashimoto: { photo: 'member-10.png', name: '橋本 悟志', kana: 'はしもと さとし', company: 'タイガーワークス', category: '便利屋', url: 'https://r.goope.jp/tigerworks', text: '電気・ガス・水道インフラや医療系資格も多数持っている買取もできる便利屋です。小さなことから大きなことまで、どんなことでもお気軽にご相談下さい。', contact: '電気・水道・ガス工事・買取・仕入れ・解体・片付け・遺品整理・医療機器メンテナンス' },
    kawata: { photo: 'member-11.png', name: '川田 裕祥', kana: 'かわた ゆうしょう', company: 'エルライズ株式会社', category: '業務改善ITサービス', url: 'https://elrise.co.jp', text: '企業や組織課題に対し、テクノロジー力で柔軟かつ実践的なソリューションを提供しています。経験豊富なエンジニア人材をチーム一員としてご提案・ご提供しています。', contact: '経営コンサルタント・中小企業診断士・ITコンサルタント・OA機器・複合機販売・法人保険営業' },
    ohashiTakao: { photo: 'member-03.png', name: '大橋 孝生', kana: 'おおはし たかお', company: '株式会社エース', category: '内装仕上業', url: 'https://www.as-interior.com/', text: '高い技術力と、どんな内装工事にも対応できる幅広い対応力が強みです。技術を最大限に活かした施工で、お客様に信頼とご満足をお届けします。', contact: '不動産屋・事務機器販売店・元請建設業者・そこぬけ楽しい人' },
    ayabe: { photo: 'member-09.png', name: '綾部 篤', kana: 'あやべ あつし', company: 'ファームリンク株式会社', category: '野菜EC販売', url: 'https://qr.paps.jp/zbiPq', text: 'ネット販売を通じてこだわり食材を安心してご購入いただける環境を提供しています。新商品の販売先や販売戦略・市場調査のご相談も承ります。', contact: 'スーパーバイヤー・飲食店経営者・食品製造業者・食品生産者・OEM製造業' },
    ueda: { photo: 'Ueda-Yuto.jpg', name: '上田 雄大', kana: 'うえだ ゆうと', company: '株式会社ワンダフルライフ', category: 'ファイナンシャルプランナー', url: 'https://w-life.co', text: '資産運用を中心に、固定費や保険の見直しを通じて、お客様の夢や目標の実現をサポートしています。大切なのは「何のために資産運用をするのか」。運用の目的が明確でない方や、将来のお金に漠然とした不安を抱えている方をサポートします。', contact: 'ブライダル関係・不動産業・教育関係・車のディーラー' }
  };
  var leadership = [['プレジデント','watanabe'],['バイスプレジデント','ohashiTomoko'],['書記兼会計','watanabeShota'],['エデュケーションコーディネーター','suga']];
  var support = [['ビジターホストコーディネーター、メンターコーディネーター','shiraishi'],['グロースコーディネーター','hashimoto'],['WEBマスター','kawata'],['イベント委員長','inaba'],['BCP委員','ijima'],['推薦のことば担当','watanabeShota'],['ビジターホスト','ueda']];
  var membership = [['メンバーシップ委員評価担当','ayabe'],['メンバーシップ委員規定運用担当','hashimoto'],['メンバーシップ委員審査担当','ohashiTakao'],['メンバーシップ委員ディベロップメント担当','inaba']];
  function officer(pair) { var p = people[pair[1]], li = document.createElement('li'); li.className = 'officer'; li.innerHTML = '<div class="photo"><img src="images/' + p.photo + '" alt="' + pair[0] + ' ' + p.name + '" width="136" height="136"></div><p class="officer__role">' + pair[0] + '</p><p class="officer__name">' + p.name + '</p><p class="officer__company">' + p.company + '<br>' + p.category + '</p>' + (p.url ? '<a class="officer__link" href="' + p.url + '" target="_blank" rel="noopener noreferrer">ホームページ</a>' : '') + '<p class="officer__text js-read-more-text">' + p.text + '<br><span class="contact-list-label">コンタクトリスト</span><br>' + p.contact + '</p><button class="read-more js-read-more" type="button" aria-expanded="false">もっと読む</button>'; return li; }
  var groups = document.querySelectorAll('#team .officer-grid');
  [leadership, support, membership].forEach(function (list, i) { if (!groups[i]) { var g = document.createElement('div'); g.className = 'group'; g.innerHTML = '<div class="group-label"><h3>' + ['リーダーシップチーム','サポートチーム','メンバーシップ委員会'][i] + '</h3></div><ul class="officer-grid"></ul>'; document.querySelector('#team .container').appendChild(g); groups = document.querySelectorAll('#team .officer-grid'); } groups[i].replaceChildren.apply(groups[i], list.map(officer)); });
  var cats = { 'cat-food': ['ayabe'], 'cat-realestate': ['suga','ohashiTakao','watanabe','shiraishi','inaba'], 'cat-finance': ['watanabeShota','ueda'], 'cat-health': ['ijima'], 'cat-business': ['ohashiTomoko','hashimoto','kawata'] };
  Object.keys(cats).forEach(function (id) {
    var grid = document.querySelector('#' + id + ' .member-grid');
    if (!grid) return;
    grid.replaceChildren.apply(grid, cats[id].map(function (key) {
      var p = people[key], li = document.createElement('li');
      li.className = 'member';
      li.dataset.homepage = p.url || '';
      li.innerHTML = '<div class="member__head"><div class="photo"><img src="images/' + p.photo + '" alt="' + p.name + ' ' + p.category + '" width="136" height="136"></div><div class="member__info"><span class="member__tag">' + p.category + '</span><p class="member__name">' + p.name + '</p><p class="member__company">' + p.company + '</p></div></div><p class="member__text">' + p.text + '<br><span class="contact-list-label">コンタクトリスト</span><br>' + p.contact + '</p>';
      return li;
    }));
  });
  var homepageSnapshots = {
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
    'https://qr.paps.jp/zbiPq': 'ayabe-store.jpg',
    'https://lit.link/uPYRV0vMhvZKXqU7Tdzq6Gk0AP52': 'ijima-laeeb-20261130.jpg'
  };
  document.querySelectorAll('#members .member').forEach(function (card) {
    var homepageUrl = card.dataset.homepage;
    var imageName = homepageUrl && homepageSnapshots[homepageUrl];
    if (!homepageUrl || !imageName) return;
    var widePreview = imageName === 'suga-construction.jpg';

    var company = card.querySelector('.member__company, .officer__company');
    var preview = document.createElement('a');
    preview.className = 'homepage-snapshot' + (widePreview ? ' homepage-snapshot--wide' : '');
    preview.href = homepageUrl;
    preview.target = '_blank';
    preview.rel = 'noopener noreferrer';
    preview.setAttribute('aria-label', company.textContent.trim() + 'のホームページを開く');

    var image = document.createElement('img');
    image.src = 'images/homepage-snapshots/' + imageName;
    image.alt = company.textContent.trim() + (imageName === 'suga-construction.jpg' ? 'ホームページのメインビジュアル' : 'のホームページスナップショット');
    image.width = 480;
    image.height = 270;
    image.loading = 'lazy';

    var label = document.createElement('span');
    label.textContent = 'サイトをプレビュー';
    preview.append(image, label);
    card.querySelector('.member__text').insertAdjacentElement('beforebegin', preview);
  });
  document.querySelectorAll('.js-read-more').forEach(function (button) { button.addEventListener('click', function () { var text = button.previousElementSibling; var expanded = text.classList.toggle('is-expanded'); button.setAttribute('aria-expanded', String(expanded)); button.textContent = expanded ? '閉じる' : 'もっと読む'; }); });
})();

// 写真差し替え用のダミーファイル名を各写真枠に付与
(function () {
  var photos = document.querySelectorAll('.photo');

  photos.forEach(function (photo, index) {
    var fileName = 'member-' + String(index + 1).padStart(2, '0') + '.jpg';
    photo.setAttribute('data-photo', fileName);
  });
})();

// ヒーローロゴの星に、控えめなきらめきを重ねる
(function () {
  var wraps = document.querySelectorAll('.sparkle-logo-wrap');
  if (!wraps.length) return;

  // ロゴの星がある上部の領域に、位置とタイミングをずらした光を配置
  var sparkles = [
    { x: 49, y: 5, size: 18, delay: 0 },
    { x: 56, y: 8, size: 13, delay: .18 },
    { x: 45, y: 11, size: 11, delay: .36 },
    { x: 61, y: 4, size: 10, delay: .55 },
    { x: 40, y: 7, size: 8, delay: .73 },
    { x: 66, y: 10, size: 9, delay: .91 },
    { x: 52, y: 14, size: 7, delay: .12 },
    { x: 37, y: 13, size: 6, delay: .29 },
    { x: 70, y: 6, size: 7, delay: .47 },
    { x: 47, y: 2, size: 6, delay: .64 },
    { x: 59, y: 14, size: 6, delay: .82 },
    { x: 43, y: 16, size: 5, delay: 1 }
  ];

  wraps.forEach(function (wrap) {
    sparkles.forEach(function (sparkle) {
      var star = document.createElement('span');
      star.className = 'logo-sparkle';
      star.setAttribute('aria-hidden', 'true');
      star.style.setProperty('--sparkle-x', sparkle.x + '%');
      star.style.setProperty('--sparkle-y', sparkle.y + '%');
      star.style.setProperty('--sparkle-size', (sparkle.size * 1.5) + 'px');
      star.style.setProperty('--sparkle-delay', sparkle.delay + 's');
      wrap.appendChild(star);
    });
  });
})();

// 初回ロード時に海の波が画面を上へ流れてページを見せる
(function () {
  if (!document.getElementById('wave-noise')) {
    var defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.setAttribute('aria-hidden', 'true');
    defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    defs.innerHTML = '<filter id="wave-noise" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.045" numOctaves="3" seed="7" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="18" xChannelSelector="R" yChannelSelector="G"/></filter>';
    document.body.appendChild(defs);
  }
  var overlay = document.createElement('div');
  overlay.className = 'ocean-reveal';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = '<span class="ocean-reveal__swell"></span><span class="ocean-reveal__foam"></span><span class="ocean-reveal__spray"></span><div class="top-sea-creatures" aria-hidden="true">🐬 🐢 🦑 🦐 ⭐ 🐴 🐚 🛸 🐙 🐡</div>';
  document.body.appendChild(overlay);

  var topCreatures = overlay.querySelector('.top-sea-creatures');
  topCreatures.textContent = '';
  ['🐬','🐢','🦑','🦐','⭐','𓆝','🐚','𓆟','🐙','🐡'].forEach(function (icon) {
    var creature = document.createElement('span');
    creature.textContent = icon;
    creature.className = 'top-sea-creature';
    var angle = Math.random() * Math.PI * 2;
    var distance = 70 + Math.random() * 170;
    creature.style.setProperty('--creature-x', (8 + Math.random() * 84) + '%');
    creature.style.setProperty('--creature-y', (24 + Math.random() * 55) + '%');
    creature.style.setProperty('--creature-size', (2.2 + Math.random() * 3.6) + 'rem');
    creature.style.setProperty('--creature-delay', (.1 + Math.random() * .4) + 's');
    creature.style.setProperty('--creature-duration', (1.2 + Math.random() * 1.2) + 's');
    creature.style.setProperty('--creature-drift-x', (Math.cos(angle) * distance) + 'px');
    creature.style.setProperty('--creature-drift-y', (Math.sin(angle) * distance) + 'px');
    topCreatures.appendChild(creature);
  });

  var foam = overlay.querySelector('.ocean-reveal__foam');
  function randomTopWaveShape() {
    var points = ['0% 46%'];
    for (var point = 1; point < 13; point++) {
      var x = Math.round(point * 100 / 12);
      var y = Math.round(20 + Math.random() * 34);
      points.push(x + '% ' + y + '%');
    }
    points.push('100% 100%', '0% 100%');
    return 'polygon(' + points.join(',') + ')';
  }
  var topWaveTimer = window.setInterval(function () {
    if (foam) foam.style.clipPath = randomTopWaveShape();
  }, 140);
  window.setTimeout(function () { window.clearInterval(topWaveTimer); }, 2600);
  overlay.classList.add('creatures-visible');
  window.setTimeout(function () { overlay.classList.add('is-open'); }, 500);

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    overlay.classList.add('ocean-reveal--reduced');
  }

  window.setTimeout(function () {
    overlay.classList.add('is-complete');
    window.setTimeout(function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, reducedMotion ? 500 : 2600);
  }, 40);
})();

// ビジター見学申込フォーム
(function () {
  var dialog = document.getElementById('visitor-dialog');
  var form = document.getElementById('visitor-form');
  var eventList = document.getElementById('visitor-event-list');
  var eventStatus = document.getElementById('visitor-event-status');
  var eventScrollUp = document.getElementById('visitor-event-scroll-up');
  var eventScrollDown = document.getElementById('visitor-event-scroll-down');
  var success = document.getElementById('visitor-success');
  var submitError = document.getElementById('visitor-submit-error');
  var closeButton = dialog && dialog.querySelector('.visitor-dialog__close');
  var submitButton = form && form.querySelector('button[type="submit"]');
  var isSubmitting = false;
  var visitorFailureMessages = {
    invalid_event: '参加希望日を選び直してから、もう一度送信してください。',
    invalid_name: 'お名前を確認してください。空欄や文字数超過がないかご確認ください。',
    invalid_kana: 'ふりがなを確認してください。空欄や文字数超過がないかご確認ください。',
    invalid_company: '会社名・屋号を確認してください。空欄や文字数超過がないかご確認ください。',
    invalid_title: '役職の文字数をご確認ください。',
    invalid_business: '業種・お仕事の内容を確認してください。空欄や文字数超過がないかご確認ください。',
    invalid_email: 'メールアドレスの形式をご確認ください。',
    invalid_phone: '携帯電話番号を確認してください。空欄や文字数超過がないかご確認ください。',
    invalid_homepage: 'ホームページは「https://」または「http://」から入力してください。お持ちでない場合は「なし」と入力してください。',
    invalid_inviter: 'ご紹介者を選び直してください。',
    invalid_experience: 'BNIのご経験を選び直してください。',
    invalid_wantOther: '「その他」の入力を100文字以内にしてください。',
    invalid_message: 'ご質問・ご要望を2,000文字以内にしてください。',
    invalid_interests: 'つながりたい職種を選び直してください。',
    consent_required: '申込者本人の確認と個人情報の利用同意にチェックを入れてください。',
    invalid_application: '入力内容を確認して、もう一度送信してください。'
  };
  if (!dialog || !form || !eventList) return;

  function updateVisitorEventScrollButtons() {
    if (eventScrollUp) eventScrollUp.disabled = eventList.scrollTop <= 0;
    if (eventScrollDown) {
      eventScrollDown.disabled = eventList.scrollTop + eventList.clientHeight >= eventList.scrollHeight - 1;
    }
  }

  eventList.addEventListener('scroll', updateVisitorEventScrollButtons, { passive: true });
  if (eventScrollUp) {
    eventScrollUp.addEventListener('click', function () {
      eventList.scrollBy({ top: -Math.max(120, eventList.clientHeight * 0.75), behavior: 'smooth' });
    });
  }
  if (eventScrollDown) {
    eventScrollDown.addEventListener('click', function () {
      eventList.scrollBy({ top: Math.max(120, eventList.clientHeight * 0.75), behavior: 'smooth' });
    });
  }

  function visitorMeetingOccursOn(item, date) {
    if (!item.start) return false;
    var start = new Date(item.start);
    if (Number.isNaN(start.getTime())) return false;
    var target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    var dateKey = target.getFullYear() + '-' + String(target.getMonth() + 1).padStart(2, '0') + '-' +
      String(target.getDate()).padStart(2, '0');
    if (target < startDay || (Array.isArray(item.excludedDates) && item.excludedDates.includes(dateKey))) {
      return false;
    }
    if (!item.repeat || item.repeat === 'なし') {
      return target.getTime() === startDay.getTime();
    }
    if (item.repeat === '毎日') return true;
    if (item.repeat === '毎週') return target.getDay() === startDay.getDay();
    if (item.repeat === '毎月') return target.getDate() === startDay.getDate();
    if (item.repeat === '毎年') {
      return target.getMonth() === startDay.getMonth() && target.getDate() === startDay.getDate();
    }
    return false;
  }

  function findUpcomingVisitorMeetings(items) {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var meetings = [];
    items.forEach(function (item) {
      if (!/定例(?:会|ミーティング)|チャプター.?ミーティング|chapter meeting/i.test(String(item.title || ''))) {
        return;
      }
      var start = new Date(item.start);
      if (Number.isNaN(start.getTime())) return;
      for (var offset = 0; offset <= 3650; offset++) {
        var date = new Date(today);
        date.setDate(date.getDate() + offset);
        if (!visitorMeetingOccursOn(item, date)) continue;
        var occurrenceStart = new Date(date);
        occurrenceStart.setHours(start.getHours(), start.getMinutes(), start.getSeconds(), 0);
        if (occurrenceStart >= now) meetings.push({ item: item, start: occurrenceStart });
      }
    });
    meetings.sort(function (a, b) { return a.start - b.start; });
    return meetings.slice(0, 10);
  }

  function renderVisitorMeetings(meetings) {
    eventList.textContent = '';
    if (!meetings.length) {
      if (eventStatus) eventStatus.textContent = '受付可能な定例会の日程がありません。';
      return;
    }
    meetings.forEach(function (meeting) {
      var date = meeting.start;
      var label = document.createElement('label');
      label.className = 'visitor-event';
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'event';
      var fullDate = date.toLocaleDateString('ja-JP', {
        year: 'numeric', month: 'long', day: 'numeric', weekday: 'short'
      });
      var timeLabel = '6:45〜8:30';
      radio.value = fullDate + ' ' + timeLabel;
      var strong = document.createElement('strong');
      strong.textContent = date.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
      var time = document.createElement('span');
      time.textContent = timeLabel;
      label.append(radio, strong, time);
      eventList.appendChild(label);
    });
    updateVisitorEventScrollButtons();
    if (eventStatus) eventStatus.textContent = '';
  }

  if (eventStatus) eventStatus.textContent = '定例会の日程を読み込み中…';
  getDocs(collection(counterDb, 'calendarEvents')).then(function (snapshot) {
    var meetings = findUpcomingVisitorMeetings(snapshot.docs.map(function (eventDoc) {
      return { id: eventDoc.id, ...eventDoc.data() };
    }));
    renderVisitorMeetings(meetings);
  }).catch(function (error) {
    console.error('Could not load visitor meeting dates:', error);
    if (eventStatus) eventStatus.textContent = '定例会の日程を読み込めませんでした。時間をおいて再度お試しください。';
  });

  function cleanName(element) {
    var clone = element.cloneNode(true);
    clone.querySelectorAll('rt').forEach(function (rubyText) {
      rubyText.remove();
    });
    return clone.textContent.trim().replace(/\s+/g, ' ');
  }

  function getNames(selectors) {
    var names = [];
    document.querySelectorAll(selectors).forEach(function (element) {
      var name = cleanName(element);
      if (!name || /^\[.+\]$/.test(name) || names.indexOf(name) !== -1) return;
      names.push(name);
    });
    return names;
  }

  var inviterSelect = form.elements.inviter;
  [
    { label: 'メンバー一覧', names: getNames('#members .member__name') },
    { label: 'サポーター一覧', names: getNames('#chapter-supporters .officer__name') },
    {
      label: 'ディレクター',
      names: getNames('.director__photo figcaption').map(function (name) {
        return name.replace(/^Director\s*/i, '').trim();
      })
    }
  ].forEach(function (group) {
    if (!group.names.length) return;
    var optgroup = document.createElement('optgroup');
    optgroup.label = group.label;
    group.names.forEach(function (name) {
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      optgroup.appendChild(option);
    });
    inviterSelect.appendChild(optgroup);
  });

  function openDialog() {
    if (form) form.hidden = false;
    if (success) success.hidden = true;
    if (submitError) submitError.textContent = '';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    window.requestAnimationFrame(updateVisitorEventScrollButtons);
  }

  document.querySelectorAll('.visitor-trigger').forEach(function (button) {
    button.addEventListener('click', openDialog);
  });

  var recruitButton = document.querySelector('.recruit .btn');
  if (recruitButton) {
    recruitButton.classList.add('visitor-trigger');
    recruitButton.addEventListener('click', function (event) {
      event.preventDefault();
      openDialog();
    });
  }

  if (closeButton) closeButton.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) dialog.close();
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (isSubmitting) return;
    var data = new FormData(form);
    var valid = true;

    if (submitError) submitError.textContent = '';
    form.querySelectorAll('[data-error-for]').forEach(function (error) {
      error.textContent = '';
    });
    form.querySelectorAll('.is-invalid').forEach(function (field) { field.classList.remove('is-invalid'); });

    function setError(name, message) {
      var error = form.querySelector('[data-error-for="' + name + '"]');
      if (error) error.textContent = message;
      valid = false;
    }

    ['name', 'kana', 'company', 'business', 'email', 'phone', 'homepage', 'inviter'].forEach(function (name) {
      var field = form.elements[name];
      if (!field || !field.value.trim()) {
        setError(name, '入力してください。');
        if (field) field.classList.add('is-invalid');
      }
    });

    if (!data.get('event')) setError('event', eventList.children.length
      ? '参加希望日を選択してください。'
      : '参加希望日を読み込めません。日程表示を確認してから、時間をおいて再度お試しください。');
    if (!data.get('experience')) setError('experience', 'BNIのご経験を選択してください。');
    if (!form.elements.selfEntry.checked) setError('selfEntry', '申込者本人であることにチェックを入れてください。');
    if (!form.elements.privacy.checked) setError('privacy', '個人情報の利用に同意してください。');

    var email = form.elements.email;
    if (email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
      setError('email', '正しいメールアドレスを入力してください。');
      email.classList.add('is-invalid');
    }
    if (!valid) {
      var firstError = form.querySelector('.visitor-error:not(:empty)');
      if (firstError) firstError.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    if (!visitorAppsScriptUrl || !visitorRecaptchaSiteKey) {
      if (submitError) submitError.textContent = 'Apps ScriptのURLとreCAPTCHA v3サイトキーの設定が未完了です。';
      return;
    }

    isSubmitting = true;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = '送信中…';
    }

    try {
      var payload = {
        event: data.get('event'),
        name: data.get('name'),
        kana: data.get('kana'),
        company: data.get('company'),
        title: data.get('title') || '',
        business: data.get('business'),
        email: data.get('email'),
        phone: data.get('phone'),
        homepage: data.get('homepage'),
        inviter: data.get('inviter'),
        experience: data.get('experience'),
        want: data.getAll('want'),
        wantOther: data.get('wantOther') || '',
        message: data.get('message') || '',
        selfEntry: form.elements.selfEntry.checked,
        privacy: form.elements.privacy.checked,
        website: data.get('website') || ''
      };
      var recaptchaToken = await getVisitorRecaptchaToken();
      var result = await sendVisitorApplicationToScript(payload, recaptchaToken);
      if (!result.success) {
        var failureDetails = [result.errorCode || 'unknown', result.stage || 'unknown stage'].join(', ');
        var failure = new Error('Visitor application email was not sent (' + failureDetails + ')');
        failure.code = result.errorCode;
        failure.stage = result.stage;
        throw failure;
      }

      form.hidden = true;
      if (success) success.hidden = false;
    } catch (error) {
      console.error('Visitor application submission failed:', error);
      if (submitError) {
        var errorCode = error && error.code;
        var errorStage = error && error.stage;
        if (errorCode === 'mail_delivery_failed' && errorStage === 'response_generation') {
          submitError.textContent = '送信後の結果確認で問題が発生しました。重複送信を避けるため、再送信前に運営へご確認ください。';
          return;
        }
        submitError.textContent = visitorFailureMessages[errorCode] ||
          '送信に失敗しました。申込内容は送信されていません。時間をおいて再度お試しください。';
      }
    } finally {
      isSubmitting = false;
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = '申し込む';
      }
    }
  });
})();
