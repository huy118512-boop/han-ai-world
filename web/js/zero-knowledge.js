/* SƠ ĐỒ HOẠT ĐỘNG:
 * Người dùng tạo mật khẩu / khóa khôi phục
 *                 |
 *                 v
 * Tạo DEK ngẫu nhiên -> Bọc DEK bằng KEK từ mật khẩu và khóa khôi phục
 *                 |
 *                 v
 * Server chỉ nhận keyring đã bọc; DEK được giữ trong phiên trình duyệt
 *                 |
 *                 v
 * Mã hóa/giải mã dữ liệu bằng AES-256-GCM + nonce + AAD
 *                 |
 *                 v
 * Đầu ra: ciphertext; mở khóa bằng mật khẩu hoặc khóa khôi phục
 * Lưu ý: mất cả mật khẩu và khóa khôi phục thì không thể khôi phục dữ liệu.
 */

/* zero-knowledge.js — Mã hóa đầu cuối cho dữ liệu riêng tư của Hân (chạy hoàn toàn trên trình duyệt).

   Mô hình khóa (2 tầng):
     1. DEK (Data Encryption Key): khóa AES-256 ngẫu nhiên, dùng để mã hóa dữ liệu.
     2. Khóa bọc DEK, có hai loại độc lập:
          - KEK từ mật khẩu mã hóa (PBKDF2-SHA256 + salt)
          - Khóa khôi phục 256-bit ngẫu nhiên do người dùng tự giữ
        Server chỉ lưu "keyring" (DEK đã bị bọc), không bao giờ thấy DEK, mật khẩu hay khóa khôi phục.

   GIỚI HẠN CẦN NÓI THẲNG:
     - Web Crypto không có Argon2id. Module dùng PBKDF2-SHA256 (600.000 vòng, chuẩn OWASP).
       Muốn Argon2id thì phải thêm thư viện WASM đã kiểm chứng; chưa làm ở bước này.
     - Mất cả mật khẩu lẫn khóa khôi phục thì KHÔNG ai khôi phục được dữ liệu.
     - DEK chỉ nằm trong bộ nhớ của tab (CryptoKey không xuất được), không ghi vào storage nào. */
