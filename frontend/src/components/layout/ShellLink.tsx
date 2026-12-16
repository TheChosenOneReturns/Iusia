import type { FocusEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate, type LinkProps, type NavLinkProps } from 'react-router'
import { preloadRoute } from '../../routes'
import { navigateWithTransition } from '../../lib/viewTransition'

function useTransitionClick(to: string, onClick?: (event: MouseEvent<HTMLAnchorElement>) => void, state?: unknown) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    if (event.defaultPrevented || !plainClick) return
    event.preventDefault()
    navigateWithTransition(navigate, pathname, to, state)
  }
}

/** NavLink del marco que navega con View Transition y precarga el chunk al apuntar o enfocar. */
export function ShellNavLink({
  to,
  onClick,
  onPointerEnter,
  onFocus,
  children,
  ...props
}: Omit<NavLinkProps, 'to' | 'children'> & { to: string; children: NavLinkProps['children'] }) {
  const handleClick = useTransitionClick(to, onClick)
  const handlePointerEnter = (event: PointerEvent<HTMLAnchorElement>) => {
    void preloadRoute(to)
    onPointerEnter?.(event)
  }
  const handleFocus = (event: FocusEvent<HTMLAnchorElement>) => {
    void preloadRoute(to)
    onFocus?.(event)
  }
  return <NavLink to={to} onClick={handleClick} onPointerEnter={handlePointerEnter} onFocus={handleFocus} {...props}>{children}</NavLink>
}

/** Link del marco que navega con View Transition y precarga el chunk al apuntar o enfocar. */
export function ShellLink({
  to,
  onClick,
  onPointerEnter,
  onFocus,
  children,
  state,
  ...props
}: Omit<LinkProps, 'to'> & { to: string; children: ReactNode }) {
  const handleClick = useTransitionClick(to, onClick, state)
  const handlePointerEnter = (event: PointerEvent<HTMLAnchorElement>) => {
    void preloadRoute(to)
    onPointerEnter?.(event)
  }
  const handleFocus = (event: FocusEvent<HTMLAnchorElement>) => {
    void preloadRoute(to)
    onFocus?.(event)
  }
  return <Link to={to} state={state} onClick={handleClick} onPointerEnter={handlePointerEnter} onFocus={handleFocus} {...props}>{children}</Link>
}
