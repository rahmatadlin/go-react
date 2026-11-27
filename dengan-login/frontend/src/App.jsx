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
