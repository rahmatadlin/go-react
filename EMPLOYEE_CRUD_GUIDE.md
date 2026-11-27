# Employee Management CRUD: Go + React (Versi Lite)

Quick reference pribadi untuk programming test Fullstack Developer. Tutorial singkat membuat CRUD Employee Management dari nol sampai jalan, dibuat sesederhana mungkin karena waktu test terbatas: **backend 2 file, frontend 1 file, JavaScript biasa (tanpa TypeScript), tanpa `.env`**.

Kode yang sudah jadi ada di folder `tanpa-login/`. Versi dengan login ada di folder `dengan-login/` dan dijelaskan di [EMPLOYEE_CRUD_LOGIN.md](EMPLOYEE_CRUD_LOGIN.md).

| Layer | Teknologi |
| --- | --- |
| Backend | Golang + Gin + GORM |
| Database | PostgreSQL |
| Frontend | React (JavaScript) + Vite |
| Styling | Tailwind CSS |
| HTTP client | Axios |

> Semua code di sini sudah dites jalan: backend dites ke semua endpoint dengan PostgreSQL asli, frontend dites `npm run build`.
> Versi saat dites: Go 1.26, Gin 1.12, GORM 1.31, PostgreSQL 18, Node 24, Vite 8, React 19, Tailwind 4.

## Daftar Isi

