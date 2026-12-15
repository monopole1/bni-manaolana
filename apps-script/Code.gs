const PROJECT_ID = 'manaolana-e271b';
const TOP_ADMIN_EMAIL = 'elrise.corp@gmail.com';
const ALLOWED_HOSTNAMES = ['monopole1.github.io'];
const EXPERIENCE_CHOICES = new Set([
  'はじめて',
  '他のチャプターを見学したことがある',
  '以前メンバーだった'
]);

function doPost(e) {
  const parameters = e && e.parameter ? e.parameter : {};
  const nonce = typeof parameters.nonce === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(parameters.nonce)
    ? parameters.nonce
    : '';
  let stage = 'request_validation';
  let rateLimitKey = '';
  let emailSent = false;

  try {
    if (!nonce) throw new Error('Invalid request token');

    stage = 'application_validation';
    const payload = JSON.parse(requireText_(parameters.payload, 12000, true));
    const recaptchaToken = requireText_(parameters.recaptchaToken, 4096, true);
    const application = validateApplication_(payload);
    stage = 'recaptcha_verification';
    verifyRecaptcha_(recaptchaToken);
    stage = 'rate_limit_check';
    rateLimitKey = reserveEmailRateLimit_(application.email);

    stage = 'admin_lookup';
    const recipients = getAdminRecipients_();
    stage = 'sender_check';
    if (Session.getEffectiveUser().getEmail().toLowerCase() !== TOP_ADMIN_EMAIL) {
      throw new Error('The Apps Script owner must be the Top Admin account');
    }

    const text = [
      'ビジター見学のお申し込み内容をお知らせします。',
      '',
      `参加希望日：${application.event}`,
      `お名前：${application.name}`,
      `ふりがな：${application.kana}`,
      `会社名・屋号：${application.company}`,
      `役職：${application.title || '未入力'}`,
      `業種・お仕事の内容：${application.business}`,
      `メールアドレス：${application.email}`,
      `携帯電話番号：${application.phone}`,
      `ホームページ：${application.homepage}`,
      `ご紹介者：${application.inviter}`,
      `BNIのご経験：${application.experience}`,
      `つながりたい職種：${[...application.want, ...(application.wantOther ? [application.wantOther] : [])].join('、') || 'なし'}`,
      `ご質問・ご要望：${application.message || 'なし'}`
    ].join('\n');

    const mailOptions = {
      name: 'BNI Mana’olana 見学申込',
      replyTo: application.email
    };
    const bccRecipients = new Set(recipients.slice(1).map((email) => email.toLowerCase()));
    if (application.email.toLowerCase() !== recipients[0].toLowerCase()) {
      bccRecipients.add(application.email.toLowerCase());
    }
    if (bccRecipients.size) mailOptions.bcc = Array.from(bccRecipients).join(',');
    stage = 'email_delivery';
    GmailApp.sendEmail(recipients[0], '【BNI Mana’olana】ビジター見学申し込み内容', text, mailOptions);
    emailSent = true;

    stage = 'response_generation';
    return responsePage_(nonce, true, '', stage);
  } catch (error) {
    if (rateLimitKey && !emailSent) releaseEmailRateLimit_(rateLimitKey);
    const errorCode = classifyVisitorError_(error, stage);
    console.error('Visitor application processing failed (' + errorCode + ', ' + stage + '): ' + String(error && error.message || error));
    return responsePage_(nonce, false, errorCode, stage);
  }
}

function classifyVisitorError_(error, stage) {
  const message = String(error && error.message || error);
  if (stage === 'admin_lookup') return 'admin_lookup_failed';
  if (message === 'Application rate limit reached') return 'rate_limited';
  if (message === 'The Apps Script owner must be the Top Admin account') return 'sender_account_mismatch';
  if (message.indexOf('reCAPTCHA') !== -1) return 'recaptcha_failed';
  if (message.indexOf('Firestore') !== -1 || message.indexOf('service account') !== -1) {
    return 'admin_lookup_failed';
  }
  const invalidField = message.match(/^Invalid application field: ([a-zA-Z]+)$/);
  if (invalidField) return 'invalid_' + invalidField[1];
  if (message === 'Required consent is missing') return 'consent_required';
  if (message === 'Invalid applicant email') return 'invalid_email';
  if (message === 'Invalid BNI experience choice') return 'invalid_experience';
  if (message === 'Invalid homepage URL') return 'invalid_homepage';
  if (message === 'Invalid networking interests') return 'invalid_interests';
  if (message.indexOf('Invalid') !== -1 || message.indexOf('Required') !== -1 ||
      message.indexOf('Honeypot') !== -1) {
    return 'invalid_application';
  }
  return 'mail_delivery_failed';
}

function authorizeVisitorMailer() {
  getAdminRecipients_();
}

