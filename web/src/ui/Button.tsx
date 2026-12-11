import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const variantClass: Record<Variant, string> = {
  primary: 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:bg-emerald-600',
  secondary: 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700 active:bg-zinc-600',
  ghost: 'bg-transparent text-zinc-300 hover:bg-zinc-800',
  danger: 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25',
}

export function Button({ variant = 'secondary', size = 'md', className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center rounded-xl font-medium transition-colors disabled:opacity-50 ${
        size === 'sm' ? 'h-8 px-3 text-sm' : 'h-11 px-4 text-base'
      } ${variantClass[variant]} ${className}`}
    />
  )
}