1. [Gambaran dan Cheat Sheet](#1-gambaran-dan-cheat-sheet)
2. [Setup](#2-setup)
3. [Backend](#3-backend)
4. [Test API](#4-test-api)
5. [Frontend](#5-frontend)
6. [Common Errors](#6-common-errors)
7. [Quick Reference](#7-quick-reference)
8. [Urutan Pengerjaan dan Tips](#8-urutan-pengerjaan-dan-tips)

---

## 1. Gambaran dan Cheat Sheet

```
React + Vite (:5173)  --Axios-->  Gin API (:8080)  --GORM-->  PostgreSQL (:5432)
```

### Struktur folder

```
employee-management/
├── backend/
│   ├── go.mod
│   ├── main.go          # koneksi DB, model, routes
│   └── handlers.go      # 5 handler CRUD
└── frontend/
    ├── vite.config.js   # tambah plugin Tailwind
    └── src/
        ├── index.css    # @import "tailwindcss"
        └── App.jsx      # semua UI + panggil API
```

### Endpoint

| Method | URL | Fungsi | Sukses | Gagal |
| --- | --- | --- | --- | --- |
| GET | `/api/employees` | List semua | 200 array | 500 |
| GET | `/api/employees/:id` | Detail satu | 200 object | 400 id salah, 404 |
| POST | `/api/employees` | Tambah | 201 object | 400 validasi, 409 email duplikat |
| PUT | `/api/employees/:id` | Update | 200 object | 400, 404, 409 |
| DELETE | `/api/employees/:id` | Hapus | 200 `{message}` | 400, 404 |

Sukses mengembalikan object atau array langsung. Gagal mengembalikan `{ "error": "pesan" }`.

### Field Employee

| Field | Tipe | Aturan |
| --- | --- | --- |
| `id` | number | Auto increment, dibuat database |
| `name` | string | Wajib |
| `email` | string | Wajib, format email, unik |
| `position` | string | Wajib |
| `department` | string | Wajib |
| `salary` | number | Wajib, lebih dari 0 |

### Cheat sheet command

| Tujuan | Command | Folder |
| --- | --- | --- |
| Jalankan backend | `go run .` | `backend/` |
| Jalankan frontend | `npm run dev` | `frontend/` |
| Cek backend bisa compile | `go build ./...` | `backend/` |
| Cek frontend bisa build | `npm run build` | `frontend/` |
| Masuk database | `psql -U postgres -d employee_db` | mana saja |
| Lihat tabel / struktur / data | `\dt`, `\d employees`, `SELECT * FROM employees;` | di dalam psql |
| Cari proses di port 8080 (Windows) | `netstat -ano \| findstr :8080` lalu `taskkill /PID <pid> /F` | mana saja |
| Cari proses di port 8080 (Linux/macOS) | `lsof -i :8080` | mana saja |

---

## 2. Setup

### 2.1 Cek tool

```bash
go version
node -v
psql --version
```

Kalau `psql` tidak dikenali di Windows, tambahkan `C:\Program Files\PostgreSQL\<versi>\bin` ke `PATH`, lalu buka terminal baru.

### 2.2 Buat database

```bash
psql -U postgres
```

Di dalam psql:

```sql
CREATE DATABASE employee_db;
\q
```

Tabel `employees` tidak perlu dibuat manual. GORM membuatnya otomatis (`AutoMigrate`).

### 2.3 Setup backend

```bash
mkdir employee-management
cd employee-management
mkdir backend
cd backend
go mod init employee-api
go get github.com/gin-gonic/gin gorm.io/gorm gorm.io/driver/postgres github.com/gin-contrib/cors
```

| Package | Fungsi |
| --- | --- |
| `gin` | HTTP framework: routing, baca JSON, validasi |
| `gorm` + `driver/postgres` | ORM untuk PostgreSQL |
| `gin-contrib/cors` | Mengizinkan frontend (port berbeda) memanggil API |

`go get` pertama kali bisa agak lama (download dependency). `go mod tidy` tidak wajib, dan bisa memakan waktu beberapa menit, jadi lewati saja kalau buru-buru.

### 2.4 Setup frontend

Dari folder `employee-management`:

```bash
cd ..
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install axios tailwindcss @tailwindcss/vite
```

Kalau ditanya "Install with npm and start now?", pilih **No**. Kalau muncul pilihan variant, pilih **JavaScript**.

---

## 3. Backend

Buat dua file di folder `backend`. Keduanya `package main`, jadi tidak ada import antar-file.

### 3.1 `backend/main.go`

Isinya: model, koneksi database, migrasi, dan routes.

```go
package main

import (
	"log"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Model = tabel "employees". Tag binding = aturan validasi request.
type Employee struct {
	ID         uint    `json:"id" gorm:"primaryKey"`
	Name       string  `json:"name" binding:"required"`
	Email      string  `json:"email" binding:"required,email" gorm:"uniqueIndex"`
	Position   string  `json:"position" binding:"required"`
	Department string  `json:"department" binding:"required"`
	Salary     float64 `json:"salary" binding:"required,gt=0"`
}

var db *gorm.DB

func main() {
	// Sesuaikan password dengan PostgreSQL kamu
	dsn := "host=localhost user=postgres password=postgres dbname=employee_db port=5432 sslmode=disable"

	var err error
	db, err = gorm.Open(postgres.Open(dsn), &gorm.Config{TranslateError: true})
	if err != nil {
		log.Fatal("failed to connect database: ", err)
	}
	if err := db.AutoMigrate(&Employee{}); err != nil {
		log.Fatal("failed to migrate: ", err)
	}

	r := gin.Default()
	r.Use(cors.Default()) // izinkan semua origin (cukup untuk test)

	r.GET("/api/employees", getEmployees)
	r.GET("/api/employees/:id", getEmployee)
	r.POST("/api/employees", createEmployee)
	r.PUT("/api/employees/:id", updateEmployee)
	r.DELETE("/api/employees/:id", deleteEmployee)

	r.Run(":8080")
}
```

Penjelasan:

| Bagian | Arti |
| --- | --- |
| `binding:"required,email"` | Aturan validasi. Dicek otomatis oleh `ShouldBindJSON` |
| `gorm:"uniqueIndex"` | Email tidak boleh sama |
| `dsn` | Alamat database. **Ganti password** sesuai PostgreSQL kamu |
| `TranslateError: true` | Error duplikat jadi `gorm.ErrDuplicatedKey` (dipakai untuk 409) |
| `AutoMigrate` | Membuat tabel `employees` dan menambah kolom baru kalau struct berubah |
| `cors.Default()` | Izinkan semua origin. Harus dipasang **sebelum** routes |

### 3.2 `backend/handlers.go`

```go
package main

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// dbError: ubah error database jadi status code (404, 409, 500)
func dbError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		c.JSON(404, gin.H{"error": "employee not found"})
	case errors.Is(err, gorm.ErrDuplicatedKey):
		c.JSON(409, gin.H{"error": "email already exists"})
	default:
		c.JSON(500, gin.H{"error": err.Error()})
	}
}

// findEmployee: baca :id dari URL lalu cari di database.
// Kalau gagal, response error sudah dikirim dan ok = false.
func findEmployee(c *gin.Context) (employee Employee, ok bool) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(400, gin.H{"error": "invalid id"})
		return employee, false
	}
	if err := db.First(&employee, id).Error; err != nil {
		dbError(c, err)
		return employee, false
	}
	return employee, true
}

// GET /api/employees
func getEmployees(c *gin.Context) {
	employees := []Employee{} // bukan nil, supaya JSON jadi [] bukan null
	if err := db.Order("id").Find(&employees).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(200, employees)
}

// GET /api/employees/:id
func getEmployee(c *gin.Context) {
	if employee, ok := findEmployee(c); ok {
		c.JSON(200, employee)
	}
}

// POST /api/employees
func createEmployee(c *gin.Context) {
	var employee Employee
	if err := c.ShouldBindJSON(&employee); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}
	employee.ID = 0 // abaikan id dari client, biar database yang membuat
	if err := db.Create(&employee).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(201, employee)
}

// PUT /api/employees/:id
func updateEmployee(c *gin.Context) {
	employee, ok := findEmployee(c)
	if !ok {
		return
	}
	id := employee.ID

	// JSON dari client menimpa data lama
	if err := c.ShouldBindJSON(&employee); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}
	employee.ID = id // pastikan id tidak berubah

	if err := db.Save(&employee).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(200, employee)
}

// DELETE /api/employees/:id
func deleteEmployee(c *gin.Context) {
	employee, ok := findEmployee(c)
	if !ok {
		return
	}
	if err := db.Delete(&employee).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(200, gin.H{"message": "employee deleted"})
}
```

Penjelasan:

- **`findEmployee`** dipakai ulang oleh GET by id, PUT, dan DELETE: baca `:id`, cari di database, kirim 400 atau 404 kalau gagal.
- **`dbError`** memetakan error database ke status code: tidak ada = 404, email duplikat = 409, lainnya = 500.
- **`employees := []Employee{}`** (bukan `var employees []Employee`) supaya hasil kosong menjadi `[]` di JSON, bukan `null`. `null` bisa membuat `.map()` di React error.
- **`ShouldBindJSON`** membaca body JSON ke struct lalu mengecek aturan `binding`. Kalau gagal, balas 400 dengan `err.Error()`.
- **`employee.ID = 0`** di create dan **`employee.ID = id`** di update mencegah client menimpa ID lewat body.
- **PUT** membaca JSON ke data lama, jadi field yang tidak dikirim tetap memakai nilai lama.
- **Delete** langsung menghapus baris dari database (hard delete).
- Error 500 mengirim `err.Error()` apa adanya supaya mudah di-debug saat test. Untuk produksi, kirim pesan generik.

### 3.3 Jalankan

```bash
cd backend
go run .
```

Output yang diharapkan (tidak ada error merah, dan server siap di akhir):

```
[GIN-debug] GET    /api/employees            --> main.getEmployees (4 handlers)
[GIN-debug] GET    /api/employees/:id        --> main.getEmployee (4 handlers)
[GIN-debug] POST   /api/employees            --> main.createEmployee (4 handlers)
[GIN-debug] PUT    /api/employees/:id        --> main.updateEmployee (4 handlers)
[GIN-debug] DELETE /api/employees/:id        --> main.deleteEmployee (4 handlers)
[GIN-debug] Listening and serving HTTP on :8080
```

Cek di terminal lain:

```bash
curl http://localhost:8080/api/employees
# []
```

Cek tabel yang dibuat GORM: `psql -U postgres -d employee_db -c "\d employees"`. Kolom `name`, `email`, dan lainnya bertipe `text`. Aturan wajib diisi dijaga oleh `binding:"required"` di Go, bukan oleh database.

Kalau struktur tabel berantakan saat development, reset dengan `DROP TABLE employees;` di psql, lalu `go run .` lagi.

---

## 4. Test API

Biarkan backend tetap jalan, lalu tes semua endpoint sebelum mulai frontend.

### 4.1 Request yang dites

| # | Nama | Method | URL | Expected |
| --- | --- | --- | --- | --- |
| 1 | Create | POST | `http://localhost:8080/api/employees` | 201 |
| 2 | Get All | GET | `http://localhost:8080/api/employees` | 200 |
| 3 | Get By ID | GET | `http://localhost:8080/api/employees/1` | 200 |
| 4 | Update | PUT | `http://localhost:8080/api/employees/1` | 200 |
| 5 | Delete | DELETE | `http://localhost:8080/api/employees/1` | 200 |

Body Create dan Update (JSON):

```json
{
  "name": "Budi Santoso",
  "email": "budi@example.com",
  "position": "Backend Developer",
  "department": "Engineering",
  "salary": 12000000
}
```

### 4.2 Skenario error (hasil asli)

| Skenario | Request | Status | Isi `error` |
| --- | --- | --- | --- |
| Field kosong | POST dengan `{}` | 400 | `Key: 'Employee.Name' Error:Field validation for 'Name' failed on the 'required' tag` (satu baris per field yang gagal) |
| Email salah | POST `"email": "bukan-email"` | 400 | `... Field validation for 'Email' failed on the 'email' tag` |
| Salary nol atau negatif | POST `"salary": -5` | 400 | `... Field validation for 'Salary' failed on the 'gt' tag` |
| Salary berupa string | POST `"salary": "banyak"` | 400 | `json: cannot unmarshal string into Go struct field Employee.salary of type float64` |
| Tanpa body | POST tanpa body | 400 | `EOF` |
| JSON terpotong | POST `{"name": ` | 400 | `unexpected EOF` |
| Email duplikat | POST dua kali dengan email sama | 409 | `email already exists` |
| Update ke email orang lain | PUT dengan email employee lain | 409 | `email already exists` |
| ID tidak ada | GET atau PUT `/api/employees/999` | 404 | `employee not found` |
| ID bukan angka | GET `/api/employees/abc` | 400 | `invalid id` |
| Delete dua kali | DELETE ID yang sama dua kali | 200 lalu 404 | `employee deleted` lalu `employee not found` |

### 4.3 Dengan curl

macOS, Linux, atau Git Bash:

```bash
curl -X POST http://localhost:8080/api/employees \
  -H "Content-Type: application/json" \
  -d '{"name":"Budi Santoso","email":"budi@example.com","position":"Backend Developer","department":"Engineering","salary":12000000}'

curl http://localhost:8080/api/employees
curl http://localhost:8080/api/employees/1
curl -X PUT http://localhost:8080/api/employees/1 -H "Content-Type: application/json" \
  -d '{"name":"Budi Santoso","email":"budi@example.com","position":"Senior Developer","department":"Engineering","salary":15000000}'
curl -X DELETE http://localhost:8080/api/employees/1
curl -i http://localhost:8080/api/employees/999    # -i = tampilkan status code
```

Windows PowerShell: `curl` di PowerShell adalah alias `Invoke-WebRequest` dan tanda kutip JSON sering rusak. Pakai `Invoke-RestMethod`:

```powershell
$body = @{
  name = "Budi Santoso"
  email = "budi@example.com"
  position = "Backend Developer"
  department = "Engineering"
  salary = 12000000
} | ConvertTo-Json

Invoke-RestMethod -Uri http://localhost:8080/api/employees -Method Post -Body $body -ContentType "application/json"
Invoke-RestMethod -Uri http://localhost:8080/api/employees
Invoke-RestMethod -Uri http://localhost:8080/api/employees/1 -Method Delete
```

`Invoke-RestMethod` melempar exception untuk status 4xx dan 5xx. Untuk melihat status dan body error, pakai Postman atau `curl.exe -i`.

### 4.4 Dengan Postman

1. **New**, **Collection**, beri nama `Employee API`. Tab **Variables**: tambah `base_url` = `http://localhost:8080/api`, lalu simpan.
2. Buat request dengan URL `{{base_url}}/employees`. Untuk POST dan PUT: tab **Body**, pilih **raw**, ubah **Text** jadi **JSON**, lalu tempel body JSON.
3. Supaya ID tersimpan otomatis, di request **Create** buka tab **Tests** (atau **Scripts**, **Post-response**) dan tempel:

```js
pm.test("status is 201", function () {
    pm.response.to.have.status(201);
});

pm.collectionVariables.set("employee_id", pm.response.json().id);
```

4. Request lain memakai `{{base_url}}/employees/{{employee_id}}`.

---

## 5. Frontend

### 5.1 Aktifkan Tailwind

Tailwind v4 tidak butuh file config. Cukup dua langkah.

**Ganti isi `frontend/vite.config.js`:**

```js
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
```

**Ganti seluruh isi `frontend/src/index.css` dengan satu baris:**

```css
@import "tailwindcss";
```

`src/main.jsx` tidak perlu diubah. File `App.css` dan folder `assets` bawaan template tidak dipakai, biarkan saja.

### 5.2 `frontend/src/App.jsx`

Ganti seluruh isi file dengan code ini. Semua UI dan pemanggilan API ada di sini.

```jsx
import { useEffect, useState } from 'react'
import axios from 'axios'

const API = 'http://localhost:8080/api/employees'

const emptyForm = { name: '', email: '', position: '', department: '', salary: '' }

export default function App() {
  const [employees, setEmployees] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null) // null = mode create
  const [error, setError] = useState('')

  // Ambil pesan error dari backend. Kalau tidak ada response = server mati / CORS
  const showError = (err) => {
    setError(err.response?.data?.error || 'Cannot reach server. Is the backend running?')
  }

  const loadEmployees = async () => {
    try {
      const res = await axios.get(API)
      setEmployees(res.data)
    } catch (err) {
      showError(err)
    }
  }

  // [] = jalankan sekali saat halaman dibuka
  useEffect(() => {
    loadEmployees()
  }, [])

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
  }

  // Satu handler untuk semua input: name di input = key di form
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault() // cegah halaman reload
    setError('')
    const payload = { ...form, salary: Number(form.salary) } // value input selalu string
    try {
      if (editingId) {
        await axios.put(`${API}/${editingId}`, payload)
      } else {
        await axios.post(API, payload)
      }
      resetForm()
      loadEmployees()
    } catch (err) {
      showError(err)
    }
  }

  const handleEdit = (employee) => {
    const { id, ...data } = employee // pisahkan id dari field form
    setEditingId(id)
    setForm(data)
  }

  const handleDelete = async (employee) => {
    if (!window.confirm(`Delete ${employee.name}?`)) return
    try {
      await axios.delete(`${API}/${employee.id}`)
      loadEmployees()
    } catch (err) {
      showError(err)
    }
  }

  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl font-bold">Employee Management</h1>

      {error && (
        <p className="mb-4 whitespace-pre-line rounded bg-red-100 p-3 text-sm text-red-700">{error}</p>
      )}

      <form onSubmit={handleSubmit} className="mb-6 grid gap-2 rounded border p-4 md:grid-cols-3">
        {Object.keys(emptyForm).map((field) => (
          <input
            key={field}
            name={field}
            placeholder={field}
            type={field === 'salary' ? 'number' : field === 'email' ? 'email' : 'text'}
            value={form[field]}
            onChange={handleChange}
            required
            className="rounded border px-3 py-2 text-sm"
          />
        ))}
        <div className="flex gap-2">
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white">
            {editingId ? 'Update' : 'Create'}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="rounded border px-4 py-2">
              Cancel
            </button>
          )}
        </div>
      </form>

      <table className="w-full border text-left text-sm">
        <thead className="bg-gray-100">
          <tr>
            {['Name', 'Email', 'Position', 'Department', 'Salary', 'Actions'].map((h) => (
              <th key={h} className="p-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {employees.map((employee) => (
            <tr key={employee.id} className="border-t">
              <td className="p-2">{employee.name}</td>
              <td className="p-2">{employee.email}</td>
              <td className="p-2">{employee.position}</td>
              <td className="p-2">{employee.department}</td>
              <td className="p-2">{employee.salary.toLocaleString('id-ID')}</td>
              <td className="space-x-3 p-2">
                <button onClick={() => handleEdit(employee)} className="text-blue-600">
                  Edit
                </button>
                <button onClick={() => handleDelete(employee)} className="text-red-600">
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {employees.length === 0 && (
            <tr>
              <td colSpan={6} className="p-4 text-center text-gray-500">
                No employees yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
```

Penjelasan:

| Bagian | Fungsi |
| --- | --- |
| `API` | Alamat backend. Ganti kalau port atau host berbeda |
| `employees` | Data tabel dari backend |
| `form` | Isi form. Key-nya sama dengan field Employee |
| `editingId` | `null` = mode create, ada isi = mode edit (tombol jadi Update) |
| `error` | Pesan error dari backend, tampil sebagai banner merah |

Alur:

- **Load data**: `useEffect` dengan `[]` memanggil `loadEmployees` sekali saat halaman dibuka.
- **Input form**: setiap input punya `value` dan `onChange`. `name` input harus sama dengan key di `form`, karena `[e.target.name]` dipakai sebagai key.
- **Submit**: `e.preventDefault()` mencegah reload. `salary` diubah ke angka dengan `Number(...)`. Kalau `editingId` ada, kirim `PUT`, kalau tidak kirim `POST`. Setelah sukses, form dikosongkan dan tabel dimuat ulang.
- **Edit**: klik Edit mengisi `form` dengan data baris itu dan menyimpan `editingId`.
- **Delete**: `window.confirm`, lalu `DELETE`, lalu muat ulang tabel.
- **Form dibuat dari `Object.keys(emptyForm)`**, jadi menambah field baru cukup menambah key di `emptyForm`.
- **Atribut `required`** di input memakai validasi bawaan browser, jadi form kosong tidak sampai ke backend.

### 5.3 Jalankan

Buka dua terminal:

```bash
# Terminal 1
cd backend
go run .
```

```bash
# Terminal 2
cd frontend
npm run dev
```

Buka `http://localhost:5173`.

### 5.4 Cek manual

1. Isi form lalu **Create**: data muncul di tabel, form kosong lagi.
2. Create lagi dengan email yang sama: muncul banner `email already exists`.
3. Klik **Edit**: form terisi dan tombol jadi **Update**. Ubah lalu **Update**.
4. Klik **Cancel** saat edit: form kosong lagi.
5. Klik **Delete**, konfirmasi: baris hilang.
6. Buka DevTools (`F12`), tab **Network**: cek status code dan Payload tiap aksi.

Cek build sebelum selesai:

```bash
npm run build
```

---

## 6. Common Errors

Urutan debugging: **(1)** baca pesan error lengkap, **(2)** tentukan lapisannya (browser Console dan Network, terminal backend, atau database), **(3)** tes API di Postman atau curl untuk memisahkan masalah frontend dari backend, **(4)** cek isi database dengan `SELECT * FROM employees;`.

| Gejala / pesan | Penyebab | Solusi |
| --- | --- | --- |
| `password authentication failed for user "postgres" (SQLSTATE 28P01)` | Password di `dsn` salah | Perbaiki `password=` di `main.go` |
| `database "employee_db" does not exist (SQLSTATE 3D000)` | Database belum dibuat | `CREATE DATABASE employee_db;` di psql |
| `connectex: No connection could be made because the target machine actively refused it` (Linux: `connection refused`) | PostgreSQL tidak jalan, atau port salah | Start service PostgreSQL, cek `port=5432` di `dsn` |
| `listen tcp :8080: bind: Only one usage of each socket address ...` | Port 8080 dipakai (biasanya backend lama masih jalan) | `netstat -ano \| findstr :8080`, lalu `taskkill /PID <pid> /F` |
| `404 page not found` | URL atau method tidak cocok | Cek URL (ada prefix `/api`) dan method |
| `/api/employees/` (pakai `/` di belakang) di-redirect (301 atau 307) | Gin me-redirect URL dengan trailing slash | Pakai URL tanpa `/` di belakang |
| 400 `Key: 'Employee.Email' Error:Field validation for 'Email' failed on the 'email' tag` | Validasi gagal, pesan menyebut field dan aturannya | Perbaiki data yang dikirim |
| 400 `json: cannot unmarshal string into Go struct field ... of type float64` | `salary` dikirim sebagai string | Ubah dengan `Number(form.salary)` |
| 400 `EOF` atau `unexpected EOF` | Body kosong atau JSON terpotong | Cek Payload di Network tab, pastikan Body = raw JSON di Postman |
| 409 `email already exists` | Email sudah dipakai | Pakai email lain |
| Frontend error `employees.map is not a function` atau `Cannot read properties of null (reading 'map')` | Backend membalas `null` (bukan `[]`), atau state awal bukan array | Pakai `employees := []Employee{}` di backend dan `useState([])` di frontend |
| `declared and not used: x` | Variable Go dibuat tapi tidak dipakai | Pakai atau hapus (atau ganti dengan `_`) |
| `"xxx" imported and not used` | Import Go tidak dipakai | Hapus import-nya |
| `no required module provides package ...` atau `missing go.sum entry` | Dependency belum ter-download | Jalankan `go get <package>` atau `go mod tidy` |
| `go: cannot find main module` | Menjalankan `go run` bukan di folder `backend` | `cd backend` |
| Axios `Network Error` | Backend mati, atau alamat `API` salah, atau CORS | Cek terminal backend, nilai `API` di `App.jsx`, lalu Console |
| Console: `blocked by CORS policy: No 'Access-Control-Allow-Origin'` | Middleware CORS belum dipasang, atau dipasang **setelah** routes | Pastikan `r.Use(cors.Default())` ada sebelum `r.GET(...)` |
| Input tidak bisa diketik | `value` ada tapi tidak ada `onChange`, atau `name` input tidak cocok dengan key `form` | Pasang `onChange={handleChange}`, samakan `name` |
| Halaman reload saat Create | Lupa `e.preventDefault()` | Tambahkan di awal `handleSubmit` |
| Warning `Each child in a list should have a unique "key" prop` | `.map()` tanpa `key` | `key={employee.id}` |
| Tabel tidak update setelah create, update, atau delete | Lupa `loadEmployees()` setelah request sukses | Panggil `loadEmployees()` |
| Request terus berulang di Network tab | `setState` di `useEffect` tanpa `[]` | Beri array dependency: `useEffect(() => {...}, [])` |
| Class Tailwind tidak berpengaruh | `@import "tailwindcss";` belum ada di `src/index.css`, atau `tailwindcss()` belum ada di `plugins` pada `vite.config.js` | Cek kedua file, lalu restart `npm run dev` |
| `npm run lint` memberi warning `set-state-in-effect` | Pola `useEffect` yang memanggil fungsi load | Hanya warning, aman diabaikan. `npm run build` tetap lolos |
| PowerShell: JSON `curl` ditolak (`invalid character`) | Tanda kutip JSON rusak di PowerShell | Pakai `Invoke-RestMethod` (bagian 4.3) atau Postman |

Teknik debug cepat:

```go
log.Printf("input: %+v", employee)       // Go: isi struct beserta nama field
db.Debug().Find(&employees)              // Go: tampilkan SQL yang dijalankan GORM
```

```jsx
console.log('employees:', employees)     // React: cek isi state
console.error(err)                       // detail error axios (err.response, err.message)
```

---

## 7. Quick Reference

### 7.1 Gin

```go
r := gin.Default()
r.Use(cors.Default())                         // middleware (pasang sebelum routes)
r.GET("/path", handler)                       // juga POST, PUT, DELETE
api := r.Group("/api")                        // prefix URL

func handler(c *gin.Context) {
	id := c.Param("id")                       // /employees/:id
	search := c.Query("search")               // ?search=abc
	page := c.DefaultQuery("page", "1")       // query dengan default
	token := c.GetHeader("Authorization")     // baca header

	var input Employee
	if err := c.ShouldBindJSON(&input); err != nil { /* 400 */ }

	c.JSON(200, gin.H{"message": "ok"})       // kirim JSON
	c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})  // stop + error
}
```

Middleware sederhana (misal cek token):

```go
func authMiddleware(c *gin.Context) {
	if c.GetHeader("Authorization") == "" {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	c.Next() // lanjut ke handler berikutnya
}

// pakai: api := r.Group("/api", authMiddleware)
```

Tag validasi `binding`:

| Tag | Arti |
| --- | --- |
| `required` | Tidak boleh kosong (string kosong atau angka 0 dianggap kosong) |
| `omitempty` | Lewati aturan lain kalau kosong, contoh `omitempty,min=8` |
| `email`, `url` | Format email, format URL |
| `min=n`, `max=n` | String: panjang. Angka: nilai |
| `gt=n`, `gte=n`, `lt=n`, `lte=n` | Perbandingan angka |
| `oneof=a b c` | Salah satu dari nilai |

### 7.2 GORM

```go
db.Create(&obj)                                    // INSERT
db.First(&obj, id)                                 // by primary key (ErrRecordNotFound kalau tidak ada)
db.First(&obj, "email = ?", email)                 // by kondisi
db.Find(&list)                                     // SELECT semua
db.Where("department = ? AND salary > ?", "HR", 5000000).Find(&list)
db.Order("id DESC").Find(&list)
db.Save(&obj)                                      // UPDATE semua kolom
db.Model(&obj).Update("salary", 1)                 // UPDATE satu kolom
db.Delete(&obj)                                    // DELETE
db.Model(&Employee{}).Count(&total)                // total baris (total bertipe int64)
db.Debug().Find(&list)                             // print SQL
```

Search (case-insensitive di PostgreSQL), tambahkan di `getEmployees`:

```go
query := db.Order("id")
if search := c.Query("search"); search != "" {
	query = query.Where("name ILIKE ? OR email ILIKE ?", "%"+search+"%", "%"+search+"%")
}
query.Find(&employees)
```

Di frontend: `axios.get(API, { params: { search } })` menghasilkan `?search=...`.

Pagination:

```go
page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
if page < 1 { page = 1 }
if limit < 1 || limit > 100 { limit = 10 }

var total int64
db.Model(&Employee{}).Count(&total)
db.Order("id").Limit(limit).Offset((page - 1) * limit).Find(&employees)
c.JSON(200, gin.H{"data": employees, "page": page, "total": total})
```

Relasi (kalau soal meminta tabel `departments`, contoh pola):

```go
type Department struct {
	ID   uint   `json:"id" gorm:"primaryKey"`
	Name string `json:"name"`
}

type Employee struct {
	// ...field lain...
	DepartmentID uint       `json:"department_id"`
	Department   Department `json:"department"`
}

db.AutoMigrate(&Department{}, &Employee{})   // tabel induk dulu
db.Preload("Department").Find(&employees)    // ikut memuat relasi
```

### 7.3 psql

| Command | Fungsi |
| --- | --- |
| `psql -U postgres -d employee_db` | Masuk langsung ke database |
| `\l` | Daftar database |
| `\c employee_db` | Pindah database |
| `\dt` | Daftar tabel |
| `\d employees` | Struktur tabel |
| `\q` | Keluar |
| `SELECT * FROM employees;` | Lihat semua data (jangan lupa `;`) |
| `TRUNCATE employees RESTART IDENTITY;` | Kosongkan tabel dan reset ID |
| `DROP TABLE employees;` | Hapus tabel (dibuat ulang oleh `AutoMigrate`) |

### 7.4 Go dasar

```go
x := 10                                     // deklarasi + isi
nums := []int{1, 2, 3}                      // slice
nums = append(nums, 4)
m := map[string]string{"a": "b"}            // map
for i, v := range nums { }                  // loop (pakai _ untuk abaikan index)

result, err := doSomething()
if err != nil {
	return err                              // pola error di Go
}

errors.Is(err, gorm.ErrRecordNotFound)      // cek jenis error
n, err := strconv.Atoi("12")                // string -> int
```

- Nama diawali huruf besar = bisa diakses dari package lain. Huruf kecil = privat.
- `gin.H` adalah alias `map[string]any`.
- Variable atau import yang tidak dipakai = error compile.

### 7.5 React

```jsx
const [items, setItems] = useState([])
setItems([...items, newItem])                              // tambah (jangan push langsung)
setItems(items.filter((i) => i.id !== id))                 // hapus
setItems(items.map((i) => (i.id === id ? updated : i)))    // ubah satu
setForm({ ...form, name: 'Budi' })                         // ubah satu field object

useEffect(() => { /* sekali saat muncul */ }, [])
useEffect(() => { /* saat x berubah */ }, [x])

{items.map((i) => <li key={i.id}>{i.name}</li>)}           // list, wajib pakai key
{loading ? <p>Loading...</p> : <Table />}                  // kondisi
{error && <p>{error}</p>}                                  // tampil kalau ada

<button onClick={() => handleDelete(item)}>Delete</button>
<input value={v} onChange={(e) => setV(e.target.value)} />
<form onSubmit={(e) => { e.preventDefault() }}>
```

### 7.6 Axios

```js
await axios.get(API, { params: { search: 'budi' } })   // /employees?search=budi
await axios.get(`${API}/${id}`)
await axios.post(API, payload)
await axios.put(`${API}/${id}`, payload)
await axios.delete(`${API}/${id}`)

try {
  await axios.post(API, payload)
} catch (err) {
  err.response?.status        // 400, 404, 409, ...
  err.response?.data.error    // pesan dari backend
  // err.response kosong = Network Error (server mati / CORS)
}
```

Header token untuk semua request:

```js
axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
```

### 7.7 Tailwind (class yang sering dipakai)

| Kategori | Class |
| --- | --- |
| Layout | `flex`, `flex-col`, `items-center`, `justify-between`, `grid`, `grid-cols-3`, `gap-2` |
| Ukuran | `w-full`, `max-w-4xl`, `min-h-screen` |
| Spacing | `p-4`, `px-4`, `py-2`, `m-4`, `mx-auto`, `mb-4`, `space-x-3` |
| Teks | `text-sm`, `text-2xl`, `font-bold`, `text-gray-500`, `text-center` |
| Warna | `bg-white`, `bg-gray-100`, `bg-blue-600`, `text-white`, `text-red-600` |
| Border | `border`, `border-t`, `rounded` |
| State | `hover:bg-blue-700`, `disabled:opacity-50` |
| Responsive | `md:grid-cols-3` (dasar untuk mobile, prefix untuk layar lebih besar) |

### 7.8 Kalau diminta menambah field atau endpoint

**Tambah field baru** (contoh `phone`):

1. Backend: tambahkan satu baris di struct `Employee` di `main.go`, lalu run ulang. `AutoMigrate` menambah kolomnya. Kalau wajib diisi, tambahkan `binding:"required"`.

```go
Phone string `json:"phone"`
```

2. Frontend: tambahkan `phone: ''` di `emptyForm`, input muncul otomatis. Tambahkan `'Phone'` di daftar header tabel dan `<td className="p-2">{employee.phone}</td>` di baris tabel. Hapus atribut `required` di input kalau fieldnya opsional.

**Tambah endpoint baru** (contoh `GET /api/employees/count`):

1. Tulis fungsi handler di `handlers.go`.
2. Daftarkan di `main.go`: `r.GET("/api/employees/count", countEmployees)`.

---

## 8. Urutan Pengerjaan dan Tips

### 8.1 Urutan yang disarankan

| Langkah | Yang dikerjakan | Tes | Perkiraan waktu |
| --- | --- | --- | --- |
| 1 | Baca soal sampai habis, catat field dan aturan validasi | - | 5 menit |
| 2 | Setup: `go mod init`, `go get`, `npm create vite`, database | `psql` bisa masuk | 10 menit |
| 3 | Backend: `main.go` lalu `handlers.go` | `go run .`, lalu `curl .../employees` menghasilkan `[]` | 20 menit |
| 4 | Tes semua endpoint di Postman, termasuk error | Status code sesuai tabel 4.2 | 10 menit |
| 5 | Frontend: Tailwind, lalu `App.jsx` | Tabel tampil, create, edit, delete jalan | 30 menit |
| 6 | Rapikan: cek `npm run build`, tulis README | Build lolos | 10 menit |

### 8.2 Checklist sebelum submit

- [ ] Semua endpoint CRUD jalan, termasuk error 400, 404, 409
- [ ] Create, edit, delete, dan tampil data jalan dari UI
- [ ] Pesan error dari backend tampil di UI
- [ ] `npm run build` dan `go build ./...` tanpa error
- [ ] README: cara membuat database, mengubah password di `main.go`, dan menjalankan backend serta frontend
- [ ] Password database asli tidak ikut ter-commit (lihat tips di bawah)

### 8.3 Tips

- **Jalan dulu, rapi kemudian.** Pastikan alur create sampai tampil di tabel jalan, baru poles.
- **Tes API di Postman sebelum frontend.** Bug backend lebih cepat ketahuan.
- **Satu perubahan, satu tes.** Jangan menulis banyak code sebelum dijalankan.
- **Commit sering.**
- **Baca error dari atas.** Error pertama biasanya penyebab utama.
- **Kalau buntu lebih dari 10 menit**, isolasi masalahnya (Postman, `console.log`, `log.Printf`) atau lanjut dulu ke bagian lain.
- **Password database di kode**: untuk submit, ganti `dsn` agar membaca environment variable, supaya password asli tidak ter-commit:

```go
// tambahkan import "os"
dsn := os.Getenv("DATABASE_URL")
if dsn == "" {
	dsn = "host=localhost user=postgres password=postgres dbname=employee_db port=5432 sslmode=disable"
}
```

- **Fitur bonus kalau waktu cukup**: search dan pagination (bagian 7.2), loading state, konfirmasi delete (sudah ada).
