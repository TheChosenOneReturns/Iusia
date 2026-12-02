import type { MouseEvent, ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate, type LinkProps, type NavLinkProps } from 'react-router'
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

/** NavLink del marco que navega con View Transition. */
export function ShellNavLink({
  to,
  onClick,
  children,
  ...props
}: Omit<NavLinkProps, 'to' | 'children'> & { to: string; children: NavLinkProps['children'] }) {
  const handleClick = useTransitionClick(to, onClick)
  return <NavLink to={to} onClick={handleClick} {...props}>{children}</NavLink>
}

/** Link del marco que navega con View Transition. */
export function ShellLink({ to, onClick, children, state, ...props }: Omit<LinkProps, 'to'> & { to: string; children: ReactNode }) {
  const handleClick = useTransitionClick(to, onClick, state)
  return <Link to={to} state={state} onClick={handleClick} {...props}>{children}</Link>
}
