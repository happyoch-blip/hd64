/**
 * 효덕초 6학년 4반 작가 프로젝트 — 학생 작업 저장소 (선생님 구글 드라이브)
 *
 * 학생마다 "이름.json" 파일 하나가 아래 폴더에 저장됩니다.
 * 고유번호 4자리는 그대로 저장하지 않고 암호화한 값(해시)만 저장합니다.
 * 학생이 번호를 잊으면 웹앱 로그인 화면의 '선생님 관리'에서 번호를 초기화하세요.
 * 초기화하면 학생이 다음에 로그인할 때 넣는 번호가 새 번호가 되고, 쓰던 글은 그대로 남습니다.
 */
const FOLDER_NAME = '효덕초 6학년 4반 작가 프로젝트';

// ▼ 선생님 관리 화면 비밀번호(6자 이상). 따옴표 안에 적고 저장한 뒤 새 버전으로 배포하세요.
//   비워 두면 관리 화면을 쓸 수 없습니다. 이 비밀번호는 깃허브 등 다른 곳에 올리지 마세요.
const TEACHER_PASSWORD = '';

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function hash_(name, code) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'hd64|' + name + '|' + code, Utilities.Charset.UTF_8);
  return raw.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function clean_(name) {
  return String(name || '').trim().replace(/[\\/:*?"<>|]/g, '').slice(0, 20);
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// 주소를 브라우저로 열었을 때 연결 확인용
function doGet() {
  return out_({ ok: true, app: 'hd64', folder: FOLDER_NAME });
}

function readRec_(file) {
  try { return JSON.parse(file.getBlob().getDataAsString('UTF-8')); } catch (err) { return null; }
}

function teacher_(req) {
  if (TEACHER_PASSWORD.length < 6) return out_({ ok: false, error: 'nopw' });
  if (req.pw !== TEACHER_PASSWORD) { Utilities.sleep(1500); return out_({ ok: false, error: 'pw' }); }
  const f = folder_();
  if (req.action === 't_list') {
    const list = [];
    const it = f.getFiles();
    while (it.hasNext()) {
      const file = it.next(), fn = file.getName();
      if (!/\.json$/.test(fn)) continue;
      const rec = readRec_(file);
      if (!rec) continue;
      const w = (rec.data && rec.data.w) || [];
      list.push({
        name: rec.name || fn.replace(/\.json$/, ''),
        savedAt: rec.savedAt || null,
        locked: !!rec.codeHash,
        written: w.filter(function (x) { return x && String(x.text || '').trim(); }).length,
        total: w.length,
        title: (rec.data && rec.data.title) || ''
      });
    }
    list.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    return out_({ ok: true, list: list });
  }
  const name = clean_(req.name);
  const it = f.getFilesByName(name + '.json');
  if (!it.hasNext()) return out_({ ok: false, error: 'none' });
  const file = it.next(), rec = readRec_(file);
  if (!rec) return out_({ ok: false, error: 'broken' });
  if (req.action === 't_reset') {
    rec.codeHash = null;
    file.setContent(JSON.stringify(rec));
    return out_({ ok: true });
  }
  if (req.action === 't_get') return out_({ ok: true, data: rec.data, savedAt: rec.savedAt });
  return out_({ ok: false, error: 'action' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad' }); }
  if (String(req.action || '').indexOf('t_') === 0) {
    const tl = LockService.getScriptLock();
    tl.waitLock(20000);
    try { return teacher_(req); } finally { tl.releaseLock(); }
  }
  const name = clean_(req.name), code = String(req.code || '');
  if (!name || !/^\d{4}$/.test(code)) return out_({ ok: false, error: 'input' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const f = folder_(), fn = name + '.json', h = hash_(name, code);
    const it = f.getFilesByName(fn);
    const file = it.hasNext() ? it.next() : null;
    const rec = file ? readRec_(file) : null;
    if (rec && rec.codeHash && rec.codeHash !== h) return out_({ ok: false, error: 'code' });
    // 선생님이 초기화한 학생: 이번에 넣은 번호를 새 번호로 정함
    if (rec && !rec.codeHash) { rec.codeHash = h; file.setContent(JSON.stringify(rec)); }

    if (req.action === 'load') {
      return out_({ ok: true, data: rec ? rec.data : null, savedAt: rec ? rec.savedAt : null });
    }
    if (req.action === 'save') {
      const now = new Date().toISOString();
      const body = JSON.stringify({ name: name, codeHash: h, savedAt: now, data: req.data });
      if (file) file.setContent(body); else f.createFile(fn, body, 'application/json');
      return out_({ ok: true, savedAt: now });
    }
    return out_({ ok: false, error: 'action' });
  } finally {
    lock.releaseLock();
  }
}

// 처음 한 번 실행해서 드라이브 권한을 허락하고 폴더를 만듭니다.
function setup() {
  const f = folder_();
  Logger.log('폴더 준비 완료: ' + f.getName() + ' ' + f.getUrl());
}
