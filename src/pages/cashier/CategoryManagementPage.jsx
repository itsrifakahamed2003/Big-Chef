import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import CashierLayout from '../../components/common/CashierLayout'
import Modal from '../../components/common/Modal'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { InlineLoader } from '../../components/common/LoadingSpinner'

const EMPTY_FORM = { name: '', display_order: '' }

export default function CategoryManagementPage() {
  const { profile } = useAuth()
  const toast       = useToast()

  const [categories, setCategories] = useState([])
  const [loading,    setLoading]    = useState(true)
  const [modalOpen,  setModalOpen]  = useState(false)
  const [editing,    setEditing]    = useState(null)
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [saving,     setSaving]     = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting,     setDeleting]     = useState(false)

  const fetchAll = useCallback(async () => {
    const { data } = await supabase
      .from('menu_categories')
      .select('*, menu_items(id)')
      .order('display_order', { ascending: true })
    setCategories(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const openAdd = () => {
    setEditing(null)
    const nextOrder = (categories[categories.length - 1]?.display_order ?? 0) + 1
    setForm({ name: '', display_order: String(nextOrder) })
    setModalOpen(true)
  }

  const openEdit = (cat) => {
    setEditing(cat)
    setForm({ name: cat.name, display_order: String(cat.display_order) })
    setModalOpen(true)
  }

  const closeModal = () => { setModalOpen(false); setEditing(null); setForm(EMPTY_FORM) }

  const save = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)

    const payload = {
      name: form.name.trim(),
      display_order: Number(form.display_order) || 0,
    }

    if (editing) {
      const { error } = await supabase.from('menu_categories').update(payload).eq('id', editing.id)
      if (error) { toast.error('Failed to update category'); setSaving(false); return }
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'update', entity_type: 'menu_category', entity_id: String(editing.id),
        old_value: { name: editing.name }, new_value: payload,
      })
      toast.success('Category updated')
    } else {
      const { data, error } = await supabase.from('menu_categories').insert(payload).select().single()
      if (error) { toast.error('Failed to create category'); setSaving(false); return }
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'create', entity_type: 'menu_category', entity_id: String(data.id),
        new_value: payload,
      })
      toast.success('Category created')
    }

    setSaving(false)
    closeModal()
    fetchAll()
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const { error } = await supabase.from('menu_categories').delete().eq('id', deleteTarget.id)
    if (error) {
      toast.error('Cannot delete — this category has menu items. Remove the items first.')
    } else {
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'delete', entity_type: 'menu_category', entity_id: String(deleteTarget.id),
        old_value: { name: deleteTarget.name },
      })
      toast.success('Category deleted')
      fetchAll()
    }
    setDeleting(false)
    setDeleteTarget(null)
  }

  return (
    <CashierLayout>
      <div className="max-w-2xl">

        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Categories</h1>
            <p className="text-sm text-gray-500 mt-0.5">Drag to reorder (edit display order manually).</p>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Category
          </button>
        </div>

        {loading ? (
          <InlineLoader />
        ) : categories.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <p className="text-gray-400 text-sm">No categories yet. Add one to get started.</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {categories.map((cat, idx) => {
              const itemCount = cat.menu_items?.length ?? 0
              return (
                <div
                  key={cat.id}
                  className={`flex items-center gap-4 px-4 py-3.5 ${idx !== categories.length - 1 ? 'border-b border-gray-50' : ''}`}
                >
                  <span className="text-xs font-bold text-gray-300 w-6 text-center shrink-0">
                    {cat.display_order}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900">{cat.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{itemCount} item{itemCount !== 1 ? 's' : ''}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(cat)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-accent-600 hover:bg-accent-50 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => setDeleteTarget(cat)}
                      disabled={itemCount > 0}
                      title={itemCount > 0 ? 'Remove all items first' : 'Delete category'}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? 'Edit Category' : 'Add Category'}>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name <span className="text-red-400">*</span></label>
            <input
              type="text" required value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
              autoFocus
              placeholder="e.g. Rice & Curry"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Display Order</label>
            <input
              type="number" min="0" value={form.display_order}
              onChange={e => setForm(f => ({ ...f, display_order: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
              placeholder="1, 2, 3…"
            />
            <p className="text-xs text-gray-400 mt-1">Lower number appears first in the menu.</p>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeModal} className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 text-white rounded-xl text-sm font-semibold transition-colors">
              {saving ? 'Saving…' : editing ? 'Update' : 'Add Category'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Category?"
        message={`Delete "${deleteTarget?.name}"? This action cannot be undone.`}
        confirmLabel={deleting ? 'Deleting…' : 'Delete'}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </CashierLayout>
  )
}