function validateApplication_(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid application data');
  }
  if (data.website !== undefined && data.website !== '') {
    throw new Error('Honeypot was filled');
  }
  if (data.selfEntry !== true || data.privacy !== true) {
    throw new Error('Required consent is missing');
  }

  const application = {
    event: requireText_(data.event, 100, true, 'event'),
    name: requireText_(data.name, 100, true, 'name'),
    kana: requireText_(data.kana, 100, true, 'kana'),
    company: requireText_(data.company, 160, true, 'company'),
    title: requireText_(data.title, 100, false, 'title'),
    business: requireText_(data.business, 1500, true, 'business'),
    email: requireText_(data.email, 254, true, 'email'),
    phone: requireText_(data.phone, 40, true, 'phone'),
    homepage: requireText_(data.homepage, 500, true, 'homepage'),
    inviter: requireText_(data.inviter, 100, true, 'inviter'),
    experience: requireText_(data.experience, 100, true, 'experience'),
    want: data.want === undefined ? [] : data.want,
    wantOther: requireText_(data.wantOther, 100, false, 'wantOther'),
    message: requireText_(data.message, 2000, false, 'message')
  };

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(application.email)) {
    throw new Error('Invalid applicant email');
  }
  if (!EXPERIENCE_CHOICES.has(application.experience)) {
    throw new Error('Invalid BNI experience choice');
  }
  if (application.homepage !== 'なし' && !/^https?:\/\/[^\s]+$/i.test(application.homepage)) {
    throw new Error('Invalid homepage URL');
  }
  if (!Array.isArray(application.want) || application.want.length > 20 ||
      application.want.some((item) => typeof item !== 'string' || !item.trim() || item.length > 100)) {
    throw new Error('Invalid networking interests');
  }

  return application;
}

function requireText_(value, maxLength, required, fieldName) {
  const fieldError = fieldName ? 'Invalid application field: ' + fieldName : '';
  if (value === undefined || value === null) {
    if (!required) return '';
    throw new Error(fieldError || 'Required text is missing');
  }
  if (typeof value !== 'string') throw new Error(fieldError || 'Text value has an invalid type');

  const normalized = value.trim();
  if ((required && !normalized) || normalized.length > maxLength) {
    throw new Error(fieldError || 'Text value is empty or too long');
  }
  return normalized;
}

function verifyRecaptcha_(token) {
  const secret = PropertiesService.getScriptProperties().getProperty('RECAPTCHA_SECRET_KEY');
  if (!secret) throw new Error('RECAPTCHA_SECRET_KEY is not configured');

  const response = UrlFetchApp.fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'post',
    payload: { secret: secret, response: token },
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw new Error('reCAPTCHA verification request failed');

  const result = JSON.parse(response.getContentText());
  if (!result.success || result.action !== 'visitor_application' ||
      Number(result.score) < 0.5 || ALLOWED_HOSTNAMES.indexOf(result.hostname) === -1) {
    throw new Error('reCAPTCHA verification failed');
  }
}

function reserveEmailRateLimit_(email) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email.toLowerCase());
    const key = 'visitor-rate-' + digest.map((byte) => ((byte + 256) % 256).toString(16).padStart(2, '0')).join('');
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get(key) || 0);
    if (count >= 5) throw new Error('Application rate limit reached');
    cache.put(key, String(count + 1), 3600);
    return key;
  } finally {
    lock.releaseLock();
  }
}

function releaseEmailRateLimit_(key) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get(key) || 0);
    if (count > 0) cache.put(key, String(count - 1), 3600);
  } finally {
    lock.releaseLock();
  }
}

function getAdminRecipients_() {
  const recipients = new Set([TOP_ADMIN_EMAIL]);
  const oauthToken = getFirestoreAccessToken_();
  let pageToken = '';

  do {
    const query = pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '';
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/calendarAdmins?pageSize=100${query}`;
    const response = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + oauthToken },
      muteHttpExceptions: true
    });
    if (response.getResponseCode() !== 200) throw new Error('Could not read the Firestore admin list');

    const result = JSON.parse(response.getContentText());
    (result.documents || []).forEach((document) => {
      const email = String(
        document.fields && document.fields.email && document.fields.email.stringValue ||
        document.name.split('/').pop()
      ).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('The Firestore admin list contains an invalid email');
      }
      recipients.add(email);
    });
    pageToken = result.nextPageToken || '';
  } while (pageToken);

  if (recipients.size > 100) throw new Error('Too many email recipients');
  return Array.from(recipients);
}

function getFirestoreAccessToken_() {
  const properties = PropertiesService.getScriptProperties();
  const serviceAccountEmail = properties.getProperty('FIRESTORE_SERVICE_ACCOUNT_EMAIL');
  const privateKey = properties.getProperty('FIRESTORE_SERVICE_ACCOUNT_PRIVATE_KEY');
  if (!serviceAccountEmail || !privateKey) throw new Error('Firestore service account credentials are not configured');

  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64UrlEncodeText_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64UrlEncodeText_(JSON.stringify({
    iss: serviceAccountEmail,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: issuedAt,
    exp: issuedAt + 3600
  }));
  const unsignedToken = header + '.' + claims;
  const signature = Utilities.computeRsaSignature(
    Utilities.RsaAlgorithm.RSA_SHA_256,
    unsignedToken,
    privateKey.replace(/\\n/g, '\n')
  );
  const assertion = unsignedToken + '.' + base64UrlEncodeBytes_(signature);
  const response = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: assertion
    },
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw new Error('Could not authenticate the Firestore service account');

  const token = JSON.parse(response.getContentText()).access_token;
  if (typeof token !== 'string' || !token) throw new Error('Firestore access token was not returned');
  return token;
}

function base64UrlEncodeText_(value) {
  return Utilities.base64EncodeWebSafe(value, Utilities.Charset.UTF_8).replace(/=+$/g, '');
}

function base64UrlEncodeBytes_(value) {
  return Utilities.base64EncodeWebSafe(value).replace(/=+$/g, '');
}

function responsePage_(nonce, success, errorCode, stage) {
  const message = JSON.stringify({
    type: 'bni-visitor-application-response',
    nonce: nonce,
    success: success,
    errorCode: errorCode || '',
    stage: stage || ''
  });
  const html = '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
    '<script>window.top.postMessage(' + message + ', "*");</script>' +
    '</body></html>';
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
