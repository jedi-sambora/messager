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

Aplikasi ini menggunakan pendekatan _Hybrid_ untuk memaksimalkan fungsi masing-masing teknologi:

| Komponen             | Teknologi                 | Peran                                                                     |
| :------------------- | :------------------------ | :------------------------------------------------------------------------ |
| **Frontend**         | **Kendo UI & jQuery**     | UI/UX yang elegan, profesional, dan reaktif (Light Green Theme).          |
| **Backend API**      | **PHP (PDO Preparation)** | Menangani login, riwayat chat, upload file, dan keamanan database.        |
| **Real-Time Engine** | **Node.js & Socket.io**   | Menangani _event_ pengiriman pesan instan, status online, dan notifikasi. |
| **Database**         | **MySQL**                 | Penyimpanan utama user, metadata pesan, dan konfigurasi sistem.           |
| **Server**           | **Local Web Server**      | Apache/Nginx yang menjalankan PHP dan Node.js secara berdampingan.        |
| \*\*Library          | di folder assets          |

### Alur Kerja Hybrid:

1.  **Pengiriman:** Client mengirim pesan via AJAX (PHP) untuk disimpan ke MySQL.
2.  **Penyiaran:** Setelah sukses disimpan, PHP atau Client memicu **Socket.io** untuk mengirim pesan tersebut ke penerima secara instan.
3.  **Sinkronisasi:** Saat aplikasi dibuka, Kendo UI akan memuat riwayat 30 hari terakhir melalui API PHP.

---

## 5. Antarmuka Pengguna (UI/UX)

- **Tema:** Skema warna hijau muda (_Light Green_) yang segar dan profesional.
- **Komponen:** Menggunakan `kendoListView` untuk bubble chat dan `kendoUpload` untuk manajemen file.
- **Kesan:** Bersih, elegan, dan meniru struktur navigasi WhatsApp (Sidebar kontak + Jendela chat utama).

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

- **Auto-Delete:** Menghapus rekaman di tabel `messages` dan file fisik di folder `/uploads/` yang `created_at`-nya $> 30$ hari.
- **Query:** `DELETE FROM messages WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY);`

---

catatan

- message send rata kanan
- message receipe rata kiri.
- warna baground beda untuk send and receipe
- input massage Panjang selebar (max) panel chat
- opsi clear chat

---

## 8. Deployment & Running Socket.io Server

### A. Development (Windows/XAMPP)

Untuk lingkungan development dengan XAMPP di Windows:

**Cara Manual:**

1. Pastikan XAMPP (Apache + MySQL) sudah running
2. Buka Command Prompt/Terminal
3. Navigasi ke folder project:
   ```cmd
   cd c:\xampp\htdocs\messager
   ```
4. Install dependencies (hanya sekali):
   ```cmd
   npm install --production
   ```
5. Jalankan Socket.io server:
   ```cmd
   node server.js
   ```
   Atau double-click file `start.bat`

**Port Default:** 3000

---

### B. Production (Linux Server) ⭐ RECOMMENDED

Untuk production server Linux (Ubuntu/Debian/CentOS), gunakan **PM2 Process Manager** untuk stabilitas dan auto-restart.

#### **1. Install Node.js & NPM**

**Ubuntu/Debian:**

```bash
sudo apt update
sudo apt install nodejs npm
```

**CentOS/RHEL:**

```bash
sudo yum install nodejs npm
```

#### **2. Upload Project ke Server**

```bash
# Upload semua file ke folder web server
sudo mkdir -p /var/www/html/messager
# Upload files ke folder tersebut
```

#### **3. Install Dependencies**

```bash
cd /var/www/html/messager
npm install --production
```

#### **4. Install PM2 (Process Manager)**

```bash
sudo npm install -g pm2
```

#### **5. Jalankan Socket.io Server dengan PM2**

```bash
pm2 start server.js --name "Messager-SocketIO"
```

