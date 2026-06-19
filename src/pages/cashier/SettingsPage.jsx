import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useSettings } from '../../hooks/useSettings'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import CashierLayout from '../../components/common/CashierLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'

export default function SettingsPage() {
  const { profile }              = useAuth()
  const toast                    = useToast()
  const { settings, loading, refetch } = useSettings()

  const [form, setForm]       = useState({
    restaurant_name:        '',
    address:                '',
    phone:                  '',
    tax_percent:            '0',
    service_charge_percent: '0',
  })
  const [saving, setSaving]   = useState(false)

  useEffect(() => {
    if (settings) {
      setForm({
        restaurant_name:        settings.restaurant_name        ?? '',
        address:                settings.address                ?? '',
        phone:                  settings.phone                  ?? '',
        tax_percent:            String(settings.tax_percent     ?? 0),
        service_charge_percent: String(settings.service_charge_percent ?? 0),
      })
    }
  }, [settings])

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)

    const payload = {
      restaurant_name:        form.restaurant_name,
      address:                form.address,
      phone:                  form.phone,
      tax_percent:            Number(form.tax_percent),
      service_charge_percent: Number(form.service_charge_percent),
      updated_by:             profile.id,
      updated_at:             new Date().toISOString(),
    }

    const { error } = await supabase
      .from('restaurant_settings')
      .update(payload)
      .eq('id', 1)

    if (error) {
      toast.error('Failed to save settings')
    } else {
      await supabase.from('audit_logs').insert({
        user_id:     profile.id,
        action:      'settings_change',
        entity_type: 'restaurant_settings',
        entity_id:   '1',
        new_value:   payload,
      })
      toast.success('Settings saved')
      refetch()
    }

    setSaving(false)
  }

  if (loading) return <CashierLayout><InlineLoader /></CashierLayout>

  return (
    <CashierLayout>
      <div className="max-w-lg">
        <h1 className="text-xl font-bold text-gray-900 mb-6">Restaurant Settings</h1>

        <form onSubmit={save} className="space-y-5">

          {/* Restaurant info */}
          <Section title="Restaurant Info">
            <Field
              label="Restaurant Name"
              value={form.restaurant_name}
              onChange={set('restaurant_name')}
              required
            />
            <Field
              label="Address"
              value={form.address}
              onChange={set('address')}
              placeholder="e.g. 42 Galle Road, Colombo 3"
            />
            <Field
              label="Phone"
              value={form.phone}
              onChange={set('phone')}
              placeholder="e.g. +94 11 234 5678"
            />
          </Section>

          {/* Tax & charges */}
          <Section title="Tax & Service Charge">
            <p className="text-xs text-amber-600 -mt-1 mb-2">
              Changes apply to new bills only — past receipts are never affected.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Tax (%)"
                value={form.tax_percent}
                onChange={set('tax_percent')}
                type="number"
                min="0"
                max="100"
                step="0.01"
              />
              <Field
                label="Service Charge (%)"
                value={form.service_charge_percent}
                onChange={set('service_charge_percent')}
                type="number"
                min="0"
                max="100"
                step="0.01"
              />
            </div>
          </Section>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-semibold rounded-2xl transition-colors"
          >
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </form>
      </div>
    </CashierLayout>
  )
}

function Section({ title, children }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{title}</p>
      {children}
    </div>
  )
}

function Field({ label, value, onChange, required, type = 'text', placeholder, ...rest }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
        {...rest}
      />
    </div>
  )
}
