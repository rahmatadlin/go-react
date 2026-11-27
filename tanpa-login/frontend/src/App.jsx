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
