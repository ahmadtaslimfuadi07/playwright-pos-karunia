# Playwright User Guide Generator

Proyek Playwright standalone untuk menghasilkan user guide otomatis (Markdown
+ HTML) dari aplikasi loyalty/POS console (Next.js) Esteh Karunia. Playwright
login ke aplikasi, mengunjungi setiap halaman/modul, mengambil screenshot
full-page, lalu merangkumnya menjadi dokumentasi.

Target aplikasi diatur lewat `APP_URL` di `.env` — bisa berupa dev server
lokal (`http://localhost:5011`) atau URL yang sudah online (mis.
`https://v2fepos.rencanacerdas.com`, yang dipakai saat ini). Proyek ini tidak
menjalankan aplikasinya sendiri; pastikan `APP_URL` sudah bisa diakses
(dibuka manual di browser) sebelum menjalankan script apa pun di sini.

## Struktur Proyek

```
playwright-user-guide/
├── package.json
├── playwright.config.ts
├── .env.example
├── src/
│   ├── auth/login.ts          # Helper login reusable, simpan storage state per user
│   ├── auth/users.ts          # Daftar 4 role (super admin, admin ladang bintaro, dst)
│   ├── pages/pageMap.ts       # Mapping semua route -> nama modul
│   ├── guides/captureGuide.ts # Logic screenshot + generate markdown
│   ├── utils/htmlGenerator.ts # Konversi markdown ke HTML dengan styling (guide per-halaman & discovery)
│   ├── discovery/
│   │   ├── inspectPage.ts       # Scan button/input + selector hint per halaman
│   │   └── inventoryReport.ts   # Generate page-inventory.md/.html
│   └── scenarios/
│       ├── types.ts           # Tipe Scenario / ScenarioStep / ScenarioAction
│       ├── runner.ts          # Eksekusi skenario, ganti-ganti user antar langkah
│       └── manualGuide.ts     # Generate manual guide naratif (gaya contoh/manual-guide-produksi.html)
├── scenarios/                  # Skenario yang kamu tulis (1 file = 1 alur kerja)
│   └── tambah-driver.ts         # Skenario nyata: tambah driver baru
├── contoh/                     # Referensi visual (bukan bagian dari kode)
│   ├── manual-guide-produksi.html
│   └── foto-ktp/                # Contoh file untuk field upload foto
├── scripts/
│   ├── generate-guide.ts      # Entry point guide per-halaman: login tiap role, jalankan semua step
│   ├── discover-pages.ts      # Entry point discovery: cek semua halaman + grab button/input
│   └── run-scenario.ts        # Entry point skenario: jalankan 1 atau semua file di scenarios/
├── tests/userguide.spec.ts    # Playwright test file (alternatif via `npx playwright test`)
└── output/                    # Hasil generate (di-gitignore)
    ├── index.html                       # Landing page berisi link ke guide tiap role
    ├── super-admin/
    │   ├── screenshots/
    │   ├── user-guide.md
    │   └── user-guide.html
    ├── admin-ladang-bintaro/...
    ├── admin-ladang-mampang/...
    ├── admin-produksi-bintaro/...
    ├── discovery/
    │   └── super-admin/
    │       ├── screenshots/
    │       ├── page-inventory.md
    │       ├── page-inventory.html
    │       └── page-inventory.json
    └── scenarios/
        ├── index.html
        └── tambah-driver/
            ├── screenshots/
            ├── manual-guide.md
            └── manual-guide.html
```

Setiap role punya kredensial login sendiri (lihat `.env.example`) sehingga
tiap guide hanya berisi halaman yang benar-benar bisa diakses role tersebut —
halaman yang di-redirect ke `/signin` untuk role itu otomatis ditandai
"dilewati" di dokumennya.

## Setup

1. Install dependencies:

   ```bash
   npm install
   npx playwright install chromium
   ```

