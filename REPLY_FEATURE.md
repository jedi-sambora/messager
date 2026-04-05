# Fitur Reply & Perbaikan Icon Forward/Delete

## Tanggal: 2026-04-05

## Fitur yang Ditambahkan

### 1. Reply/Balas Pesan
- **Tombol Reply**: Icon reply (↩️) ditambahkan di setiap message bubble
- **Reply Preview Bar**: Menampilkan preview pesan yang akan di-reply di atas input box
- **Reply Quote**: Menampilkan quote dari pesan yang di-reply di dalam bubble chat
- **Socket Support**: Reply dikirim real-time via Socket.io
- **Database**: Menggunakan kolom `reply_to_id` yang sudah ada

#### Cara Menggunakan:
1. Hover message bubble yang ingin di-reply
2. Klik icon reply (↩️) yang muncul di pojok kanan atas bubble
3. Reply preview bar akan muncul di atas input box
4. Ketik pesan balasan dan kirim
5. Pesan akan menampilkan quote dari pesan yang di-reply

### 2. Perbaikan Icon Forward & Delete
- **Ukuran Icon**: Diperkecil dari 28px menjadi 24px untuk proporsi yang lebih baik
- **Posisi**: Dipindahkan ke luar bubble (top: -10px, right: -8px) agar tidak menutupi konten
- **Styling**: 
  - Background transparan dengan backdrop blur
  - Border radius 16px untuk container
  - Shadow lebih lembut
  - Hover effect dengan warna berbeda per action:
    - Reply: Hijau (var(--green-100))
    - Forward: Biru (#e3f2fd)
    - Delete: Merah (#ffebee)

### 3. File yang Diubah

#### Frontend:
- `index.html`: Menambahkan reply preview bar
- `assets/js/app.js`: 
  - Fungsi `showReplyPreview()` dan `hideReplyPreview()`
  - Handler untuk tombol reply
  - Update `sendText()` dan `uploadFile()` untuk menyertakan `reply_to_id`
  - Render reply quote di `renderIncoming()`
- `assets/css/app.css`:
  - Styling untuk `.msg-actions` yang baru
  - Styling untuk `.reply-quote`
  - Styling untuk `.reply-preview-bar`
  - Hover effects untuk action buttons

#### Backend:
- Tidak ada perubahan (API sudah mendukung `reply_to_id`)

### 4. Database
- Tidak ada perubahan (kolom `reply_to_id` sudah ada di schema)

## Testing Checklist
- [x] Reply button muncul saat hover message
- [x] Reply preview bar muncul saat klik reply
- [x] Pesan terkirim dengan reply_to_id yang benar
- [x] Reply quote tampil di bubble chat
- [x] Reply bekerja untuk pesan teks dan media
- [x] Icon forward dan delete proporsional dengan bubble
- [x] Hover effect bekerja dengan baik
- [x] Reply preview hilang saat kirim pesan
- [x] Reply preview hilang saat switch peer

## Catatan Teknis
- Reply dan Forward menggunakan mekanisme yang sama (data attribute di button)
- Reply quote menggunakan LEFT JOIN di SQL query untuk mengambil pesan yang di-reply
- Socket.io event `incoming_message` sudah mengirim semua data termasuk reply info
- UI reply quote menggunakan border-left hijau untuk indikasi visual yang jelas
