import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import CashierLayout from '../../components/common/CashierLayout'
import Modal from '../../components/common/Modal'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { InlineLoader } from '../../components/common/LoadingSpinner'

const EMPTY_FORM = { table_number: '', capacity: '4' }

export default function TableManagementPage() {
  const { profile } = useAuth()
  const toast       = useToast()

  const [tables,  setTables]  = useState([])
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing,   setEditing]   = useState(null)
  const [form,      setForm]      = useState(EMPTY_FORM)
  const [saving,    setSaving]    = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting,     setDeleting]     = useState(false)

  const fetchAll = useCallback(async () => {
    const { data } = await supabase
      .from('tables')
      .select('*')
      .order('table_number', { ascending: true })
    setTables(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const openAdd = () => {
    setEditing(null)
    const nextNum = (Math.max(0, ...tables.map(t => t.table_number))) + 1
    setForm({ table_number: String(nextNum), capacity: '4' })
    setModalOpen(true)
  }

  const openEdit = (table) => {
    setEditing(table)
    setForm({ table_number: String(table.table_number), capacity: String(table.capacity) })
    setModalOpen(true)
  }

  const closeModal = () => { setModalOpen(false); setEditing(null); setForm(EMPTY_FORM) }

  const save = async (e) => {
    e.preventDefault()
    const tableNum = Number(form.table_number)
    const capacity = Number(form.capacity)
    if (!tableNum || !capacity) return
    setSaving(true)

    if (editing) {
      // Only allow editing capacity — table_number is an identifier
      const { error } = await supabase.from('tables').update({ capacity }).eq('id', editing.id)
      if (error) { toast.error('Failed to update table'); setSaving(false); return }
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'update', entity_type: 'table', entity_id: String(editing.id),
        old_value: { capacity: editing.capacity }, new_value: { capacity },
      })
      toast.success(`Table ${editing.table_number} updated`)
    } else {
      // Check for duplicate table number
      const exists = tables.some(t => t.table_number === tableNum)
      if (exists) { toast.error(`Table ${tableNum} already exists`); setSaving(false); return }

      const { data, error } = await supabase.from('tables').insert({
        table_number: tableNum,
        capacity,
        status: 'available',
      }).select().single()

      if (error) { toast.error('Failed to add table'); setSaving(false); return }
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'create', entity_type: 'table', entity_id: String(data.id),
        new_value: { table_number: tableNum, capacity },
      })
      toast.success(`Table ${tableNum} added`)
    }

    setSaving(false)
    closeModal()
    fetchAll()
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const { error } = await supabase.from('tables').delete().eq('id', deleteTarget.id)
    if (error) {
      toast.error('Cannot delete — this table has existing orders.')
    } else {
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'delete', entity_type: 'table', entity_id: String(deleteTarget.id),
        old_value: { table_number: deleteTarget.table_number },
      })
      toast.success(`Table ${deleteTarget.table_number} deleted`)
      fetchAll()
    }
    setDeleting(false)
    setDeleteTarget(null)
  }

  const available = tables.filter(t => t.status === 'available').length
  const occupied  = tables.filter(t => t.status === 'occupied').length

  return (
    <CashierLayout>
      <div className="max-w-3xl">

        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Tables</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {tables.length} total · <span className="text-green-600">{available} available</span> · <span className="text-amber-600">{occupied} occupied</span>
            </p>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Table
          </button>
        </div>

        {loading ? (
          <InlineLoader />
        ) : tables.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <p className="text-gray-400 text-sm">No tables yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {tables.map(table => (
              <TableCard
                key={table.id}
                table={table}
                onEdit={() => openEdit(table)}
                onDelete={() => setDeleteTarget(table)}
              />
            ))}
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? `Edit Table ${editing.table_number}` : 'Add Table'} size="sm">
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Table Number <span className="text-red-400">*</span>
            </label>
            <input
              type="number" required min="1" value={form.table_number}
              onChange={e => setForm(f => ({ ...f, table_number: e.target.value }))}
              disabled={!!editing}
              className={`w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 ${editing ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : 'bg-white'}`}
              autoFocus={!editing}
            />
            {editing && <p className="text-xs text-gray-400 mt-1">Table number cannot be changed.</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Capacity (seats) <span className="text-red-400">*</span>
            </label>
            <input
              type="number" required min="1" max="20" value={form.capacity}
              onChange={e => setForm(f => ({ ...f, capacity: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
              autoFocus={!!editing}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeModal} className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 text-white rounded-xl text-sm font-semibold transition-colors">
              {saving ? 'Saving…' : editing ? 'Update' : 'Add Table'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Table?"
        message={`Delete Table ${deleteTarget?.table_number}? This cannot be undone. Deletion will be blocked if the table has existing orders.`}
        confirmLabel={deleting ? 'Deleting…' : 'Delete'}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </CashierLayout>
  )
}

function TableCard({ table, onEdit, onDelete }) {
  const isOccupied = table.status === 'occupied'
  return (
    <div className={`bg-white rounded-2xl border p-4 flex flex-col gap-2 ${isOccupied ? 'border-amber-200 bg-amber-50' : 'border-gray-100'}`}>
      <div className="flex items-start justify-between">
        <p className="text-2xl font-bold text-gray-900">{table.table_number}</p>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${isOccupied ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
          {isOccupied ? 'Occupied' : 'Free'}
        </span>
      </div>
      <p className="text-xs text-gray-400">{table.capacity} seats</p>
      <div className="flex gap-1 mt-1">
        <button
          onClick={onEdit}
          className="flex-1 py-1 text-xs font-medium text-gray-500 hover:text-accent-600 border border-gray-200 rounded-lg hover:border-accent-300 transition-colors"
        >
          Edit
        </button>
        <button
          onClick={onDelete}
          disabled={isOccupied}
          title={isOccupied ? 'Table is occupied' : 'Delete table'}
          className="flex-1 py-1 text-xs font-medium text-gray-500 hover:text-red-500 border border-gray-200 rounded-lg hover:border-red-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          Delete
        </button>
      </div>
    </div>
  )
}
