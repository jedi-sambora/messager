<?php
/**
 * Messager — REST API
 * Semua endpoint melalui ?action=xxx
 */

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/db.php';

// Max upload 25 MB
ini_set('upload_max_filesize', '25M');
ini_set('post_max_size', '26M');

// Upload directory
define('UPLOAD_DIR', __DIR__ . '/uploads/');
if (!is_dir(UPLOAD_DIR)) {
    mkdir(UPLOAD_DIR, 0755, true);
}

// Allowed file types
define('ALLOWED_IMAGE_EXT', ['jpg','jpeg','png','gif','webp','bmp','svg']);
define('ALLOWED_VIDEO_EXT', ['mp4','webm','ogg','mov','avi']);
define('ALLOWED_DOC_EXT',   ['pdf','doc','docx','xls','xlsx','ppt','pptx','txt','csv','zip','rar','7z']);

$action = $_GET['action'] ?? '';

try {
    $db = getDB();

    switch ($action) {

        // ─── Set Nickname (Register / Login) ───
        case 'set_nickname':
            $rawNick = trim($_POST['nickname'] ?? '');
            $oldUserId = (int)($_POST['old_user_id'] ?? 0);

            // Deteksi nama perangkat (gadget / PC)
            $ip = $_SERVER['REMOTE_ADDR'];
            $pcName = '';
            
            if ($ip === '127.0.0.1' || $ip === '::1') {
                $pcName = gethostname();
            } else {
                $host = @gethostbyaddr($ip);
                if ($host && $host !== $ip) {
                    $pcName = explode('.', $host)[0];
                } else {
                    $ua = strtolower($_SERVER['HTTP_USER_AGENT'] ?? '');
                    if (strpos($ua, 'windows') !== false) $pcName = 'windows';
                    elseif (strpos($ua, 'macintosh') !== false || strpos($ua, 'mac os') !== false) $pcName = 'mac';
                    elseif (strpos($ua, 'android') !== false) $pcName = 'android';
                    elseif (strpos($ua, 'iphone') !== false || strpos($ua, 'ipad') !== false) $pcName = 'ios';
                    elseif (strpos($ua, 'linux') !== false) $pcName = 'linux';
                    else $pcName = 'device';
                }
            }
            
            $pcName = strtolower(preg_replace('/[^a-zA-Z0-9\-]/', '', $pcName));
            if (!$pcName) $pcName = 'gadget';

            // Gabungkan jika belum ada
            $nick = $rawNick;
            if (stripos($rawNick, "-$pcName") === false) {
                $nick = $rawNick . '-' . $pcName;
            }
            // Batasi 50 karakter (sesuai schema database)
            $nick = mb_substr($nick, 0, 50);

            if (mb_strlen($nick) < 2) {
                jsonError('invalid_nickname', 'Nickname harus min 2 karakter.', 400);
            }
            if (!preg_match('/^[a-zA-Z0-9 ._\-]+$/u', $nick)) {
                jsonError('nickname_chars', 'Hanya huruf, angka, spasi, . _ -', 400);
            }

            // Check if nickname already exists
            $stmt = $db->prepare('SELECT id, nickname, last_active FROM users WHERE nickname = ?');
            $stmt->execute([$nick]);
            $existing = $stmt->fetch();
            $targetUser = null;

            if ($existing) {
                // If it's literally my current session or not used actively by someone else
                if (isset($_SESSION['user_id']) && $_SESSION['user_id'] == $existing['id']) {
                    $targetUser = $existing;
                } else {
                    if ($existing['last_active']) {
                        $last = strtotime($existing['last_active']);
                        // If active within last 10 seconds, consider taken
                        if ($last && (time() - $last) < 10 && $existing['id'] != $oldUserId) {
                            jsonError('nickname_taken', 'Nickname sedang digunakan.', 409);
                        }
                    }
                    $targetUser = $existing;
                }
            } else {
                // Create new user
                $stmt = $db->prepare('INSERT INTO users (nickname, is_online, last_active) VALUES (?, 1, NOW())');
                $stmt->execute([$nick]);
                $id = (int) $db->lastInsertId();
                $targetUser = ['id' => $id, 'nickname' => $nick];
            }

            // Berhasil mengambil alih nickname baru. Hapus nick lama jika berbeda
            if ($oldUserId > 0 && $oldUserId != $targetUser['id']) {
                $db->prepare('DELETE FROM users WHERE id = ?')->execute([$oldUserId]);
            }

            $_SESSION['user_id'] = $targetUser['id'];
            updateOnline($db, $targetUser['id'], true);
            jsonOk(['me' => ['id' => $targetUser['id'], 'nickname' => $targetUser['nickname']]]);
            break;

        // ─── Me (current user) ───
        case 'me':
            $me = getMe($db);
            if (!$me) {
                jsonOk(['me' => null]);
            }
            updateOnline($db, $me['id'], true);
            jsonOk(['me' => $me]);
            break;

        // ─── Heartbeat (keep alive) ───
        case 'heartbeat':
            $me = getMe($db);
            if ($me) {
                updateOnline($db, $me['id'], true);
            }
            jsonOk([]);
            break;

        // ─── Users List ───
        case 'users':
            $me = requireMe($db);
            // Mark stale users offline (no heartbeat > 15s)
            $db->exec("UPDATE users SET is_online = 0 WHERE is_online = 1 AND last_active < DATE_SUB(NOW(), INTERVAL 15 SECOND)");

            $stmt = $db->prepare(
                'SELECT u.id, u.nickname, u.is_online, u.last_active AS last_seen,
                        (SELECT m.message_text FROM messages m 
                         WHERE ((m.sender_id = u.id AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = u.id))
                           AND m.is_deleted = 0
                         ORDER BY m.id DESC LIMIT 1) AS last_message,
                        (SELECT m.created_at FROM messages m 
                         WHERE ((m.sender_id = u.id AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = u.id))
                           AND m.is_deleted = 0
                         ORDER BY m.id DESC LIMIT 1) AS last_message_time,
                        (SELECT COUNT(*) FROM messages m 
                         WHERE m.sender_id = u.id AND m.receiver_id = ? 
                           AND m.status < 3 AND m.is_deleted = 0) AS unread_count
                 FROM users u 
                 WHERE u.id != ? 
                 ORDER BY u.is_online DESC, u.last_active DESC'
            );
            $stmt->execute([$me['id'], $me['id'], $me['id'], $me['id'], $me['id'], $me['id']]);
            $users = $stmt->fetchAll();
            jsonOk(['users' => $users]);
            break;

        // ─── Search Users ───
        case 'search_users':
            $me = requireMe($db);
            $q = trim($_GET['q'] ?? '');
            if (mb_strlen($q) < 1) {
                jsonOk(['users' => []]);
            }
            $stmt = $db->prepare(
                'SELECT id, nickname, is_online, last_active AS last_seen 
                 FROM users WHERE id != ? AND nickname LIKE ? 
                 ORDER BY is_online DESC, nickname ASC LIMIT 50'
            );
            $stmt->execute([$me['id'], '%' . $q . '%']);
            jsonOk(['users' => $stmt->fetchAll()]);
            break;

        // ─── Send Text Message ───
        case 'send_text':
            $me = requireMe($db);
            $receiverId = (int)($_POST['receiver_id'] ?? 0);
            $text = trim($_POST['message_text'] ?? '');
            $replyToId = (int)($_POST['reply_to_id'] ?? 0) ?: null;
            if (!$receiverId || $text === '') {
                jsonError('invalid', 'receiver_id dan message_text wajib diisi.', 400);
            }
            // Verify receiver exists
            $stmt = $db->prepare('SELECT id FROM users WHERE id = ?');
            $stmt->execute([$receiverId]);
            if (!$stmt->fetch()) {
                jsonError('invalid_receiver', 'Penerima tidak ditemukan.', 404);
            }

            $stmt = $db->prepare(
                'INSERT INTO messages (sender_id, receiver_id, message_text, file_type, status, reply_to_id, created_at) 
                 VALUES (?, ?, ?, \'none\', 1, ?, NOW())'
            );
            $stmt->execute([$me['id'], $receiverId, $text, $replyToId]);
            $msgId = (int) $db->lastInsertId();

            jsonOk(['message_id' => $msgId, 'created_at' => date('Y-m-d H:i:s'), 'reply_to_id' => $replyToId]);
            break;

        // ─── Upload File ───
        case 'upload':
            $me = requireMe($db);
            $receiverId = (int)($_POST['receiver_id'] ?? 0);
            if (!$receiverId) {
                jsonError('invalid', 'receiver_id wajib diisi.', 400);
            }
            if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
                jsonError('upload_failed', 'File upload gagal.', 400);
            }

            $file = $_FILES['file'];
            $origName = basename($file['name']);
            $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));

            // Determine type
            if (in_array($ext, ALLOWED_IMAGE_EXT)) {
                $fType = 'image';
            } elseif (in_array($ext, ALLOWED_VIDEO_EXT)) {
                $fType = 'video';
            } elseif (in_array($ext, ALLOWED_DOC_EXT)) {
                $fType = 'document';
            } else {
                jsonError('invalid_file', 'Tipe file tidak didukung.', 400);
            }

            // Save file
            $safeName = uniqid('f_') . '_' . preg_replace('/[^a-zA-Z0-9._-]/', '_', $origName);
            $dest = UPLOAD_DIR . $safeName;
            if (!move_uploaded_file($file['tmp_name'], $dest)) {
                jsonError('save_failed', 'Gagal menyimpan file.', 500);
            }

            $filePath = 'uploads/' . $safeName;
            $replyToId = (int)($_POST['reply_to_id'] ?? 0) ?: null;

            $stmt = $db->prepare(
                'INSERT INTO messages (sender_id, receiver_id, message_text, file_path, file_name, file_type, 
                                     status, reply_to_id, created_at) 
                 VALUES (?, ?, ?, ?, ?, ?, 1, ?, NOW())'
            );
            $caption = trim($_POST['caption'] ?? '');
            $stmt->execute([$me['id'], $receiverId, $caption ?: null, $filePath, $origName, $fType, $replyToId]);
            $msgId = (int) $db->lastInsertId();

            jsonOk([
                'message_id' => $msgId,
                'file_url'   => $filePath,
                'file_name'  => $origName,
                'file_type'  => $fType,
            ]);
            break;


        // ─── Get Messages (chat history) ───
        case 'messages':
            $me = requireMe($db);
            $withUserId = (int)($_GET['with_user_id'] ?? 0);
            $sinceId = (int)($_GET['since_id'] ?? 0);
            $limit = min((int)($_GET['limit'] ?? 100), 500);

            if (!$withUserId) {
                jsonError('invalid', 'with_user_id wajib diisi.', 400);
            }

            $sql = 'SELECT m.id, m.sender_id, m.receiver_id, m.message_text, 
                           m.file_path, m.file_name, m.file_type, m.status,
                           m.created_at, m.reply_to_id, m.forwarded_from_id,
                           CASE 
                             WHEN m.file_type IN (\'image\') AND m.file_path IS NOT NULL THEN \'image\'
                             WHEN m.file_type IN (\'video\') AND m.file_path IS NOT NULL THEN \'video\'
                             WHEN m.file_type IN (\'document\') AND m.file_path IS NOT NULL THEN \'file\'
                             ELSE \'text\'
                           END AS type,
                           m.file_path AS file_url,
                           r.message_text AS reply_text,
                           r.sender_id AS reply_sender_id,
                           ur.nickname AS reply_sender_name,
                           fw.message_text AS fwd_original_text,
                           ufw.nickname AS fwd_from_name
                    FROM messages m
                    LEFT JOIN messages r ON r.id = m.reply_to_id
                    LEFT JOIN users ur ON ur.id = r.sender_id
                    LEFT JOIN messages fw ON fw.id = m.forwarded_from_id
                    LEFT JOIN users ufw ON ufw.id = fw.sender_id
                    WHERE ((m.sender_id = ? AND m.receiver_id = ?) 
                        OR (m.sender_id = ? AND m.receiver_id = ?))
                      AND m.is_deleted = 0
                      AND m.id > ?
                      AND m.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
                    ORDER BY m.id ASC
                    LIMIT ?';
            $stmt = $db->prepare($sql);
            $stmt->execute([$me['id'], $withUserId, $withUserId, $me['id'], $sinceId, $limit]);
            $messages = $stmt->fetchAll();

            // Mark received messages as "Delivered" (status 2) if not yet
            $db->prepare(
                'UPDATE messages SET status = 2 
                 WHERE sender_id = ? AND receiver_id = ? AND status = 1'
            )->execute([$withUserId, $me['id']]);

            jsonOk(['messages' => $messages]);
            break;

        // ─── Mark Messages as Read ───
        case 'mark_read':
            $me = requireMe($db);
            $fromUserId = (int)($_POST['from_user_id'] ?? 0);
            if ($fromUserId) {
                $db->prepare(
                    'UPDATE messages SET status = 3 
                     WHERE sender_id = ? AND receiver_id = ? AND status < 3'
                )->execute([$fromUserId, $me['id']]);
            }
            jsonOk([]);
            break;

        // ─── Delete Message ───
        case 'delete_message':
            $me = requireMe($db);
            $msgId = (int)($_POST['message_id'] ?? 0);
            if (!$msgId) {
                jsonError('invalid', 'message_id wajib.', 400);
            }
            // Only sender can delete
            $stmt = $db->prepare('UPDATE messages SET is_deleted = 1 WHERE id = ? AND sender_id = ?');
            $stmt->execute([$msgId, $me['id']]);
            if ($stmt->rowCount() === 0) {
                jsonError('not_found', 'Pesan tidak ditemukan atau bukan milik Anda.', 404);
            }
            jsonOk([]);
            break;

        // ─── Clear Chat ───
        case 'clear_chat':
            $me = requireMe($db);
            $withUserId = (int)($_POST['with_user_id'] ?? 0);
            if (!$withUserId) {
                jsonError('invalid', 'with_user_id wajib.', 400);
            }
            // Soft-delete all messages in conversation
            $db->prepare(
                'UPDATE messages SET is_deleted = 1 
                 WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))'
            )->execute([$me['id'], $withUserId, $withUserId, $me['id']]);
            jsonOk([]);
            break;

        // ─── Clear All Chats ───
        case 'clear_chat_all':
            $me = requireMe($db);
            // Soft-delete all messages involving the current user
            $db->prepare(
                'UPDATE messages SET is_deleted = 1 
                 WHERE sender_id = ? OR receiver_id = ?'
            )->execute([$me['id'], $me['id']]);
            jsonOk([]);
            break;

        // ─── Search Messages ───
        case 'search_messages':
            $me = requireMe($db);
            $q = trim($_GET['q'] ?? '');
            $withUserId = (int)($_GET['with_user_id'] ?? 0);
            if (mb_strlen($q) < 2) {
                jsonOk(['messages' => []]);
            }

            $params = [$me['id'], $me['id'], '%' . $q . '%'];
            $wherePeer = '';
            if ($withUserId) {
                $wherePeer = 'AND (m.sender_id = ? OR m.receiver_id = ?)';
                $params[] = $withUserId;
                $params[] = $withUserId;
            }

            $sql = "SELECT m.id, m.sender_id, m.receiver_id, m.message_text, m.created_at,
                           u_s.nickname AS sender_name, u_r.nickname AS receiver_name
                    FROM messages m
                    JOIN users u_s ON u_s.id = m.sender_id
                    JOIN users u_r ON u_r.id = m.receiver_id
                    WHERE (m.sender_id = ? OR m.receiver_id = ?)
                      AND m.is_deleted = 0
                      AND m.message_text LIKE ?
                      $wherePeer
                    ORDER BY m.created_at DESC
                    LIMIT 50";
            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            jsonOk(['messages' => $stmt->fetchAll()]);
            break;

        // ─── Forward Message ───
        case 'forward_message':
            $me = requireMe($db);
            $receiverId = (int)($_POST['receiver_id'] ?? 0);
            $originalMsgId = (int)($_POST['original_message_id'] ?? 0);
            if (!$receiverId || !$originalMsgId) {
                jsonError('invalid', 'receiver_id dan original_message_id wajib.', 400);
            }
            // Get original message
            $stmt = $db->prepare('SELECT * FROM messages WHERE id = ? AND is_deleted = 0');
            $stmt->execute([$originalMsgId]);
            $orig = $stmt->fetch();
            if (!$orig) {
                jsonError('not_found', 'Pesan asli tidak ditemukan.', 404);
            }
            // Insert forwarded message
            $stmt = $db->prepare(
                'INSERT INTO messages (sender_id, receiver_id, message_text, file_path, file_name, file_type, status, forwarded_from_id, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, 1, ?, NOW())'
            );
            $stmt->execute([
                $me['id'], $receiverId,
                $orig['message_text'], $orig['file_path'], $orig['file_name'], $orig['file_type'],
                $originalMsgId
            ]);
            $msgId = (int) $db->lastInsertId();
            jsonOk(['message_id' => $msgId, 'created_at' => date('Y-m-d H:i:s')]);
            break;

        // ─── Cleanup (manual trigger for 30-day retention) ───
        case 'cleanup':
            $deleted = $db->exec("DELETE FROM messages WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)");
            // Also remove old files
            cleanupOldFiles($db);
            jsonOk(['deleted' => $deleted]);
            break;

        // ─── Logout ───
        case 'logout':
            $me = getMe($db);
            if ($me) {
                updateOnline($db, $me['id'], false);
            }
            session_destroy();
            jsonOk([]);
            break;

        // ─── Clear All Users (Reset Db) ───
        case 'clear_all_users':
            $me = requireMe($db);
            $isAdm = (strtolower($me['nickname']) === 'admin' || strpos(strtolower($me['nickname']), 'admin-') === 0);
            if (!$isAdm) {
                jsonError('unauthorized', 'Hanya Admin yang berhak mereset sistem.', 403);
            }
            $providedPass = $_POST['admin_pass'] ?? '';
            if ($providedPass !== getAdminPass()) {
                jsonError('unauthorized', 'Password Master salah!', 403);
            }
            $db->exec('DELETE FROM users');
            session_destroy();
            jsonOk(['status' => 'cleared']);
            break;

        // ─── Change Admin Password ───
        case 'change_admin_pass':
            $me = requireMe($db);
            $isAdm = (strtolower($me['nickname']) === 'admin' || strpos(strtolower($me['nickname']), 'admin-') === 0);
            if (!$isAdm) {
                jsonError('unauthorized', 'Hanya Admin yang berhak.', 403);
            }
            $oldPass = $_POST['old_pass'] ?? '';
            $newPass = trim($_POST['new_pass'] ?? '');

            if ($oldPass !== getAdminPass()) {
                jsonError('unauthorized', 'Password Lama salah!', 403);
            }
            if (mb_strlen($newPass) < 4) {
                jsonError('invalid_pass', 'Password Baru minimal 4 karakter.', 400);
            }
            
            saveAdminPass($newPass);
            jsonOk(['status' => 'changed']);
            break;

        default:
            jsonError('unknown_action', 'Action tidak dikenal: ' . $action, 400);
    }

} catch (PDOException $e) {
    jsonError('db_error', 'Database error: ' . $e->getMessage(), 500);
} catch (Exception $e) {
    jsonError('error', $e->getMessage(), 500);
}