2. Salin file environment dan isi kredensial:

   ```bash
   cp .env.example .env
   ```

   Edit `.env` dan isi kredensial untuk role yang mau di-generate guide-nya
   (isi minimal satu, sisanya boleh dikosongkan — role dengan kredensial
   kosong otomatis dilewati):

   ```
   APP_URL=http://localhost:5011

   SUPERADMIN_EMAIL=
   SUPERADMIN_PASSWORD=

   ADMIN_LADANG_BINTARO_EMAIL=
   ADMIN_LADANG_BINTARO_PASSWORD=

   ADMIN_LADANG_MAMPANG_EMAIL=
   ADMIN_LADANG_MAMPANG_PASSWORD=

   ADMIN_PRODUKSI_BINTARO_EMAIL=
   ADMIN_PRODUKSI_BINTARO_PASSWORD=
   ```

   `APP_URL` boleh diisi URL apa saja selama bisa diakses dari komputer ini —
   dev server lokal (`http://localhost:5011`, jalankan `npm run dev` di folder
   proyek Next.js-nya) atau URL yang sudah online/staging (mis.
   `https://v2fepos.rencanacerdas.com`).

3. Pastikan `APP_URL` bisa dibuka manual di browser dan kamu punya kredensial
   login yang valid untuk minimal satu role di atas.

## Cara Pakai

### Generate user guide untuk semua role

```bash
npm run generate
```

Untuk setiap role di `src/auth/users.ts` yang kredensialnya terisi di `.env`,
script akan:

1. Login ke aplikasi via `/signin` dengan kredensial role tersebut dan
   menyimpan session ke `playwright/.auth/{role-key}.json`.
2. Mengunjungi setiap route pada `src/pages/pageMap.ts`.
3. Mengambil screenshot full-page untuk tiap halaman ke
   `output/{role-key}/screenshots/`.
4. Mengekstrak judul (`<h1>`/`<title>`), deskripsi, dan daftar tombol aksi
   dari tiap halaman.
5. Menulis `output/{role-key}/user-guide.md` dan `user-guide.html`.

Setelah semua role selesai, `output/index.html` ditulis berisi link ke guide
tiap role. Halaman yang redirect ke `/signin` untuk role tertentu (biasanya
karena akun itu tidak punya permission ke modul tersebut) dilewati secara
otomatis dan dicatat di log console serta ditandai di dalam dokumen role itu
sebagai halaman yang dilewati.

### Generate untuk satu role saja

```bash
npm run generate -- --user=admin-ladang-bintaro
```

Key role yang valid: `super-admin`, `admin-ladang-bintaro`,
`admin-ladang-mampang`, `admin-produksi-bintaro` (lihat `src/auth/users.ts`).

### Generate satu halaman saja

```bash
npm run generate:single -- --route=/inventaris/po
npm run generate:single -- --route=/inventaris/po --user=admin-ladang-bintaro
```

Ini akan login, meng-capture hanya route yang diminta (untuk satu role atau
semua role yang punya kredensial), lalu menggabungkan hasilnya dengan entri
lain yang sudah ada di `pageMap.ts` (halaman lain akan ditandai sebagai
"belum di-capture pada run ini") sehingga struktur dokumen tetap lengkap.

### Melihat hasil di browser

```bash
npm run serve
```

Menjalankan `http-server` di folder `output/` (default port 8080) dan
membuka `index.html` — dari situ tinggal klik guide role yang mau dilihat.

### Menjalankan via Playwright Test Runner

Sebagai alternatif dari `scripts/generate-guide.ts`, tersedia juga
`tests/userguide.spec.ts` yang menjalankan alur yang sama lewat
`npx playwright test`, berguna jika ingin memanfaatkan reporter/trace/video
bawaan Playwright saat debugging halaman yang bermasalah.

```bash
npx playwright test
```

## Discovery (Cek Semua Halaman + Grab Button/Input)

Sebelum menulis skenario, jalankan ini dulu untuk mengecek semua halaman bisa
dibuka pakai akun tertentu (default: super admin), dan sekaligus mengambil
daftar button & input field tiap halaman lengkap dengan "selector hint" yang
siap dipakai di `scenarios/*.ts` — jadi tidak perlu menebak-nebak selector
lagi.

```bash
# Cek semua halaman pakai super admin (default)
npm run discover

# Pakai role lain
npm run discover -- --user=admin-ladang-bintaro

# Cek satu halaman saja
npm run discover -- --route=/master/driver
```

