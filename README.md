

---

# PRD: WhatsApp Local Clone (Internal Office Messenger) - Versi 1.1

## 1. Ringkasan Proyek
Membangun aplikasi pesan instan khusus jaringan lokal (LAN/Wi-Fi) yang menggabungkan keandalan **PHP/MySQL** untuk manajemen data dan kecepatan **Node.js/Socket.io** untuk komunikasi *real-time*. Antarmuka akan mengadopsi desain WhatsApp dengan sentuhan profesional dan elegan.

## 2. Target Pengguna & Platform
* **Target Pengguna:** Karyawan internal kantor.
* **Platform:** Web-based (Responsive) & Mobile Hybrid (Capacitor/Cordova).
* **Infrastruktur:** Server lokal (Self-hosted) tanpa ketergantungan pada internet luar.

## 3. Fitur Utama (Functional Requirements)

### A. Komunikasi Real-Time
* **One-on-One Chat:** Percakapan privat antar pengguna.
   * repaly dan forward messages
* **Indikator Status:**
    * *Online/Offline Presence* (Status keaktifan).
    * *Typing Indicator* ("Sedang mengetik...").
* **Sistem Centang (Message Ticks):**
    * Centang 1: Pesan masuk ke Database (via PHP).
    * Centang 2: Pesan diterima client tujuan (via Socket.io).
    * Centang Biru: Pesan dibaca (Event saat jendela chat dibuka).
* satu computer tidak boleh lebih dari satu account. jika log out akun yang lama di hapus.
* kirim attachment ada caption.


### B. Manajemen Media & Pesan
* **File Sharing:** Pengiriman gambar, video, dan dokumen melalui server lokal.
* **Search & History:** Pencarian riwayat pesan dan daftar anggota kantor.
* **Message Control:** Fitur hapus pesan dan *clear chat*.
* **Retention Policy:** Penghapusan otomatis data chat dan media yang lebih tua dari **30 hari**.

---

## 4. Arsitektur Teknologi (Technical Stack)

Aplikasi ini menggunakan pendekatan *Hybrid* untuk memaksimalkan fungsi masing-masing teknologi:

| Komponen | Teknologi | Peran |
| :--- | :--- | :--- |
| **Frontend** | **Kendo UI & jQuery** | UI/UX yang elegan, profesional, dan reaktif (Light Green Theme). |
| **Backend API** | **PHP (PDO Preparation)** | Menangani login, riwayat chat, upload file, dan keamanan database. |
| **Real-Time Engine** | **Node.js & Socket.io** | Menangani *event* pengiriman pesan instan, status online, dan notifikasi. |
| **Database** | **MySQL** | Penyimpanan utama user, metadata pesan, dan konfigurasi sistem. |
| **Server** | **Local Web Server** | Apache/Nginx yang menjalankan PHP dan Node.js secara berdampingan. |
| **Library | di folder assets 

### Alur Kerja Hybrid:
1.  **Pengiriman:** Client mengirim pesan via AJAX (PHP) untuk disimpan ke MySQL.
2.  **Penyiaran:** Setelah sukses disimpan, PHP atau Client memicu **Socket.io** untuk mengirim pesan tersebut ke penerima secara instan.
3.  **Sinkronisasi:** Saat aplikasi dibuka, Kendo UI akan memuat riwayat 30 hari terakhir melalui API PHP.

---

## 5. Antarmuka Pengguna (UI/UX)
* **Tema:** Skema warna hijau muda (*Light Green*) yang segar dan profesional.
* **Komponen:** Menggunakan `kendoListView` untuk bubble chat dan `kendoUpload` untuk manajemen file.
* **Kesan:** Bersih, elegan, dan meniru struktur navigasi WhatsApp (Sidebar kontak + Jendela chat utama).

---

## 6. Skema Database (MySQL - PDO Optimized)

Berikut adalah struktur tabel yang direkomendasikan untuk mendukung fitur yang diminta:

```sql
-- Tabel User Sederhana
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nickname VARCHAR(50) NOT NULL,
    is_online TINYINT(1) DEFAULT 0,
    last_active DATETIME,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabel Pesan
CREATE TABLE messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sender_id INT NOT NULL,
    receiver_id INT NOT NULL,
    message_text TEXT,
    file_path VARCHAR(255) DEFAULT NULL,
    file_type ENUM('image', 'video', 'document', 'none') DEFAULT 'none',
    status TINYINT(1) DEFAULT 1, -- 1: Sent, 2: Delivered, 3: Read
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (sender_id, receiver_id),
    INDEX (created_at)
);
```

---

## 7. Pemeliharaan Data (Maintenance)
Untuk menjaga performa server lokal tetap ringan, sistem akan menjalankan perintah rutin (Cron Job atau Task Scheduler):
* **Auto-Delete:** Menghapus rekaman di tabel `messages` dan file fisik di folder `/uploads/` yang `created_at`-nya $> 30$ hari.
* **Query:** `DELETE FROM messages WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY);`

---
catatan
  - message send rata kanan
 - message receipe rata kiri.
 - warna baground beda untuk send and receipe
- input massage Panjang selebar (max) panel chat
- opsi clear chat
- opsi forward chat dan replay


