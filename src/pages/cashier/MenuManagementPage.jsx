import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import CashierLayout from '../../components/common/CashierLayout'
import Modal from '../../components/common/Modal'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { InlineLoader } from '../../components/common/LoadingSpinner'
import { formatCurrency } from '../../utils/formatCurrency'

const EMPTY_FORM = { name: '', category_id: '', price: '', image_url: '', is_available: true }

export default function MenuManagementPage() {
  const { profile } = useAuth()
  const toast       = useToast()

  const [items,      setItems]      = useState([])
  const [categories, setCategories] = useState([])
  const [loading,    setLoading]    = useState(true)
  const [search,     setSearch]     = useState('')
  const [catFilter,  setCatFilter]  = useState('all')

  const [modalOpen,  setModalOpen]  = useState(false)
  const [editing,    setEditing]    = useState(null) // item being edited, or null = new
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [saving,     setSaving]     = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting,     setDeleting]     = useState(false)

  const fetchAll = useCallback(async () => {
    const [{ data: itemData }, { data: catData }] = await Promise.all([
      supabase
        .from('menu_items')
        .select('*, menu_categories(id, name)')
        .order('category_id', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('menu_categories')
        .select('id, name, display_order')
        .order('display_order', { ascending: true }),
    ])
    setItems(itemData ?? [])
    setCategories(catData ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const openAdd = () => {
    setEditing(null)
    setForm({ ...EMPTY_FORM, category_id: categories[0]?.id?.toString() ?? '' })
    setModalOpen(true)
  }

  const openEdit = (item) => {
    setEditing(item)
    setForm({
      name:         item.name,
      category_id:  String(item.category_id),
      price:        String(item.price),
      image_url:    item.image_url ?? '',
      is_available: item.is_available,
    })
    setModalOpen(true)
  }

  const closeModal = () => { setModalOpen(false); setEditing(null); setForm(EMPTY_FORM) }

  const save = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.category_id || !form.price) return
    setSaving(true)

    const payload = {
      name:         form.name.trim(),
      category_id:  Number(form.category_id),
      price:        Number(form.price),
      image_url:    form.image_url.trim() || null,
      is_available: form.is_available,
    }

    if (editing) {
      const { error } = await supabase.from('menu_items').update(payload).eq('id', editing.id)
      if (error) { toast.error('Failed to update item'); setSaving(false); return }
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'update', entity_type: 'menu_item', entity_id: String(editing.id),
        old_value: { name: editing.name, price: editing.price }, new_value: payload,
      })
      toast.success('Item updated')
    } else {
      const { data: newItem, error } = await supabase.from('menu_items').insert(payload).select().single()
      if (error) { toast.error('Failed to create item'); setSaving(false); return }
      // Seed food_availability so chef can see it
      await supabase.from('food_availability').insert({ menu_item_id: newItem.id, status: 'available' })
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'create', entity_type: 'menu_item', entity_id: String(newItem.id),
        new_value: payload,
      })
      toast.success('Item created')
    }

    setSaving(false)
    closeModal()
    fetchAll()
  }

  const toggleAvailable = async (item) => {
    const next = !item.is_available
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_available: next } : i))
    const { error } = await supabase.from('menu_items').update({ is_available: next }).eq('id', item.id)
    if (error) {
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_available: item.is_available } : i))
      toast.error('Failed to update availability')
    } else {
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'toggle_available', entity_type: 'menu_item', entity_id: String(item.id),
        new_value: { is_available: next },
      })
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const { error } = await supabase.from('menu_items').delete().eq('id', deleteTarget.id)
    if (error) {
      toast.error('Cannot delete — this item appears in existing orders. Disable it instead.')
    } else {
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'delete', entity_type: 'menu_item', entity_id: String(deleteTarget.id),
        old_value: { name: deleteTarget.name },
      })
      toast.success('Item deleted')
      fetchAll()
    }
    setDeleting(false)
    setDeleteTarget(null)
  }

  const filtered = items.filter(item => {
    const matchCat = catFilter === 'all' || item.category_id === Number(catFilter)
    const matchSearch = !search || item.name.toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  })

  return (
    <CashierLayout>
      <div className="max-w-4xl">

        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-xl font-bold text-gray-900">Menu Items</h1>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Item
          </button>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="search"
            placeholder="Search items…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
          />
        </div>

        {/* Category tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4 scrollbar-hide">
          <Tab active={catFilter === 'all'} onClick={() => setCatFilter('all')}>All</Tab>
          {categories.map(c => (
            <Tab key={c.id} active={catFilter === String(c.id)} onClick={() => setCatFilter(String(c.id))}>
              {c.name}
            </Tab>
          ))}
        </div>

        {loading ? (
          <InlineLoader />
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <p className="text-gray-400 text-sm">No items found.</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {filtered.map((item, idx) => (
              <div
                key={item.id}
                className={`flex items-center gap-4 px-4 py-3 ${idx !== filtered.length - 1 ? 'border-b border-gray-50' : ''}`}
              >
                {/* Availability dot */}
                <span className={`w-2 h-2 rounded-full shrink-0 ${item.is_available ? 'bg-green-400' : 'bg-gray-300'}`} />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-900">{item.name}</span>
                    <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">
                      {item.menu_categories?.name}
                    </span>
                    {!item.is_available && (
                      <span className="text-[10px] px-2 py-0.5 bg-red-100 text-red-500 rounded-full">Removed</span>
                    )}
                  </div>
                </div>

                <span className="text-sm font-semibold text-gray-700 shrink-0">{formatCurrency(item.price)}</span>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Available toggle */}
                  <button
                    onClick={() => toggleAvailable(item)}
                    title={item.is_available ? 'Disable item' : 'Enable item'}
                    className={`w-9 h-5 rounded-full transition-colors shrink-0 ${item.is_available ? 'bg-green-400' : 'bg-gray-200'}`}
                  >
                    <span className={`block w-4 h-4 bg-white rounded-full shadow transition-transform mx-0.5 ${item.is_available ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>

                  <button
                    onClick={() => openEdit(item)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-accent-600 hover:bg-accent-50 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>

                  <button
                    onClick={() => setDeleteTarget(item)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal open={modalOpen} onClose={closeModal} title={editing ? 'Edit Item' : 'Add Menu Item'}>
        <form onSubmit={save} className="space-y-4">
          <FormField label="Name" required>
            <input
              type="text" required value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className={INPUT}
              autoFocus
            />
          </FormField>

          <FormField label="Category" required>
            <select
              required value={form.category_id}
              onChange={e => setForm(f => ({ ...f, category_id: e.target.value }))}
              className={INPUT}
            >
              <option value="">Select category…</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </FormField>

          <FormField label="Price (Rs.)" required>
            <input
              type="number" required min="0" step="0.01" value={form.price}
              onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
              className={INPUT}
            />
          </FormField>

          <FormField label="Image URL (optional)">
            <input
              type="url" value={form.image_url}
              onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
              className={INPUT}
              placeholder="https://…"
            />
          </FormField>

          <label className="flex items-center gap-3 cursor-pointer select-none">
            <div
              onClick={() => setForm(f => ({ ...f, is_available: !f.is_available }))}
              className={`w-10 h-6 rounded-full transition-colors ${form.is_available ? 'bg-green-400' : 'bg-gray-200'}`}
            >
              <span className={`block w-5 h-5 bg-white rounded-full shadow mt-0.5 transition-transform mx-0.5 ${form.is_available ? 'translate-x-4' : 'translate-x-0'}`} />
            </div>
            <span className="text-sm font-medium text-gray-700">Available on menu</span>
          </label>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={closeModal} className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 text-white rounded-xl text-sm font-semibold transition-colors">
              {saving ? 'Saving…' : editing ? 'Update Item' : 'Add Item'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Menu Item?"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone. If the item appears in existing orders, deletion will be blocked.`}
        confirmLabel={deleting ? 'Deleting…' : 'Delete'}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </CashierLayout>
  )
}

const INPUT = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white'

function FormField({ label, required, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}

function Tab({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap
        ${active ? 'bg-accent-500 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-accent-400 hover:text-accent-600'}`}
    >
      {children}
    </button>
  )
}
