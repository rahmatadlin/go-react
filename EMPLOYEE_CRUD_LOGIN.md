# Employee Management CRUD: Go + React (Dengan Login)

Versi ini sama dengan [EMPLOYEE_CRUD_GUIDE.md](EMPLOYEE_CRUD_GUIDE.md), ditambah login. Kode jadinya ada di folder `dengan-login/`. Versi tanpa login ada di folder `tanpa-login/`.

Akun bawaan (dibuat otomatis saat backend pertama kali jalan dan tabel `users` masih kosong):

- Email: `admin@example.com`
- Password: `admin123`

Tidak ada halaman register. Password disimpan sebagai hash bcrypt, bukan teks biasa.

Jalankan salah satu project saja. Keduanya memakai database `employee_db`, backend `:8080`, dan frontend `:5173`.

## Daftar Isi

1. [Bedanya dengan versi tanpa login](#1-bedanya-dengan-versi-tanpa-login)
2. [Setup tambahan](#2-setup-tambahan)
3. [Backend](#3-backend)
4. [Frontend](#4-frontend)
5. [Test API](#5-test-api)
6. [Error umum](#6-error-umum)

---

## 1. Bedanya dengan versi tanpa login

| | Tanpa login | Dengan login |
| --- | --- | --- |
| Folder | `tanpa-login/` | `dengan-login/` |
| File backend | `main.go`, `handlers.go` | tambah `auth.go` |
| Endpoint baru | - | `POST /api/login` |
| Employee | langsung bisa dipanggil | wajib header `Authorization: Bearer <token>` |
| Frontend | langsung tabel | form login dulu, ada tombol Logout |

`handlers.go` (CRUD employee) **tidak berubah**. Salin dari versi tanpa login.

Alur:

```
Form login  --POST /api/login-->  auth.go  --JWT-->  localStorage
localStorage  --Authorization: Bearer-->  /api/employees  --GORM-->  PostgreSQL
```

Token berlaku 24 jam. Secret JWT ada di `auth.go` (`jwtSecret`). Ganti nilainya kalau ini dipakai di luar latihan.

## 2. Setup tambahan

Langkah database, Gin, GORM, Vite, Tailwind, dan Axios sama dengan panduan tanpa login. Dari folder `dengan-login/backend`, tambahkan dua package:

```bash
go get github.com/golang-jwt/jwt/v5 golang.org/x/crypto
```

| Package | Fungsi |
| --- | --- |
| `golang-jwt/jwt/v5` | Membuat dan memeriksa token JWT |
| `golang.org/x/crypto` | Hash password dengan bcrypt |

Password database tetap di `main.go`: `password=postgres`. Ganti kalau password PostgreSQL kamu berbeda.

## 3. Backend

### 3.1 `backend/auth.go`

```go
package main

import (
	"errors"
	"log"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Ganti sebelum dipakai di luar latihan
const jwtSecret = "change-this-secret"

const adminEmail = "admin@example.com"
const adminPassword = "admin123"

type User struct {
	ID       uint   `json:"id" gorm:"primaryKey"`
	Email    string `json:"email" gorm:"uniqueIndex"`
	Password string `json:"-"` // jangan kirim hash ke client
}

type LoginInput struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

// seedAdmin membuat akun bawaan kalau tabel users masih kosong.
func seedAdmin() {
	var count int64
	if err := db.Model(&User{}).Count(&count).Error; err != nil {
		log.Fatal("failed to count users: ", err)
	}
	if count > 0 {
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(adminPassword), bcrypt.DefaultCost)
	if err != nil {
		log.Fatal("failed to hash password: ", err)
	}
	if err := db.Create(&User{Email: adminEmail, Password: string(hash)}).Error; err != nil {
		log.Fatal("failed to seed admin: ", err)
	}
	log.Println("admin seeded:", adminEmail, "/", adminPassword)
}

// POST /api/login
func login(c *gin.Context) {
	var input LoginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}

	var user User
	if err := db.Where("email = ?", input.Email).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(401, gin.H{"error": "invalid email or password"})
			return
		}
		dbError(c, err)
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(input.Password)); err != nil {
		c.JSON(401, gin.H{"error": "invalid email or password"})
		return
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"user_id": user.ID,
		"exp":     time.Now().Add(24 * time.Hour).Unix(),
	})
	signed, err := token.SignedString([]byte(jwtSecret))
	if err != nil {
		c.JSON(500, gin.H{"error": "failed to create token"})
		return
	}
	c.JSON(200, gin.H{"token": signed})
}

// authMiddleware menolak request tanpa token JWT yang valid.
func authMiddleware(c *gin.Context) {
	header := c.GetHeader("Authorization")
	tokenStr := strings.TrimPrefix(header, "Bearer ")
	if tokenStr == "" || tokenStr == header {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}

	token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (any, error) {
		if t.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("unexpected signing method")
		}
		return []byte(jwtSecret), nil
	})
	if err != nil || !token.Valid {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	c.Next()
}
```

- `seedAdmin` hanya jalan kalau tabel `users` kosong. Mengganti password di kode **tidak** mengubah user yang sudah ada. Untuk reset: `DELETE FROM users;` di psql, lalu jalankan ulang backend.
- Login yang gagal (email tidak ada atau password salah) sama-sama membalas `401` dengan pesan `invalid email or password`, supaya orang tidak bisa menebak email mana yang terdaftar.
- `json:"-"` pada `Password` menyembunyikan hash dari response JSON.
- Middleware menolak request tanpa prefix `Bearer `, token rusak, atau token kedaluwarsa.

### 3.2 `backend/main.go`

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
	if err := db.AutoMigrate(&User{}, &Employee{}); err != nil {
		log.Fatal("failed to migrate: ", err)
	}
	seedAdmin()

	r := gin.Default()
	// cors.Default() tidak mengizinkan header Authorization, jadi ditulis eksplisit
	r.Use(cors.New(cors.Config{
		AllowAllOrigins: true,
		AllowMethods:    []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:    []string{"Origin", "Content-Type", "Authorization"},
	}))

	r.POST("/api/login", login)

	api := r.Group("/api", authMiddleware)
	api.GET("/employees", getEmployees)
	api.GET("/employees/:id", getEmployee)
	api.POST("/employees", createEmployee)
	api.PUT("/employees/:id", updateEmployee)
	api.DELETE("/employees/:id", deleteEmployee)

	r.Run(":8080")
}
```

`cors.Default()` tidak mengizinkan header `Authorization`. Kalau dipakai, browser menolak request yang membawa token. Karena itu CORS ditulis eksplisit dan `Authorization` masuk `AllowHeaders`.

`r.POST("/api/login", login)` ada di luar group, jadi login tidak butuh token. Semua route employee ada di dalam group yang memakai `authMiddleware`.

## 4. Frontend

`vite.config.js` dan `index.css` sama dengan versi tanpa login. Yang berubah hanya `src/App.jsx`.

```jsx
import { useEffect, useState } from 'react'
import axios from 'axios'

const API = 'http://localhost:8080/api/employees'

const emptyForm = { name: '', email: '', position: '', department: '', salary: '' }

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token') || '')
  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [employees, setEmployees] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null) // null = mode create
  const [error, setError] = useState('')

  // 401 = token hilang atau tidak berlaku, kembalikan ke form login
  const showError = (err) => {
    if (err.response?.status === 401 && token) {
      localStorage.removeItem('token')
      delete axios.defaults.headers.common.Authorization
      setToken('')
    }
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

  useEffect(() => {
    if (!token) return
    axios.defaults.headers.common.Authorization = `Bearer ${token}`
    loadEmployees()
  }, [token])

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const res = await axios.post('http://localhost:8080/api/login', loginForm)
      localStorage.setItem('token', res.data.token)
      setToken(res.data.token)
    } catch (err) {
      showError(err)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    delete axios.defaults.headers.common.Authorization
    setToken('')
    setEmployees([])
    resetForm()
    setError('')
  }

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
  }

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const payload = { ...form, salary: Number(form.salary) }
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
    const { id, ...data } = employee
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

  if (!token) {
    return (
      <div className="mx-auto max-w-sm p-6">
        <h1 className="mb-4 text-2xl font-bold">Login</h1>
        {error && (
          <p className="mb-4 whitespace-pre-line rounded bg-red-100 p-3 text-sm text-red-700">{error}</p>
        )}
        <form onSubmit={handleLogin} className="grid gap-2 rounded border p-4">
          <input
            name="email"
            type="email"
            placeholder="email"
            value={loginForm.email}
            onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
            required
            className="rounded border px-3 py-2 text-sm"
          />
          <input
            name="password"
            type="password"
            placeholder="password"
            value={loginForm.password}
            onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
            required
            className="rounded border px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white">
            Login
          </button>
        </form>
        <p className="mt-3 text-sm text-gray-500">Default account: admin@example.com / admin123</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Employee Management</h1>
        <button onClick={handleLogout} className="rounded border px-4 py-2 text-sm">
          Logout
        </button>
      </div>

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

- Belum ada token: yang tampil hanya form login, plus petunjuk akun bawaan.
- Token disimpan di `localStorage`, lalu dipasang ke `axios.defaults.headers.common.Authorization` supaya setiap request employee membawanya.
- Response `401` saat sudah login menghapus token dan mengembalikan ke form login (token kedaluwarsa atau tidak berlaku). Salah password saat login juga `401`, tetapi tidak dianggap logout karena memang belum ada token.
- Form, tabel, edit, dan delete employee sama dengan versi tanpa login.

## 5. Test API

Jalankan backend dulu (`go run .` di `dengan-login/backend`). Terminal harus menampilkan `admin seeded: admin@example.com / admin123` pada jalan pertama.

### 5.1 Login

```bash
curl -X POST http://localhost:8080/api/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin123"}'
```

Sukses `200`:

```json
{ "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." }
```

Password salah, atau email yang tidak ada: `401`

```json
{ "error": "invalid email or password" }
```

### 5.2 Employee, dengan dan tanpa token

```bash
# tanpa token -> 401 {"error":"unauthorized"}
curl -i http://localhost:8080/api/employees

# dengan token -> 200
curl http://localhost:8080/api/employees \
  -H "Authorization: Bearer <token>"

# create
curl -X POST http://localhost:8080/api/employees \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"name":"Siti Aminah","email":"siti@example.com","position":"HR","department":"HR","salary":9000000}'
```

Body create dan aturan validasinya sama dengan versi tanpa login. Update dan delete juga, cukup tambahkan header `Authorization`.

PowerShell:

```powershell
$login = @{ email = "admin@example.com"; password = "admin123" } | ConvertTo-Json
$res = Invoke-RestMethod -Uri http://localhost:8080/api/login -Method Post -Body $login -ContentType "application/json"
$headers = @{ Authorization = "Bearer $($res.token)" }
Invoke-RestMethod -Uri http://localhost:8080/api/employees -Headers $headers
```

### 5.3 Postman

1. Request **Login**: POST `http://localhost:8080/api/login`, body raw JSON seperti di atas.
2. Tab **Tests** request Login, tempel:

```js
pm.collectionVariables.set("token", pm.response.json().token);
```

3. Request employee memakai header `Authorization` dengan value `Bearer {{token}}`.
4. Panggil employee tanpa header itu. Hasilnya harus `401`.

## 6. Error umum

| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| `401` `invalid email or password` | Email atau password salah | Pakai `admin@example.com` / `admin123` |
| `401` `unauthorized` | Tidak ada header, bukan diawali `Bearer `, token rusak, atau token lewat 24 jam | Login ulang, kirim `Authorization: Bearer <token>` |
| Login benar di Postman, tapi dari browser gagal CORS | `cors.Default()` tidak mengizinkan header `Authorization` | Pakai config CORS di `main.go` (sudah begitu di folder ini) |
| Ganti password di kode, login tetap pakai password lama | `seedAdmin` tidak menimpa user yang sudah ada | `DELETE FROM users;` lalu jalankan ulang backend |
| `admin seeded` tidak muncul | User sudah ada dari jalan sebelumnya | Normal. Akun lama tetap dipakai |
| Port `8080` atau `5173` sudah dipakai | Project `tanpa-login` masih jalan | Matikan yang satu dulu |

Error database, validasi employee, dan Tailwind sama dengan tabel di panduan tanpa login.

### Cuplikan JWT

```go
token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
    "user_id": user.ID,
    "exp":     time.Now().Add(24 * time.Hour).Unix(),
})
signed, _ := token.SignedString([]byte(jwtSecret))

// cek di middleware
parsed, err := jwt.Parse(tokenStr, func(t *jwt.Token) (any, error) {
    return []byte(jwtSecret), nil
})
if err != nil || !parsed.Valid { /* 401 */ }
```

```js
localStorage.setItem('token', res.data.token)
axios.defaults.headers.common.Authorization = `Bearer ${token}`
localStorage.removeItem('token') // logout
```
