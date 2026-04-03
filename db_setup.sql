-- ============================================
-- Messager - WhatsApp Local Clone
-- Database Setup Script
-- ============================================

CREATE DATABASE IF NOT EXISTS messager_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE messager_db;

-- Tabel User
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nickname VARCHAR(50) NOT NULL UNIQUE,
    is_online TINYINT(1) DEFAULT 0,
    last_active DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_nickname (nickname),
    INDEX idx_online (is_online)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabel Pesan
CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sender_id INT NOT NULL,
    receiver_id INT NOT NULL,
    message_text TEXT,
    file_path VARCHAR(255) DEFAULT NULL,
    file_name VARCHAR(255) DEFAULT NULL,
    file_type ENUM('image', 'video', 'document', 'none') DEFAULT 'none',
    status TINYINT(1) DEFAULT 1,  -- 1: Sent (✓), 2: Delivered (✓✓), 3: Read (✓✓ blue)
    is_deleted TINYINT(1) DEFAULT 0,
    reply_to_id INT DEFAULT NULL,           -- ID pesan yang di-reply
    forwarded_from_id INT DEFAULT NULL,     -- ID pesan asli yang di-forward
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_conversation (sender_id, receiver_id),
    INDEX idx_created (created_at),
    INDEX idx_status (status),
    INDEX idx_reply (reply_to_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