(function () {  // bọc toàn bộ module trong hàm riêng để không làm rò rỉ biến ra phạm vi toàn cục
  'use strict';  // bật chế độ JavaScript nghiêm ngặt để phát hiện lỗi dễ hơn

  const FORMAT_PREFIX = 'zk1';          // tiền tố phiên bản định dạng ciphertext
  const KDF_ITERATIONS = 600000;  // số vòng PBKDF2; càng cao thì việc đoán mật khẩu càng tốn thời gian
  const SALT_BYTES = 16;  // độ dài salt 16 byte dùng khi tạo khóa từ mật khẩu
  const IV_BYTES = 12;                  // độ dài nonce chuẩn cho AES-GCM
  const KEY_BYTES = 32;                 // 256 bit
  const KEY_ID_BYTES = 8;  // độ dài ID khóa để phân biệt các bộ khóa
  const BASE32_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ I, O, 0, 1 cho dễ chép tay

  const subtle = crypto.subtle;  // lấy API mật mã gốc của trình duyệt
  const encoder = new TextEncoder();  // bộ chuyển văn bản thành byte khi mã hóa
  const decoder = new TextDecoder();  // bộ chuyển byte ngược thành văn bản khi giải mã

  // DEK của phiên hiện tại; null nghĩa là đang khóa.
  let session = null; // { dataKey: CryptoKey, keyId: string }

  // ---------- Tiện ích mã hóa chuỗi ----------
  const randomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));  // tạo byte ngẫu nhiên bằng bộ sinh an toàn của trình duyệt | Lý do: dùng crypto.getRandomValues thay Math.random vì đây là dữ liệu khóa mật mã

  function toBase64Url(bytes) {  // đổi mảng byte sang Base64 URL-safe để truyền/lưu thuận tiện
    let binary = '';  // tạo chuỗi nhị phân tạm để đưa vào btoa
    for (const byte of bytes) binary += String.fromCharCode(byte);  // đổi từng byte thành ký tự để mã hóa Base64
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(text) {  // đổi Base64 URL-safe ngược về mảng byte
    const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');  // đổi ký tự URL-safe và bổ sung dấu = còn thiếu
    const binary = atob(padded);  // giải mã Base64 thành chuỗi nhị phân
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));  // đổi từng ký tự thành byte và trả Uint8Array
  }

  // Khóa khôi phục hiển thị dạng XXXX-XXXX-... (base32, nhóm 4 ký tự).
  function encodeRecoveryKey(bytes) {  // mã hóa khóa khôi phục thành Base32 để người dùng dễ chép lại
    let bits = 0;  // đếm số bit đang chờ chuyển thành ký tự Base32
    let buffer = 0;  // bộ đệm bit tạm thời
    let text = '';  // chuỗi kết quả Base32
    for (const byte of bytes) {  // đọc từng byte của khóa khôi phục
      buffer = (buffer << 8) | byte;  // đưa byte mới vào bộ đệm bit
      bits += 8;  // mỗi byte có 8 bit
      while (bits >= 5) {  // mỗi ký tự Base32 biểu diễn 5 bit
        text += BASE32_ALPHABET[(buffer >>> (bits - 5)) & 31];  // lấy 5 bit tiếp theo làm chỉ số ký tự Base32
        bits -= 5;  // đánh dấu 5 bit vừa xử lý
      }
    }
    if (bits > 0) text += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];  // nếu còn bit lẻ thì đệm thêm 0 để tạo ký tự cuối
    return text.match(/.{1,4}/g).join('-');  // chia chuỗi thành nhóm 4 ký tự để dễ ghi nhớ
  }

  function decodeRecoveryKey(text) {  // giải mã chuỗi Base32 người dùng nhập thành 32 byte
    const clean = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');  // viết hoa và bỏ dấu gạch/ký tự phân cách khi nhập
    const bytes = [];  // mảng chứa byte khôi phục sau giải mã
    let bits = 0;  // đếm số bit đang có trong bộ đệm
    let buffer = 0;  // bộ đệm lưu các bit đang chờ chuyển thành byte
    for (const char of clean) {  // đọc từng ký tự Base32 đã làm sạch
      const value = BASE32_ALPHABET.indexOf(char);  // tìm giá trị số tương ứng của ký tự
      if (value < 0) throw new Error('Khóa khôi phục chứa ký tự không hợp lệ.');  // báo lỗi nếu có ký tự ngoài bảng Base32 cho phép
      buffer = (buffer << 5) | value;  // đưa 5 bit của ký tự vào bộ đệm
      bits += 5;  // cộng thêm 5 bit vừa đọc
      if (bits >= 8) {  // mỗi khi đủ 8 bit thì tạo một byte
        bytes.push((buffer >>> (bits - 8)) & 255);  // lấy 8 bit tiếp theo và thêm vào mảng byte
        bits -= 8;  // đánh dấu 8 bit vừa xử lý
      }
    }
    if (bytes.length < KEY_BYTES) throw new Error('Khóa khôi phục quá ngắn.');  // yêu cầu khóa giải mã có đủ độ dài 256 bit
    return new Uint8Array(bytes.slice(0, KEY_BYTES));  // trả đúng 32 byte đầu làm khóa khôi phục
  }

  // ---------- Nguyên liệu mật mã ----------
  async function importAesKey(rawBytes, usages, extractable = false) {  // nhập byte khóa thành CryptoKey AES-GCM
    return subtle.importKey('raw', rawBytes, { name: 'AES-GCM' }, extractable, usages);  // tạo khóa AES-GCM với quyền encrypt/decrypt được chỉ định; mặc định không cho xuất khóa
  }

  // Dẫn xuất KEK từ mật khẩu bằng PBKDF2-SHA256.
  async function deriveKeyFromPassphrase(passphrase, salt, iterations) {  // dẫn xuất KEK từ mật khẩu bằng PBKDF2-SHA256 và salt riêng
    const material = await subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveBits']);  // nhập mật khẩu làm nguyên liệu PBKDF2, không cho xuất nguyên liệu
    const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, KEY_BYTES * 8);  // chạy PBKDF2-SHA256 theo số vòng đã cấu hình để lấy 256 bit
    const rawBytes = new Uint8Array(bits);  // đổi kết quả dẫn xuất thành mảng byte tạm
    try {  // bắt đầu khối bảo đảm xóa byte tạm dù thành công hay lỗi
      return await importAesKey(rawBytes, ['encrypt', 'decrypt']);  // nhập byte dẫn xuất thành khóa AES dùng để bọc/mở DEK
    } finally {  // luôn chạy phần dọn dữ liệu sau khi thử
      rawBytes.fill(0);  // ghi đè byte mật khẩu dẫn xuất trong bộ nhớ tạm sau khi nhập khóa
    }
  }

  // AAD gắn ciphertext với phiên bản, key ID và ngữ cảnh -> không thể tráo bản mã sang chỗ khác.
  const buildAad = (keyId, context) => encoder.encode(`${FORMAT_PREFIX}|${keyId}|${context}`);  // tạo AAD để ràng ciphertext với phiên bản, ID khóa và nơi sử dụng; tránh tráo bản mã giữa các ngữ cảnh

  async function sealBytes(key, plainBytes, aad) {  // mã hóa byte bằng AES-GCM và tạo nonce mới cho mỗi lần
    const iv = randomBytes(IV_BYTES); // nonce mới cho MỌI lần mã hóa
    const cipher = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plainBytes));  // mã hóa dữ liệu; AES-GCM đồng thời tạo thẻ xác thực để phát hiện sửa đổi
    return { iv, cipher };  // trả nonce và ciphertext để đóng gói
  }

  async function openBytes(key, iv, cipher, aad) {  // giải mã đồng thời kiểm tra tính toàn vẹn của bản mã
    try {  // bắt lỗi xác thực của AES-GCM
      return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, cipher));  // giải mã ciphertext bằng đúng nonce và AAD
    } catch (_) {  // nếu sai khóa, sai ngữ cảnh hoặc dữ liệu bị sửa thì giải mã thất bại
      // GCM xác thực bản mã: khóa sai hoặc dữ liệu bị sửa đều rơi vào đây.
      throw new Error('Không giải mã được: sai khóa hoặc dữ liệu đã bị thay đổi.');
    }
  }

  // Bọc DEK thô bằng một khóa AES khác -> chuỗi an toàn để lưu trên server.
  async function wrapDataKey(wrappingKey, rawDataKey, keyId, label) {  // bọc DEK bằng một khóa khác rồi tạo chuỗi có thể lưu trên server
    const { iv, cipher } = await sealBytes(wrappingKey, rawDataKey, buildAad(keyId, `wrap:${label}`));  // mã hóa DEK với AAD ghi rõ mục đích bọc khóa
    return `${toBase64Url(iv)}.${toBase64Url(cipher)}`;  // đóng gói nonce và ciphertext thành hai phần Base64 URL-safe
  }

  async function unwrapDataKey(wrappingKey, wrapped, keyId, label) {  // mở lớp bọc để lấy lại DEK thô
    const [ivText, cipherText] = String(wrapped).split('.');  // tách nonce và ciphertext từ chuỗi keyring
    return openBytes(wrappingKey, fromBase64Url(ivText), fromBase64Url(cipherText), buildAad(keyId, `wrap:${label}`));  // giải mã DEK bằng khóa bọc và AAD đúng nhãn
  }

  async function activateSession(rawDataKey, keyId) {  // đưa DEK vào trạng thái phiên hiện tại dưới dạng CryptoKey
    session = { dataKey: await importAesKey(rawDataKey, ['encrypt', 'decrypt']), keyId };  // lưu khóa dữ liệu và ID khóa trong bộ nhớ phiên của tab
  }

  function requireSession() {  // kiểm tra kho riêng tư đã được mở khóa chưa
    if (!session) throw new Error('Kho riêng tư đang khóa. Hãy mở khóa trước.');  // chặn thao tác mã hóa/giải mã nếu phiên chưa có khóa
    return session;  // trả thông tin phiên đã mở khóa
  }

  // ---------- Quy trình khóa ----------
  // Tạo DEK mới. Trả về keyring (gửi lên server) và khóa khôi phục (chỉ hiện cho người dùng MỘT lần).
  async function setup(passphrase) {  // tạo bộ khóa ban đầu gồm DEK, khóa khôi phục và keyring
    if (String(passphrase || '').length < 10) throw new Error('Mật khẩu mã hóa cần ít nhất 10 ký tự.');  // yêu cầu mật khẩu tối thiểu 10 ký tự trước khi tạo khóa
    const rawDataKey = randomBytes(KEY_BYTES);  // tạo DEK AES-256 ngẫu nhiên để mã hóa dữ liệu thực tế
    const rawRecovery = randomBytes(KEY_BYTES);  // tạo khóa khôi phục ngẫu nhiên độc lập với mật khẩu
    const keyId = toBase64Url(randomBytes(KEY_ID_BYTES));  // tạo ID để phân biệt bộ khóa này
    const salt = randomBytes(SALT_BYTES);  // tạo salt ngẫu nhiên riêng cho lần dẫn xuất KEK
    try {  // bắt đầu khối dọn byte bí mật sau khi hoàn tất
      const passphraseKey = await deriveKeyFromPassphrase(passphrase, salt, KDF_ITERATIONS);  // dẫn xuất khóa bọc từ mật khẩu và salt
      const recoveryKey = await importAesKey(rawRecovery, ['encrypt', 'decrypt']);  // nhập khóa khôi phục thành CryptoKey AES
      const keyring = {  // tạo keyring để lưu thông tin khóa đã bọc
        version: 1,  // ghi phiên bản cấu trúc keyring
        keyId,  // ghi ID bộ khóa
        kdf: { name: 'PBKDF2-SHA256', iterations: KDF_ITERATIONS, salt: toBase64Url(salt) },  // lưu thuật toán, số vòng PBKDF2 và salt; không lưu mật khẩu
        wrappedByPassphrase: await wrapDataKey(passphraseKey, rawDataKey, keyId, 'passphrase'),  // bọc DEK bằng khóa dẫn xuất từ mật khẩu
        wrappedByRecovery: await wrapDataKey(recoveryKey, rawDataKey, keyId, 'recovery')  // bọc cùng DEK bằng khóa khôi phục để có đường mở khóa thứ hai
      };
      await activateSession(rawDataKey, keyId);  // kích hoạt phiên hiện tại để người dùng bắt đầu dùng kho riêng tư
      return { keyring, recoveryKey: encodeRecoveryKey(rawRecovery) };  // trả keyring cho server và khóa khôi phục để hiển thị cho người dùng một lần
    } finally {  // luôn dọn byte khóa tạm sau khi hoàn tất
      rawDataKey.fill(0);  // ghi đè DEK dạng byte trong bộ nhớ tạm
      rawRecovery.fill(0);  // ghi đè khóa khôi phục dạng byte trong bộ nhớ tạm
    }
  }

  async function unlockWithPassphrase(keyring, passphrase) {  // mở kho riêng tư bằng mật khẩu
    const salt = fromBase64Url(keyring.kdf.salt);  // lấy salt đã lưu trong keyring
    const passphraseKey = await deriveKeyFromPassphrase(passphrase, salt, keyring.kdf.iterations);  // dẫn xuất lại KEK từ mật khẩu người dùng nhập
    const rawDataKey = await unwrapDataKey(passphraseKey, keyring.wrappedByPassphrase, keyring.keyId, 'passphrase');  // dùng KEK mở lớp bọc để lấy DEK
    try { await activateSession(rawDataKey, keyring.keyId); } finally { rawDataKey.fill(0); }  // kích hoạt phiên rồi xóa byte DEK tạm dù có lỗi
  }

  async function unlockWithRecoveryKey(keyring, recoveryText) {  // mở kho riêng tư bằng khóa khôi phục thay cho mật khẩu
    const rawRecovery = decodeRecoveryKey(recoveryText);  // đổi chuỗi khôi phục người dùng nhập thành byte
    try {  // bắt đầu khối dọn khóa khôi phục tạm
      const recoveryKey = await importAesKey(rawRecovery, ['encrypt', 'decrypt']);  // nhập byte khôi phục thành khóa AES
      const rawDataKey = await unwrapDataKey(recoveryKey, keyring.wrappedByRecovery, keyring.keyId, 'recovery');  // dùng khóa khôi phục mở lớp bọc DEK
      try { await activateSession(rawDataKey, keyring.keyId); } finally { rawDataKey.fill(0); }  // kích hoạt phiên rồi xóa byte DEK tạm
    } finally {  // luôn dọn khóa khôi phục sau khi thử mở khóa
      rawRecovery.fill(0);  // ghi đè byte khóa khôi phục tạm trong bộ nhớ
    }
  }

  // Đổi mật khẩu: giữ nguyên DEK nên dữ liệu cũ không phải mã hóa lại.
  async function changePassphrase(keyring, oldPassphrase, newPassphrase) {  // đổi mật khẩu bọc DEK mà không phải mã hóa lại dữ liệu đã lưu
    if (String(newPassphrase || '').length < 10) throw new Error('Mật khẩu mới cần ít nhất 10 ký tự.');  // kiểm tra mật khẩu mới có ít nhất 10 ký tự
    const oldKey = await deriveKeyFromPassphrase(oldPassphrase, fromBase64Url(keyring.kdf.salt), keyring.kdf.iterations);  // dùng mật khẩu cũ để tạo KEK cũ
    const rawDataKey = await unwrapDataKey(oldKey, keyring.wrappedByPassphrase, keyring.keyId, 'passphrase');  // mở DEK bằng KEK cũ trước khi bọc lại
    try {  // bắt đầu khối dọn DEK tạm
      const salt = randomBytes(SALT_BYTES);  // tạo salt mới cho mật khẩu mới
      const newKey = await deriveKeyFromPassphrase(newPassphrase, salt, KDF_ITERATIONS);  // dẫn xuất KEK mới từ mật khẩu mới và salt mới
      return {  // trả về keyring đã cập nhật
        ...keyring,  // giữ lại các trường keyring không thay đổi
        kdf: { name: 'PBKDF2-SHA256', iterations: KDF_ITERATIONS, salt: toBase64Url(salt) },  // cập nhật thông tin PBKDF2 và salt mới
        wrappedByPassphrase: await wrapDataKey(newKey, rawDataKey, keyring.keyId, 'passphrase')  // bọc lại DEK bằng KEK mới
      };
    } finally {  // luôn dọn byte DEK tạm sau thao tác
      rawDataKey.fill(0);  // ghi đè DEK dạng byte trong bộ nhớ tạm
    }
  }

  const lock = () => { session = null; };  // khóa kho riêng tư bằng cách bỏ tham chiếu tới khóa phiên
  const isUnlocked = () => session !== null;  // kiểm tra phiên hiện tại có đang mở khóa không

  // ---------- Mã hóa / giải mã dữ liệu ----------
  // Định dạng: zk1.<keyId>.<iv>.<ciphertext+tag>
  async function encryptBytes(plainBytes, context) {  // mã hóa mảng byte bằng DEK của phiên hiện tại
    const { dataKey, keyId } = requireSession();  // yêu cầu phiên đã mở khóa và lấy DEK cùng ID
    const { iv, cipher } = await sealBytes(dataKey, plainBytes, buildAad(keyId, context));  // mã hóa với AAD gắn dữ liệu vào ngữ cảnh được chỉ định
    return `${FORMAT_PREFIX}.${keyId}.${toBase64Url(iv)}.${toBase64Url(cipher)}`;  // đóng gói phiên bản, ID khóa, nonce và ciphertext thành chuỗi
  }

  async function decryptBytes(envelope, context) {  // giải mã chuỗi bản mã về mảng byte
    const { dataKey } = requireSession();  // lấy DEK của phiên đang mở khóa
    const [prefix, keyId, ivText, cipherText] = String(envelope).split('.');  // tách phiên bản, ID khóa, nonce và ciphertext
    if (prefix !== FORMAT_PREFIX) throw new Error('Phiên bản định dạng bản mã không được hỗ trợ.');  // từ chối bản mã nếu phiên bản định dạng không được hỗ trợ
    if (keyId !== session.keyId) throw new Error('Bản mã thuộc một khóa khác (key ID không khớp).');  // từ chối nếu bản mã thuộc bộ khóa khác với phiên hiện tại
    return openBytes(dataKey, fromBase64Url(ivText), fromBase64Url(cipherText), buildAad(keyId, context));  // giải mã và xác thực với AAD có đúng ngữ cảnh
  }

  const encryptJson = (value, context) => encryptBytes(encoder.encode(JSON.stringify(value)), context);  // mã hóa đối tượng JavaScript thành JSON rồi mã hóa các byte
  const decryptJson = async (envelope, context) => JSON.parse(decoder.decode(await decryptBytes(envelope, context)));  // giải mã byte thành văn bản rồi chuyển JSON về đối tượng
  const looksEncrypted = (value) => typeof value === 'string' && value.startsWith(`${FORMAT_PREFIX}.`);  // kiểm tra nhanh chuỗi có mang tiền tố định dạng mã hóa của module không

  window.HanZeroKnowledge = Object.freeze({  // công khai API của module trên window và khóa không cho sửa đối tượng API
    KDF_ITERATIONS,  // cho bên gọi biết số vòng PBKDF2 đang dùng
    setup,  // công khai hàm tạo bộ khóa ban đầu
    unlockWithPassphrase,  // công khai cách mở khóa bằng mật khẩu
    unlockWithRecoveryKey,  // công khai cách mở khóa bằng khóa khôi phục
    changePassphrase,  // công khai hàm đổi mật khẩu
    lock,  // công khai hàm khóa phiên
    isUnlocked,  // công khai hàm kiểm tra trạng thái mở khóa
    encryptJson,  // công khai hàm mã hóa đối tượng JSON
    decryptJson,  // công khai hàm giải mã đối tượng JSON
    encryptBytes,  // công khai hàm mã hóa byte
    decryptBytes,  // công khai hàm giải mã byte
    looksEncrypted  // công khai hàm nhận diện chuỗi đã mã hóa
  });  // kết thúc đối tượng API công khai
})();  // kết thúc hàm bao module và thực thi khởi tạo