import React, { useState } from 'react'
import { ShieldCheck, BookOpen, Lock } from 'lucide-react'
import { supabase, isSupabaseConfigured } from '../lib/supabase'

export default function AuthView() {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
        <div className="card max-w-lg w-full p-8 space-y-4">
          <div className="flex items-center gap-3 text-amber-600">
            <Lock className="w-6 h-6" />
            <h1 className="text-xl font-bold">Connect Supabase First</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Copy <code className="bg-slate-100 px-1.5 py-0.5 rounded">.env.example</code> to{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">.env</code> and fill in your{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code> and{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code>.
          </p>
          <ol className="text-sm text-slate-700 list-decimal pl-5 space-y-1">
            <li>Create a free project at supabase.com</li>
            <li>Run <code className="bg-slate-100 px-1 rounded">supabase/schema.sql</code> in SQL Editor</li>
            <li>Run <code className="bg-slate-100 px-1 rounded">supabase/seed_syllabus.sql</code> in SQL Editor</li>
            <li>Paste URL &amp; anon key into <code className="bg-slate-100 px-1 rounded">.env</code> and restart <code className="bg-slate-100 px-1 rounded">npm run dev</code></li>
          </ol>
        </div>
      </div>
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)
    try {
      if (mode === 'signin') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password })
        if (signInErr) throw signInErr
      } else {
        const { error: signUpErr } = await supabase.auth.signUp({ email, password })
        if (signUpErr) throw signUpErr
        setMessage('Account created! Check your email to confirm (or disable email confirmation in Supabase Auth settings for instant access).')
      }
    } catch (err) {
      setError(err.message || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-50 to-indigo-50">
      <div className="card max-w-md w-full p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-indigo-600 text-white mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Pacific</h1>
          <p className="text-sm text-slate-500">
            Your distraction-free SSC study panel for daily consistency.
          </p>
        </div>

        <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => { setMode('signin'); setError(''); setMessage('') }}
            className={`flex-1 py-2 rounded-lg transition ${mode === 'signin' ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(''); setMessage('') }}
            className={`flex-1 py-2 rounded-lg transition ${mode === 'signup' ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
          >
            Create Student Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {error && <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{error}</p>}
          {message && <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">{message}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-50"
          >
            {loading ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Sign Up'}
          </button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Each student’s mocks, screenshots, and streaks stay private.</span>
        </div>
      </div>
    </div>
  )
}
