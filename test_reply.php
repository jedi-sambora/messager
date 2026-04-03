<?php
require_once __DIR__ . '/db.php';
$db = getDB();

// Check messages with reply_to_id
$stmt = $db->query(
    'SELECT m.id, m.reply_to_id, m.message_text, 
            r.message_text AS reply_text, 
            ur.nickname AS reply_sender_name 
     FROM messages m 
     LEFT JOIN messages r ON r.id = m.reply_to_id 
     LEFT JOIN users ur ON ur.id = r.sender_id 
     WHERE m.reply_to_id IS NOT NULL 
     ORDER BY m.id DESC LIMIT 10'
);
$results = $stmt->fetchAll();
header('Content-Type: application/json');
echo json_encode($results, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
