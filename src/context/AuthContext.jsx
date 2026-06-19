import { createContext, useContext, useEffect, useReducer, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

const AuthContext = createContext(null)

const initialState = {
  session: null,
  user: null,       // auth.user
  profile: null,    // users table row (includes role)
  loading: true,
  error: null,
}

function authReducer(state, action) {
  switch (action.type) {
    case 'SET_SESSION':
      return { ...state, session: action.payload, loading: false, error: null }
    case 'SET_PROFILE':
      return { ...state, profile: action.payload }
    case 'SET_USER':
      return { ...state, user: action.payload }
    case 'SET_LOADING':
      return { ...state, loading: action.payload }
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false }
    case 'SIGN_OUT':
      return { ...initialState, loading: false }
    default:
      return state
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState)

  const fetchProfile = useCallback(async (userId) => {
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, email, full_name, role_id, is_active, created_at')
      .eq('id', userId)
      .single()

    if (userError) {
      console.error('fetchProfile error:', userError)
      dispatch({ type: 'SET_ERROR', payload: 'Could not load user profile. Contact your administrator.' })
      return null
    }

    const { data: role } = await supabase
      .from('roles')
      .select('name')
      .eq('id', user.role_id)
      .single()

    const profile = { ...user, roles: role ?? { name: null } }
    dispatch({ type: 'SET_PROFILE', payload: profile })
    return profile
  }, [])

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      dispatch({ type: 'SET_SESSION', payload: session })
      dispatch({ type: 'SET_USER', payload: session?.user ?? null })
      if (session?.user) {
        fetchProfile(session.user.id)
      }
    })

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        dispatch({ type: 'SET_SESSION', payload: session })
        dispatch({ type: 'SET_USER', payload: session?.user ?? null })
        if (session?.user) {
          await fetchProfile(session.user.id)
        } else {
          dispatch({ type: 'SIGN_OUT' })
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [fetchProfile])

  const signIn = useCallback(async (email, password) => {
    dispatch({ type: 'SET_LOADING', payload: true })
    dispatch({ type: 'SET_ERROR', payload: null })

    const { data, error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      dispatch({ type: 'SET_ERROR', payload: error.message })
      dispatch({ type: 'SET_LOADING', payload: false })
      return { error }
    }

    // Profile is loaded via onAuthStateChange listener
    return { data }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    dispatch({ type: 'SIGN_OUT' })
  }, [])

  const role = state.profile?.roles?.name ?? null

  const value = {
    ...state,
    role,
    signIn,
    signOut,
    isWaiter: role === 'waiter',
    isChef: role === 'chef',
    isCashier: role === 'cashier',
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
