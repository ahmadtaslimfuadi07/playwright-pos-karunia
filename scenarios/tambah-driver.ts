import path from 'path';
import { defineScenario } from '../src/scenarios/types';

const KTP_PHOTO_PATH = path.join(process.cwd(), 'contoh', 'foto-ktp', 'ktp1.jpg');
const TODAY = new Date().toISOString().slice(0, 10);

export default defineScenario({
  key: 'tambah-driver',
  title: 'Menambahkan Driver Baru',
  description:
    'Dokumen ini menjelaskan alur menambahkan data driver baru pada Master Data Driver, ' +
    'mulai dari membuka form pendaftaran, mengisi data diri driver, mengunggah foto KTP, ' +
    'hingga data driver tersimpan dan tampil pada daftar driver. Alur ini dilakukan oleh Superadmin/Administrator.',
  steps: [
    {
      title: 'Membuka Halaman Tambah Driver',
      user: 'super-admin',
      route: '/master/driver',
      description:
        'Halaman ini diakses melalui menu **Master** kemudian **Driver**. Pada halaman daftar ' +
        'driver, tekan tombol **Tambah Driver** untuk membuka form pendaftaran driver baru.',
      caption: 'Halaman daftar Driver, sebelum menambahkan driver baru.',
      actions: [
        { type: 'click', selector: 'button:has-text("Tambah Driver")', label: 'Tekan tombol "Tambah Driver"' },
      ],
      waitForSelector: 'input[name="nik"]',
    },
    {
      title: 'Mengisi Informasi Driver',
      user: 'super-admin',
      description:
        'Pada form **Tambah Driver**, isi data wajib berikut: **NIK** (16 digit sesuai KTP), ' +
        '**Nama Driver** sesuai KTP, **No. Telepon** aktif, dan **Pool** — ketik nama pool pada ' +
        'kolom pencarian lalu pilih dari daftar yang muncul.\n\n' +
        'Data opsional seperti **Email** dan **Tanggal Bergabung** dapat diisi untuk melengkapi ' +
        'profil driver. Kolom **Jenis Kelamin** sudah memiliki nilai default dan dapat diubah bila ' +
        'diperlukan. Terakhir, isi **Alamat Tinggal** sesuai KTP atau alamat tempat tinggal saat ini.',
      caption: 'Form Tambah Driver setelah seluruh data wajib dan opsional terisi.',
      actions: [
        { type: 'fill', selector: 'input[name="nik"]', value: '1234567890123456', label: 'Isi NIK dengan "1234567890123456"' },
        { type: 'fill', selector: 'input[name="nama"]', value: 'TEST OTOMATIS - Hapus Setelah Cek', label: 'Isi Nama Driver dengan "TEST OTOMATIS - Hapus Setelah Cek"' },
        { type: 'fill', selector: 'input[name="phone"]', value: '6281234567890', label: 'Isi No. Telepon dengan "6281234567890"' },
        { type: 'click', selector: 'input[placeholder="Ketik untuk mencari pool..."]', label: 'Buka dropdown pencarian Pool' },
        { type: 'fill', selector: 'input[placeholder="Ketik untuk mencari pool..."]', value: 'Bintaro', label: 'Ketik "Bintaro" pada kolom Pool' },
        { type: 'waitForTimeout', ms: 800 },
        { type: 'click', selector: 'li[role="option"]:text-is("Bintaro")', label: 'Pilih Pool "Bintaro" dari daftar' },
        { type: 'fill', selector: 'input[name="email"]', value: 'test.otomatis@example.com', label: 'Isi Email dengan "test.otomatis@example.com"' },
        { type: 'fill', selector: 'input[name="tanggalGabung"]', value: TODAY, label: `Isi Tanggal Bergabung dengan "${TODAY}"` },
        { type: 'fill', selector: 'textarea[name="alamat"]', value: 'Alamat contoh untuk keperluan testing otomatis. Data ini aman untuk dihapus.', label: 'Isi Alamat Tinggal' },
      ],
    },
    {
      title: 'Mengunggah Foto KTP',
      user: 'super-admin',
      description:
        'Foto KTP bersifat wajib, dengan format **JPG** atau **PNG** berukuran maksimal **5MB**. ' +
        'Tekan tombol **Upload Foto KTP** lalu pilih file foto KTP dari perangkat.',
      caption: 'Foto KTP berhasil dipilih dan siap diunggah bersama data driver.',
      actions: [
        { type: 'upload', selector: 'input[type="file"]', filePath: KTP_PHOTO_PATH, label: 'Pilih file foto KTP' },
        { type: 'waitForTimeout', ms: 1000 },
      ],
    },
    {
      title: 'Menyimpan Data Driver',
      user: 'super-admin',
      description:
        'Setelah seluruh data wajib terisi dengan benar, tombol **Simpan** akan aktif. Tekan ' +
        'tombol tersebut untuk menyimpan data driver baru ke dalam sistem.',
      caption: 'Driver baru berhasil disimpan dan tampil pada daftar Driver.',
      actions: [
        { type: 'click', selector: 'button:has-text("Simpan")', label: 'Tekan tombol "Simpan"' },
        { type: 'waitForTimeout', ms: 2000 },
      ],
    },
  ],
});