Hasilnya di `output/discovery/{role-key}/`:

- `page-inventory.md` / `.html` — laporan per halaman: screenshot, tabel
  field input (label, tag, type, selector hint), tabel tombol (label,
  selector hint, catatan kalau muncul berkali-kali seperti tombol per baris
  tabel).
- `page-inventory.json` — data mentah yang sama, buat referensi/copy-paste
  programatik.

Log console di akhir run juga meringkas: halaman mana yang ke-skip (redirect
ke `/signin`, biasanya karena permission), dan halaman mana yang kebuka tapi
tidak ada button/field terdeteksi (kemungkinan render-nya lambat atau
elemennya di dalam iframe).

## Skenario (Alur Kerja Lintas Halaman/User)

Selain guide per-halaman di atas, ada sistem terpisah untuk mendokumentasikan
**alur kerja** — urutan langkah yang mungkin melibatkan beberapa halaman dan
beberapa user berbeda (mis. PO → DO → Terima Barang di mana tiap langkah
dikerjakan role berbeda), dan menghasilkan **manual guide naratif** — bukan
laporan otomasi mentah — dengan gaya persis seperti
`contoh/manual-guide-produksi.html`: judul langkah bernomor + badge role,
paragraf penjelasan, dan satu screenshot (di-inline sebagai base64 di HTML)
per langkah.

Tiap skenario adalah 1 file TypeScript di folder `scenarios/`. Lihat
`scenarios/tambah-driver.ts` sebagai contoh skenario nyata (sudah pernah
dijalankan dan berhasil menyimpan driver baru di aplikasi), atau contoh
ringkas berikut:

```ts
import { defineScenario } from '../src/scenarios/types';

export default defineScenario({
  key: 'tambah-driver',              // dipakai untuk nama folder output
  title: 'Menambahkan Driver Baru',
  description: 'Alur menambahkan data driver baru pada Master Data Driver.',
  steps: [
    {
      title: 'Membuka Halaman Tambah Driver',
      user: 'super-admin',            // key dari src/auth/users.ts -> otomatis login sebagai role ini
      route: '/master/driver',
      description:
        'Halaman ini diakses melalui menu **Master** kemudian **Driver**. Tekan ' +
        'tombol **Tambah Driver** untuk membuka form pendaftaran driver baru.',
      caption: 'Halaman daftar Driver, sebelum menambahkan driver baru.',
      actions: [
        { type: 'click', selector: 'button:has-text("Tambah Driver")', label: 'Tekan tombol "Tambah Driver"' },
      ],
      waitForSelector: 'input[name="nik"]',
    },
    // ...langkah berikutnya
  ],
});
```

Field yang tersedia:

- `steps[].user` — key role (`super-admin`, `admin-ladang-bintaro`,
  `admin-ladang-mampang`, `admin-produksi-bintaro`). Ganti user antar langkah
  otomatis di-handle runner: tiap role dapat browser context/session sendiri
  (login sekali, dipakai ulang kalau role yang sama muncul lagi di langkah
  berikutnya). Badge singkat tiap role (`SA`, `ALB`, `ALM`, `APB`) diatur di
  `src/auth/users.ts` dan otomatis muncul di judul tiap langkah pada guide.
- `steps[].route` — opsional, kalau ada akan `page.goto()` ke route ini di
  awal langkah. Kalau tidak ada, lanjut di halaman terakhir user itu.
- `steps[].description` — **paragraf naratif** yang ditampilkan apa adanya di
  guide (bukan auto-generated dari action). Tulis dalam bahasa manusia,
  sebut nama field/tombol dengan `**tebal**`. Pisahkan dengan `\n\n` untuk
  paragraf baru.
