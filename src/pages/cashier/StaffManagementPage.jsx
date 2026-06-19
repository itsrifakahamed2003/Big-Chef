import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import { supabaseAdmin } from '../../lib/supabaseAdmin'
import CashierLayout from '../../components/common/CashierLayout'
import Modal from '../../components/common/Modal'
import { InlineLoader } from '../../components/common/LoadingSpinner'

const ROLE_COLORS = {
  waiter:  'bg-blue-100 text-blue-700',
  chef:    'bg-amber-100 text-amber-700',
  cashier: 'bg-purple-100 text-purple-700',
}

const EMPTY_FORM = { full_name: '', email: '', password: '', role_id: '' }

export default function StaffManagementPage() {
  const { profile } = useAuth()
  const toast       = useToast()

  const [staff,   setStaff]   = useState([])
  const [roles,   setRoles]   = useState([])
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [form,      setForm]      = useState(EMPTY_FORM)
  const [saving,    setSaving]    = useState(false)
  const [showPass,  setShowPass]  = useState(false)

  const hasServiceKey = !!(import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY)

  const fetchAll = useCallback(async () => {
    const [{ data: staffData }, { data: rolesData }] = await Promise.all([
      supabase
        .from('users')
        .select('id, email, full_name, role_id, is_active, created_at, roles(name)')
        .order('created_at', { ascending: true }),
      supabase
        .from('roles')
        .select('id, name')
        .order('id', { ascending: true }),
    ])
    setStaff(staffData ?? [])
    setRoles(rolesData ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, role_id: String(roles[0]?.id ?? '') })
    setModalOpen(true)
    setShowPass(false)
  }

  const closeModal = () => { setModalOpen(false); setForm(EMPTY_FORM) }

  const createStaff = async (e) => {
    e.preventDefault()
    if (!form.full_name.trim() || !form.email.trim() || !form.password || !form.role_id) return
    setSaving(true)

    // Create auth user via admin client (bypasses email confirmation)
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: form.email.trim().toLowerCase(),
      password: form.password,
      email_confirm: true,
      user_metadata: { full_name: form.full_name.trim() },
    })

    if (authErr) {
      toast.error(authErr.message ?? 'Failed to create auth account')
      setSaving(false)
      return
    }

    // Insert into public.users
    const { error: userErr } = await supabase.from('users').insert({
      id:        authData.user.id,
      email:     form.email.trim().toLowerCase(),
      full_name: form.full_name.trim(),
      role_id:   Number(form.role_id),
      is_active: true,
    })

    if (userErr) {
      toast.error('Auth account created but failed to set role. Please delete the auth user and try again.')
      // Best-effort cleanup
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id)
      setSaving(false)
      return
    }

    await supabase.from('audit_logs').insert({
      user_id: profile.id, action: 'create_staff', entity_type: 'user', entity_id: authData.user.id,
      new_value: { email: form.email, role_id: Number(form.role_id) },
    })

    toast.success(`Staff account created for ${form.full_name.trim()}`)
    setSaving(false)
    closeModal()
    fetchAll()
  }

  const toggleActive = async (member) => {
    if (member.id === profile.id) { toast.error('You cannot deactivate your own account'); return }
    const next = !member.is_active
    setStaff(prev => prev.map(s => s.id === member.id ? { ...s, is_active: next } : s))
    const { error } = await supabase.from('users').update({ is_active: next }).eq('id', member.id)
    if (error) {
      setStaff(prev => prev.map(s => s.id === member.id ? { ...s, is_active: member.is_active } : s))
      toast.error('Failed to update status')
    } else {
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: next ? 'activate_staff' : 'deactivate_staff',
        entity_type: 'user', entity_id: member.id,
        new_value: { is_active: next },
      })
      toast.success(next ? `${member.full_name ?? member.email} activated` : `${member.full_name ?? member.email} deactivated`)
    }
  }

  const changeRole = async (member, newRoleId) => {
    if (member.id === profile.id) { toast.error('You cannot change your own role'); return }
    const { error } = await supabase.from('users').update({ role_id: Number(newRoleId) }).eq('id', member.id)
    if (error) {
      toast.error('Failed to change role')
    } else {
      const newRole = roles.find(r => r.id === Number(newRoleId))
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'change_role', entity_type: 'user', entity_id: member.id,
        old_value: { role_id: member.role_id }, new_value: { role_id: Number(newRoleId), role_name: newRole?.name },
      })
      toast.success('Role updated')
      fetchAll()
    }
  }

  return (
    <CashierLayout>
      <div className="max-w-4xl">

        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Staff</h1>
            <p className="text-sm text-gray-500 mt-0.5">{staff.length} account{staff.length !== 1 ? 's' : ''} · {staff.filter(s => s.is_active).length} active</p>
          </div>
          <button
            onClick={openAdd}
            disabled={!hasServiceKey}
            title={!hasServiceKey ? 'VITE_SUPABASE_SERVICE_ROLE_KEY not set in .env' : ''}
            className="flex items-center gap-2 px-4 py-2 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 disabled:cursor-not-allowed text-white disabled:text-gray-400 text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            Add Staff
          </button>
        </div>

        {!hasServiceKey && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-5 text-sm text-amber-800">
            <strong>Note:</strong> Add <code className="bg-amber-100 px-1 rounded">VITE_SUPABASE_SERVICE_ROLE_KEY</code> to your <code className="bg-amber-100 px-1 rounded">.env</code> file to enable staff creation.
          </div>
        )}

        {loading ? (
          <InlineLoader />
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {staff.length === 0 ? (
              <p className="p-8 text-center text-gray-400 text-sm">No staff accounts found.</p>
            ) : (
              staff.map((member, idx) => {
                const isSelf   = member.id === profile.id
                const roleName = member.roles?.name ?? '—'
                return (
                  <div
                    key={member.id}
                    className={`flex items-center gap-4 px-4 py-3.5 ${idx !== staff.length - 1 ? 'border-b border-gray-50' : ''} ${!member.is_active ? 'opacity-50' : ''}`}
                  >
                    {/* Avatar */}
                    <div className="w-9 h-9 rounded-full bg-accent-100 flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-accent-600">
                        {(member.full_name ?? member.email ?? '?')[0].toUpperCase()}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-gray-900 truncate">
                          {member.full_name ?? member.email}
                        </p>
                        {isSelf && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded-full">You</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 truncate">{member.email}</p>
                    </div>

                    {/* Role selector */}
                    <select
                      value={member.role_id}
                      onChange={e => changeRole(member, e.target.value)}
                      disabled={isSelf}
                      className={`text-xs font-semibold px-2 py-1 rounded-lg border-0 focus:ring-2 focus:ring-accent-500 ${ROLE_COLORS[roleName] ?? 'bg-gray-100 text-gray-600'} ${isSelf ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                    >
                      {roles.map(r => (
                        <option key={r.id} value={r.id} className="bg-white text-gray-900">
                          {r.name.charAt(0).toUpperCase() + r.name.slice(1)}
                        </option>
                      ))}
                    </select>

                    {/* Active toggle */}
                    <button
                      onClick={() => toggleActive(member)}
                      disabled={isSelf}
                      title={isSelf ? 'Cannot deactivate yourself' : member.is_active ? 'Deactivate' : 'Activate'}
                      className={`w-10 h-6 rounded-full transition-colors shrink-0 ${member.is_active ? 'bg-green-400' : 'bg-gray-200'} ${isSelf ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                      <span className={`block w-5 h-5 bg-white rounded-full shadow mt-0.5 transition-transform mx-0.5 ${member.is_active ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>

      {/* Add Staff Modal */}
      <Modal open={modalOpen} onClose={closeModal} title="Add Staff Account">
        <form onSubmit={createStaff} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name <span className="text-red-400">*</span></label>
            <input
              type="text" required value={form.full_name}
              onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
              placeholder="e.g. Amal Perera"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email <span className="text-red-400">*</span></label>
            <input
              type="email" required value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
              placeholder="amal@restaurant.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Temporary Password <span className="text-red-400">*</span></label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required minLength={6}
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                className="w-full px-3 py-2.5 pr-10 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
                placeholder="Min. 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPass(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPass
                  ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 4.411m0 0L21 21" /></svg>
                  : <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                }
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role <span className="text-red-400">*</span></label>
            <select
              required value={form.role_id}
              onChange={e => setForm(f => ({ ...f, role_id: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
            >
              {roles.map(r => (
                <option key={r.id} value={r.id}>
                  {r.name.charAt(0).toUpperCase() + r.name.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-gray-400">
            Share the email and password with the staff member. They can change their password after logging in.
          </p>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={closeModal} className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 text-white rounded-xl text-sm font-semibold transition-colors">
              {saving ? 'Creating…' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>
    </CashierLayout>
  )
}
