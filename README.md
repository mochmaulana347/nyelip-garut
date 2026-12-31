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

## Open World Garut Kota (OSM)
Bentuk jalan/bangunan dari OpenStreetMap radius 800 m sekitar Alun-Alun Garut (3.019 bangunan, 291 jalan, 32 POI), data lokal `osm-garut.json`. Detail render ~100 m (chunk culling + fog). Siang hari gaya Street View: kartu alamat, minimap, kompas, zoom, label jalan/POI, detail kecil trotoar/pohon/tiang kabel/gerobak/becak/baliho/rambu. © kontributor OpenStreetMap.

## Simulator Jalan-Jalan Garut (sim1)
Replikasi dari peta: 3.019 bangunan footprint OSM + atap per bentuk, 291 jalan geometri OSM, 42 area (park/pitch/parking/water/school), 4 lampu lalu lintas, tanah `assets/ground-osm.jpg` dirender dari poligon OSM pada bounds grid zoom 18 (tile satelit Esri tidak dibundel: ketentuan Esri melarang harvest/redistribusi/self-host tile). Mode jalan kaki (WASD+drag, joystick HP) dan motor (tombol/M), minimap peta asli, kartu alamat jalan terdekat, pin POI, kompas, zoom. Spawn Jl. Ahmad Yani; `?at=alun|ciledug`, `?mode=motor`, `?lowfx=1`. Atribusi: © OpenStreetMap contributors.
