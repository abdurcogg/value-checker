# 🌐 Panduan Lengkap: Data Sync Global untuk Value Checker

Panduan ini menjelaskan cara agar data item di web Value Checker
tersinkronisasi secara **global** — siapapun yang buka web dari
device manapun akan melihat data yang sama.

---

## BAGIAN A: SETUP SUPABASE (Satu Kali Saja)

### A1. Buat Akun & Project
1. Buka **[supabase.com](https://supabase.com)** → Klik **"Start your project"**.
2. Login pakai akun **GitHub**.
3. Klik **"New Project"**.
4. Isi:
   - **Name**: `value-checker` (bebas)
   - **Database Password**: buat password (catat!)
   - **Region**: pilih **Southeast Asia (Singapore)**
5. Klik **"Create new project"** → Tunggu 1-2 menit sampai selesai.

### A2. Buat Tabel `items`
1. Di sidebar kiri, klik **Table Editor** (ikon tabel).
2. Klik **"Create a new table"**.
3. Isi **Name**: `items`
4. ⚠️ Pastikan kotak **"Enable Row Level Security (RLS)"** → **CENTANG**
5. ⚠️ Pastikan kotak **"Enable Realtime"** → **CENTANG**
6. **Hapus kolom `id` bawaan** (klik ikon tempat sampah di kanan kolom `id`).
7. Klik **"Add column"** berulang kali untuk membuat kolom-kolom ini:

| Name           | Type        | Default Value | Primary |
|:---------------|:------------|:--------------|:--------|
| `id`           | `text`      | *(kosong)*    | ✅ Ya   |
| `name`         | `text`      | *(kosong)*    |         |
| `value`        | `float8`    | *(kosong)*    |         |
| `rupiah`       | `float8`    | *(kosong)*    |         |
| `categories`   | `jsonb`     | `[]`          |         |
| `image`        | `text`      | *(kosong)*    |         |
| `note`         | `text`      | *(kosong)*    |         |

8. Klik **"Save"**.

### A3. Buat Policy (Izin Akses)
Tanpa policy, Supabase akan **menolak semua request** dari web Anda.

**Cara paling mudah (via SQL Editor):**
1. Di sidebar kiri, klik **SQL Editor** (ikon `>_`).
2. Klik **"New query"**.
3. **Copy-paste** kode SQL berikut:

```sql
CREATE POLICY "Allow public access"
ON public.items
FOR ALL
TO anon
USING (true)
WITH CHECK (true);
```

4. Klik tombol **"Run"** (atau tekan Ctrl+Enter).
5. Jika muncul **"Success"**, berarti sudah selesai! ✅

### A4. Ambil API Key
1. Di sidebar kiri, klik **Project Settings** (ikon ⚙️ gerigi) → pilih **API**.
2. Anda butuh 2 hal:
   - **Project URL**: `https://xxxxx.supabase.co`
   - **anon public key**: string panjang yang dimulai dengan `eyJ...`
3. Buka file **`config.js`** di project Anda dan tempel:

```javascript
const SUPABASE_URL = 'https://xxxxx.supabase.co';   // ganti dengan URL Anda
const SUPABASE_KEY = 'eyJ.....';                     // ganti dengan anon key Anda
```

> ✅ **Anda sudah melakukan langkah ini!** File `config.js` Anda sudah terisi:
> - URL: `https://ohqyqpbvwdiohvqbqqhu.supabase.co`
> - Key: sudah terpasang

---

## BAGIAN B: DEPLOY KE VERCEL

### B1. Push ke GitHub
1. Buka terminal di folder project `Value Checker`.
2. Jalankan:
```bash
git init
git add .
git commit -m "Initial commit with Supabase sync"
git branch -M main
git remote add origin https://github.com/USERNAME/value-checker.git
git push -u origin main
```
*(Ganti `USERNAME` dengan username GitHub Anda)*

### B2. Deploy di Vercel
1. Buka **[vercel.com](https://vercel.com)** → Login dengan GitHub.
2. Klik **"Add New..." → "Project"**.
3. Pilih repository **value-checker** yang baru saja Anda push.
4. Framework preset: pilih **"Other"** (karena ini HTML/JS murni).
5. Klik **"Deploy"**.
6. Tunggu sampai selesai → Anda akan mendapat URL seperti `value-checker-xxx.vercel.app`.

---

## BAGIAN C: CARA KERJA SINKRONISASI

```
       Device A (PC)                    Device B (HP)
           |                                 |
     [Tambah Item]                           |
           |                                 |
           v                                 |
    ┌─────────────┐                          |
    │  saveItems() │──→ Supabase Cloud ──→ Real-time Push
    │  (upsert)    │    (Database)            |
    └─────────────┘                          v
                                    ┌──────────────┐
                                    │ setupRealtime │
                                    │ (auto update) │
                                    └──────────────┘
                                          |
                                    [Item Muncul!]
```

**Alur Simpel:**
1. Saat Anda **tambah/edit/hapus** item → data dikirim ke **Supabase Cloud**.
2. Supabase mengirim **notifikasi real-time** ke semua browser yang sedang buka.
3. Browser lain **otomatis menampilkan** item baru tanpa perlu refresh.

---

## BAGIAN D: TROUBLESHOOTING

### ❌ "Data tidak muncul di device lain"
**Cek 1**: Buka browser → Klik kanan → **Inspect** → tab **Console**.
Jika ada error merah seperti:
- `"permission denied for table items"` → **Policy belum dibuat** (ulangi Langkah A3)
- `"relation "public.items" does not exist"` → **Tabel belum dibuat** (ulangi Langkah A2)
- `"Invalid API key"` → **Cek `config.js`**, pastikan URL dan Key benar (Langkah A4)

**Cek 2**: Buka **Supabase Dashboard → Table Editor → items**.
Apakah ada data di sana? Jika kosong, berarti data belum pernah tersimpan ke cloud.

### ❌ "Data tersimpan tapi tidak real-time"
- Pastikan **Enable Realtime** sudah dicentang saat buat tabel (Langkah A2 poin 5).
- Atau: buka **Table Editor** → klik kanan tabel `items` → **Edit Table** → centang **Enable Realtime** → **Save**.

### ❌ "Error saat Create Policy"
Gunakan cara **SQL Editor** di Langkah A3 (copy-paste query SQL). Ini cara paling aman dan tidak akan error.
