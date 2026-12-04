# ⚡ Memories Forces Class XII-IPA ⚡

Selamat datang di website kenangan Kelas XII IPA MA ASSA'ADAH!

Website ini dibuat untuk mengabadikan momen-momen indah, foto, video, dan kenangan selama perjalanan kelas X-XI-XII IPA. Semua anggota kelas dapat melihat, mengenang, dan berbagi cerita di sini.

---

## ✨ Fitur Utama
- **Galeri Foto & Video**: Kumpulan foto dan video kenangan, lengkap dengan kategori (Cewe, Cowo, Together, Bromo, Random, Sigma, Bonus, dll).
- **Pratinjau galeri**: Buka foto atau video dalam popup dengan latar blur yang menyesuaikan media, geser atau gunakan tombol untuk berpindah, dan simpan file ke perangkat. Video menampilkan preview frame saat kategori dibuka. Galeri mobile menggunakan dua kolom tanpa caption media.
- **Upload otomatis**: Bot WhatsApp menambah file media dan entri `gallery.json`; situs menampilkan unggahan di filter kategori yang sesuai setelah deployment.
- **Filter Galeri**: Pilih kategori untuk melihat koleksi sesuai tema.
- **Atur susunan galeri**: Editor yang diizinkan dapat menyusun ulang media dengan drag-and-drop per kategori; file asli tidak dipindahkan.
- **Profil Anggota**: Lihat daftar anggota kelas beserta foto absen.
- **Direktori Guru & Anggota**: Foto kepala sekolah ditampilkan di tengah di atas jajaran guru, lalu diikuti grid 35 anggota kelas dengan lima anggota terakhir di tengah.
- **Denah Kelas**: Lihat denah tempat duduk yang sama untuk kelas X, XI, dan XII, dengan foto wali kelas masing-masing pada navigasi tingkat kelas.
- **Saran & Masukan**: Kirimkan saran atau pesan melalui WhatsApp, Instagram, atau TikTok.
- **Tampilan Modern & Responsive**: Desain elegan, nyaman di HP maupun PC.

---

## 🔐 Menyiapkan Editor Susunan Galeri
Editor menggunakan Supabase Auth dan Row Level Security agar hanya email yang diizinkan dapat menyimpan susunan media.

1. Buat proyek Supabase.
2. Jalankan `supabase/gallery-layouts.sql` melalui SQL Editor Supabase.
3. Undang akun editor melalui **Authentication → Users**, lalu tambahkan email yang diizinkan ke `public.gallery_layout_editors`:
   ```sql
   insert into public.gallery_layout_editors (email)
   values ('email-kamu@example.com'), ('teman@example.com')
   on conflict (email) do nothing;
   ```
4. Di pengaturan URL Supabase Auth, izinkan URL situs yang dipakai untuk membuka tautan masuk, termasuk URL produksi.
5. Isi `url` dan `anonKey` di `supabase-config.js` menggunakan Project URL dan publishable/anon key Supabase. Kunci ini memang untuk frontend; jangan pernah memasukkan `service_role` key.
6. Deploy situs. Editor mengirim tautan masuk ke email; setelah masuk, pilih kategori tertentu, geser media, lalu simpan. Kategori **Semua** hanya untuk melihat dan tidak dapat diurutkan sekaligus.

---

## 🚀 Cara Menggunakan
1. **Buka Website**
   - Jalankan `index.html` di browser favoritmu.
2. **Navigasi Menu**
   - Gunakan sidebar/menu untuk berpindah antar halaman (Home, Anggota, Galeri, Saran).
3. **Filter Galeri**
   - Klik tombol kategori untuk menampilkan foto/video sesuai tema.
4. **Kirim Saran**
   - Klik "Saran dan Masukan" lalu pilih platform yang diinginkan.

---

## 📁 Struktur Folder
- `index.html` : Halaman utama website
- `Video/` : Kumpulan video kenangan
- `Bonus/` : Foto/video bonus spesial
- `Poto Cewe/`, `Poto Cowo/`, `Together/`, dll : Kategori foto
- `anggota/` : Foto absen anggota kelas
- `gallery.json` : Manifest media yang diunggah melalui bot
- `uploads/` : Media baru dari bot, dikelompokkan berdasarkan kategori

---

## 🙏 Terima Kasih
- Allah SWT
- Semua anggota Kelas XII IPA MA ASSA'ADAH
- Vscode, Cursor, dan AI GPT
- Semua yang sudah berkontribusi dan mendukung website ini

---

> "Kenangan boleh berlalu, tapi persahabatan dan cerita kita akan selalu abadi di sini."
   My Website https://memories-class-xii.vercel.app/

---

**© 2025 Memories Forces Class XII-IPA. All rights reserved.**
