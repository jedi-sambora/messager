<?php
require_once __DIR__ . '/db.php';
$db = getDB();

echo "--- MESSAGES SCHEMA ---\n";
$stmt = $db->query("DESCRIBE messages");
foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
    echo $row['Field'] . " (" . $row['Type'] . ")\n";
}

echo "\n--- RECENT MESSAGES ---\n";
$stmt = $db->query("SELECT id, reply_to_id, message_text FROM messages ORDER BY id DESC LIMIT 5");
foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
    echo json_encode($row) . "\n";
}

echo "\n--- JOIN CHECK (REPLIES) ---\n";
$stmt = $db->query(
    'SELECT m.id, m.reply_to_id, m.message_text, r.message_text AS reply_text
     FROM messages m 
     LEFT JOIN messages r ON r.id = m.reply_to_id 
     WHERE m.reply_to_id IS NOT NULL'
);
echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC), JSON_PRETTY_PRINT) . "\n";
