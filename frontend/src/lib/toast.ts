import { useSyncExternalStore } from 'react'

/** Avisos breves que confirman una acción (DESIGN.md §9.3 y §11.1). */
export interface Toast {
  id: number
  message: string
  tone: 'success' | 'info' | 'error'
  leaving?: boolean
  /** Acción opcional, por ejemplo «Deshacer» al archivar (DESIGN.md §8.7 y §11.1). */
  action?: { label: string; onClick: () => void }
}

const exitMs = 220
let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit(next: Toast[]) {
  toasts = next
  listeners.forEach((listener) => listener())
}

export function showToast(message: string, tone: Toast['tone'] = 'success', action?: Toast['action']) {
  const toast = { id: nextId++, message, tone, action }
  emit([...toasts.slice(-2), toast])
  return toast.id
}

export function dismissToast(id: number) {
  if (!toasts.some((toast) => toast.id === id && !toast.leaving)) return
  emit(toasts.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)))
  window.setTimeout(() => emit(toasts.filter((toast) => toast.id !== id)), exitMs)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useToasts() {
  return useSyncExternalStore(subscribe, () => toasts, () => toasts)
}
