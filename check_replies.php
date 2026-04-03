<?php
require 'db.php';
$db = getDB();
$stmt = $db->query("SELECT id, message_text, reply_to_id FROM messages WHERE reply_to_id IS NOT NULL");
$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
echo json_encode($rows, JSON_PRETTY_PRINT);
