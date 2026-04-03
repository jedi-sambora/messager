<?php
// Simulate a reply request to send_text
$_SESSION['user_id'] = 1; // Admin
$_POST['receiver_id'] = 2; // Rambo
$_POST['message_text'] = 'Test Reply from CLI';
$_POST['reply_to_id'] = 14; // Existing message id

define('BOOT', true);
require_once 'api.php';
// api.php should handle the send_text now