- `steps[].caption` — teks italic pendek di bawah screenshot langkah itu.
- `steps[].actions[]` — daftar interaksi, dieksekusi berurutan (tidak
  ditampilkan sebagai bullet di guide — hanya `description`/`caption` yang
  tampil; actions murni untuk menjalankan browsernya):
  - `{ type: 'fill', selector, value, label? }`
  - `{ type: 'click', selector, label? }`
  - `{ type: 'select', selector, value, label? }` (dropdown `<select>`)
  - `{ type: 'check', selector, label? }` (checkbox/radio)
  - `{ type: 'upload', selector, filePath, label? }` (`input[type="file"]`,
    `filePath` relatif ke root proyek atau absolut)
  - `{ type: 'waitFor', selector }`
  - `{ type: 'waitForTimeout', ms }`
  - `{ type: 'note', text }` — tidak menyentuh halaman, cuma catatan internal.
- `steps[].screenshot` — default `true`, screenshot diambil di akhir langkah.

Selector di atas hanya contoh. Jalankan `npm run discover` terlebih dulu
(lihat bagian **Discovery** di atas) untuk dapat daftar selector asli tiap
halaman. Untuk elemen yang baru muncul setelah interaksi (mis. field di
dalam form/modal yang baru terbuka setelah klik tombol), `discover` tidak
menjangkaunya — cek manual lewat DevTools > Inspect saat elemen itu terbuka.

### Menjalankan skenario

```bash
# Jalankan semua file di scenarios/
npm run scenario

# Jalankan satu file saja
npm run scenario -- --file=scenarios/tambah-driver.ts
```

Hasilnya ditulis ke `output/scenarios/{key}/manual-guide.md` dan `.html`.
File `.md` menyimpan screenshot sebagai path relatif (ringan, enak untuk
diff di git); file `.html` meng-inline semua screenshot sebagai base64
sehingga jadi satu file mandiri yang bisa dibuka langsung di browser atau
dikirim ke orang lain tanpa folder `screenshots/`.

Kalau ada langkah yang gagal (mis. kredensial role belum diisi, atau
selector tidak ketemu), langkah itu ditandai gagal di dokumen dan log
console, tapi langkah lain tetap lanjut dijalankan.

**Perhatian:** skenario yang benar-benar klik tombol submit/simpan akan
membuat/mengubah data sungguhan di aplikasi (bukan cuma screenshot pasif
seperti `generate`/`discover`). Pakai data yang jelas fiktif (seperti pada
`tambah-driver.ts`) supaya gampang dibedakan dan dihapus manual dari data
asli.

## Menambah / Mengubah Modul

Edit `src/pages/pageMap.ts` dan tambahkan/objek `PageConfig` baru:

```ts
{
  route: '/modul-baru',
  name: 'Nama Halaman',
  module: 'Nama Modul',
  description: 'Deskripsi singkat halaman.',
  waitForSelector: '[data-testid="konten-utama"]', // opsional
  skipIfNoPermission: true, // opsional
}
```

## Troubleshooting

- **Login gagal / timeout menunggu redirect**: `src/auth/login.ts` sudah
  disesuaikan untuk form login aplikasi ini — field email-nya Material-UI
  `<input type="text">` tanpa `name`/`id`, jadi dicari lewat elemen
  `.MuiFormControl-root` yang mengandung teks label "Email". Kalau aplikasi
  di-redesign dan form login berubah drastis (bukan cuma ganti warna/layout),
  cek lagi selector `emailInput`/`passwordInput`/`submitButton` di file itu.
- **Selector di skenario tidak ketemu setelah UI berubah**: jalankan ulang
  `npm run discover` untuk halaman terkait, field yang di-generate React
  (`id` berbentuk `:r0:`, dst.) memang bisa berubah antar reload — pakai
  `name`/`placeholder` di `page-inventory.md` kalau tersedia, itu lebih stabil.
- **Screenshot gagal**: `capturePageGuide` sudah melakukan retry otomatis
  hingga 3x sebelum menandai halaman sebagai gagal di-screenshot.
- **Halaman selalu ter-skip**: kemungkinan akun role tersebut memang tidak
  punya permission ke modul itu (ini normal dan diharapkan untuk role selain
  super admin), atau route memang me-redirect balik ke `/signin` ketika sesi
  tidak valid.
- **Role tidak ikut ter-generate**: cek log `npm run generate` — role dengan
  kredensial kosong di `.env` akan dicatat sebagai "Dilewati" dan tidak
  menggagalkan run untuk role lain.
