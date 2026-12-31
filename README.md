# Nyelip Garut Kota

Game web menyalip mepet di jalanan Garut kota. Semua aset dibuat sendiri (prosedural Three.js), terinspirasi mekanisme umum game menyalip, bukan salinan aset/kode game lain.

## Cara main
- Keyboard: ←/→ atau A/D pindah lajur, ↑/W gas, ↓/S rem, H klakson, Enter mulai/restart.
- HP: geser kiri-kanan buat nyelip, tahan tombol GAS / REM.
- Nyalip mepet kendaraan lain saat lebih kencang = poin, makin mepet dan makin kencang makin besar. Nyalip beruntun dalam 4 detik menaikkan kombo (pengali sampai x8). Nabrak mengurangi nyawa (3 nyawa), skor terbaik tersimpan lokal.
- Rute berganti nama jalan tiap 600 m: Jl. Ahmad Yani → Jl. Ciledug → Alun-Alun Garut → Jl. Siliwangi → Jl. Sudirman → Jl. Papandayan → Jl. Bratayudha → Jl. Guntur → Jl. Bank → Jl. Mandalagiri. Nama jalan tampil di HUD dan papan hijau di atas jalan. Ini penanda rute terinspirasi jalan Garut, bukan peta akurat.

## Jalan lokal
`python3 -m http.server 8000` di folder ini, buka http://localhost:8000
Three.js r170 dimuat dari CDN jsdelivr (file lokal cadangan ada di `vendor/three.module.js`).
Tambah `?lowfx=1` buat mode hemat efek (tanpa bayangan/antialias). Game juga otomatis menurunkan efek kalau FPS rendah berkelanjutan.

## Status deploy
Deploy Vercel dicoba 2026-12-31, ditolak 403: scope tim `mochmaulana347s-projects` minta re-autentikasi. Perlu user menyetujui akses tim lagi di konektor Vercel, lalu deploy diulang (file siap: index.html + game.js).

## Versi 2,5D
Kendaraan, fasad ruko Garut, langit sore gunung, dan aspal memakai gambar generate original di `assets/` (sprite billboard, bayangan kontak, pantulan lampu rem, kabut sore). Skor nyalip mepet di atas 25 km/jam, kombo 3 detik pengali sampai x5.
