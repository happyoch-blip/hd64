/**
 * 효덕초 6학년 4반 작가 프로젝트 — 학생 작업 저장소 (선생님 구글 드라이브)
 *
 * 학생마다 "이름.json" 파일 하나가 아래 폴더에 저장됩니다.
 * 고유번호 4자리는 그대로 저장하지 않고 암호화한 값(해시)만 저장합니다.
 * 학생이 번호를 잊으면 드라이브 폴더에서 그 학생의 파일 이름을 바꾸거나 지우면
 * 새 번호로 다시 시작할 수 있습니다(지우면 작업도 사라지니 먼저 파일을 옮겨 두세요).
 */
const FOLDER_NAME = '효덕초 6학년 4반 작가 프로젝트';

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

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad' }); }
  const name = clean_(req.name), code = String(req.code || '');
  if (!name || !/^\d{4}$/.test(code)) return out_({ ok: false, error: 'input' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const f = folder_(), fn = name + '.json', h = hash_(name, code);
    const it = f.getFilesByName(fn);
    const file = it.hasNext() ? it.next() : null;
    let rec = null;
    if (file) { try { rec = JSON.parse(file.getBlob().getDataAsString('UTF-8')); } catch (err) { rec = null; } }
    if (rec && rec.codeHash !== h) return out_({ ok: false, error: 'code' });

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