#### **6. Auto-start saat Server Boot**

```bash
# Generate startup script
pm2 startup

# Save current process list
pm2 save
```

Sekarang Socket.io server akan **otomatis jalan** setiap kali server Linux direstart!

---

### C. Manajemen Server dengan PM2

| Perintah                        | Fungsi                               |
| ------------------------------- | ------------------------------------ |
| `pm2 list`                      | Lihat status semua process           |
| `pm2 restart Messager-SocketIO` | Restart server (setelah update code) |
| `pm2 stop Messager-SocketIO`    | Hentikan server                      |
| `pm2 logs Messager-SocketIO`    | **Lihat log real-time** (debugging)  |
| `pm2 monit`                     | Monitor CPU & RAM usage              |
| `pm2 delete Messager-SocketIO`  | Hapus dari PM2                       |

---

### D. Konfigurasi Firewall

Buka port 3000 di firewall Linux:

**UFW (Ubuntu/Debian):**

```bash
sudo ufw allow 3000/tcp
sudo ufw reload
```

**Firewalld (CentOS/RHEL):**

```bash
sudo firewall-cmd --permanent --add-port=3000/tcp
sudo firewall-cmd --reload
```

---

### E. Port Configuration

Jika port 3000 sudah digunakan atau ingin diganti:

**1. Edit `server.js`:**

```javascript
const PORT = process.env.PORT || 3000; // Ganti angka 3000
```

**2. Edit `index.html` (line ~213):**

```javascript
script.src = 'http://' + host + ':3001/socket.io/socket.io.js'; // Sesuaikan port
```

**3. Restart server:**

```bash
pm2 restart Messager-SocketIO
```

---

### F. Checklist Deployment Server

Sebelum aplikasi bisa digunakan, pastikan semua service ini running:

| Service                 | Status     | Cara Cek                        |
| ----------------------- | ---------- | ------------------------------- |
| **Apache/Nginx**        | ✅ Running | `sudo systemctl status apache2` |
| **MySQL**               | ✅ Running | `sudo systemctl status mysql`   |
| **Node.js (Socket.io)** | ✅ Running | `pm2 list`                      |
| **Firewall Port 3000**  | ✅ Open    | `sudo ufw status`               |

**User Access:**

```
http://<IP-SERVER>/messager/index.html
Contoh: http://192.168.1.100/messager/index.html
```

---

### G. Troubleshooting

| Masalah                          | Solusi                                     |
| -------------------------------- | ------------------------------------------ |
| **Port 3000 sudah digunakan**    | Ganti port di `server.js` dan `index.html` |
| **Socket.io tidak connect**      | Cek firewall port 3000 terbuka             |
| **PM2 error: command not found** | Install dengan: `sudo npm install -g pm2`  |
| **Server tidak auto-start**      | Jalankan: `pm2 startup && pm2 save`        |
| **Lihat error logs**             | Jalankan: `pm2 logs Messager-SocketIO`     |

---

### H. Fitur Tab Blinking & Dynamic Favicon

Aplikasi ini dilengkapi dengan fitur notifikasi browser canggih:

**1. Dynamic Favicon:**

- **Default:** Chat bubble hijau (WhatsApp green)
- **Notification:** Badge merah saat ada pesan baru
- **Typing:** Animasi dots saat user lain mengetik

**2. Tab Blinking:**

- Title tab berkedip saat ada pesan masuk (tab tidak aktif)
- Format: `"Messager"` ↔ `"(1) Pesan Baru — Messager"`
- Otomatis berhenti saat user kembali ke tab

**Cara Kerja:**

1. User buka Messager di browser
2. User pindah ke tab lain
3. Ada pesan masuk → Favicon berubah + Title berkedip
4. User kembali ke tab → Blinking berhenti otomatis

**Dependencies:** Semua asset (fonts, icons) sudah **100% lokal**, tidak butuh internet!

---
