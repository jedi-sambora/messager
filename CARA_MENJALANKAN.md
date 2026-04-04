# 🚀 Cara Menjalankan Messager

## ⚡ Quick Start (2 Langkah Mudah)

### 1️⃣ Start XAMPP
- Buka **XAMPP Control Panel**
- Start **Apache** dan **MySQL**
- Pastikan keduanya berwarna hijau ✅

### 2️⃣ Start Messager Server
**Opsi A - Double Click (MUDAH):**
```
Double click file: start.bat
```

**Opsi B - Manual:**
```bash
cd c:\xampp\htdocs\messager
npm start
```

### 3️⃣ Buka di Browser
```
http://localhost/messager/index.html
```

---

## 📋 Cara Testing Tab Blinking

### Persiapan:
1. ✅ XAMPP running (Apache + MySQL)
2. ✅ Messager server running (start.bat)
3. ✅ Setup user pertama kali via `install.php`

### Testing:
1. **Buka Messager** di browser
2. **Login** dengan username
3. **Buka tab browser lain** (Ctrl+T) - JANGAN tutup Messager
4. **Kirim pesan** dari user lain ke Anda
5. **Lihat tab Messager**:
   - ✅ Favicon berubah (badge merah)
   - ✅ Title berkedip: `Messager` ↔ `(1) Pesan Baru`
6. **Kembali ke tab Messager** - blinking berhenti otomatis

---

## 🐛 Troubleshooting

### Error: "Socket.io not available"
**Penyebab:** Node.js server belum running

**Solusi:**
1. Buka terminal/command prompt
2. Jalankan:
   ```bash
   cd c:\xampp\htdocs\messager
   npm start
   ```
3. Atau double click `start.bat`

### Error: "Port 3000 already in use"
**Penyebab:** Ada aplikasi lain menggunakan port 3000

**Solusi:**
1. Tutup aplikasi yang menggunakan port 3000
2. Atau edit `server.js`, ubah port:
   ```javascript
   const PORT = process.env.PORT || 3001;  // Ganti ke 3001
   ```
3. Edit juga di `index.html` line ~213:
   ```javascript
   script.src = 'http://' + host + ':3001/socket.io/socket.io.js';
   ```

### Error: "Database connection failed"
**Penyebab:** MySQL belum running atau credentials salah

**Solusi:**
1. Pastikan MySQL running di XAMPP
2. Akses `http://localhost/messager/install.php` untuk setup database

### Favicon tidak berubah
**Penyebab:** Browser cache atau file SVG tidak ditemukan

**Solusi:**
1. Clear browser cache (Ctrl+Shift+Delete)
2. Hard refresh (Ctrl+F5)
3. Cek file ada di `assets/img/favicon-*.svg`

---

## 📁 Struktur File Penting

```
messager/
├── start.bat                 ← Double click untuk start server
├── server.js                 ← Socket.io server (port 3000)
├── index.html               ← Main aplikasi
├── api.php                  ← REST API
├── db.php                   ← Database connection
├── install.php              ← Setup database
├── assets/
│   ├── img/
│   │   ├── favicon-default.svg
│   │   ├── favicon-notification.svg
│   │   └── favicon-typing.svg
│   ├── js/app.js            ← Main JavaScript + TabManager
│   ├── fonts/               ← Google Fonts (lokal)
│   └── fontawesome/         ← Font Awesome (lokal)
└── test_tab_blink.html      ← Test standalone
```

---

## 🎯 Fitur Tab Blinking

### Kapan Blinking Aktif:
- ✅ Tab tidak aktif (user di tab lain)
- ✅ Ada pesan masuk dari user lain
- ✅ Unread count > 0

### Kapan Blinking Berhenti:
- ✅ User kembali ke tab Messager
- ✅ User membaca chat yang belum dibaca
- ✅ Tab mendapat focus

### Favicon Otomatis Berubah:
| Status | Favicon | Keterangan |
|--------|---------|------------|
| Normal | 💬 Hijau | Tidak ada notifikasi |
| Ada Pesan | 🔴 Hijau + Badge | Pesan belum dibaca |
| Typing | ⚡ Hijau + Dots | User lain sedang mengetik |

---

## 📞 Bantuan

Jika masih ada masalah:
1. Buka **Console** browser (F12)
2. Lihat pesan error
3. Screenshot dan laporkan

---

**Enjoy Messaging! 💬**