// ─── Helper Functions ───

function getMe(PDO $db): ?array {
    if (!isset($_SESSION['user_id'])) return null;
    $stmt = $db->prepare('SELECT id, nickname FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id']]);
    return $stmt->fetch() ?: null;
}

function requireMe(PDO $db): array {
    $me = getMe($db);
    if (!$me) {
        jsonError('not_logged_in', 'Silakan masukkan nickname.', 401);
    }
    return $me;
}

function updateOnline(PDO $db, int $userId, bool $isOnline): void {
    $val = $isOnline ? 1 : 0;
    $db->prepare('UPDATE users SET is_online = ?, last_active = NOW() WHERE id = ?')->execute([$val, $userId]);
}

function getAdminPass(): string {
    $file = __DIR__ . '/admin_pass.php';
    if (file_exists($file)) {
        return include($file);
    }
    return 'admin123';
}

function saveAdminPass(string $newPass): void {
    $file = __DIR__ . '/admin_pass.php';
    // Use var_export or str_replace to safely escape the string
    $safePass = str_replace("'", "\'", $newPass);
    $content = "<?php\n// DON'T EDIT DIRECTLY\nreturn '$safePass';\n";
    file_put_contents($file, $content);
}

function jsonOk(array $data): void {
    echo json_encode(array_merge(['ok' => true], $data), JSON_UNESCAPED_UNICODE);
    exit;
}

function jsonError(string $error, string $message, int $httpCode = 400): void {
    http_response_code($httpCode);
    echo json_encode(['ok' => false, 'error' => $error, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function cleanupOldFiles(PDO $db): void {
    $stmt = $db->query(
        "SELECT file_path FROM messages 
         WHERE file_path IS NOT NULL 
         AND created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)"
    );
    while ($row = $stmt->fetch()) {
        $path = __DIR__ . '/' . $row['file_path'];
        if (file_exists($path)) {
            @unlink($path);
        }
    }
}
