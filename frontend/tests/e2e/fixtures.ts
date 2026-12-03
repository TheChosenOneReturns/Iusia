import { expect, test as base } from '@playwright/test'

/**
 * La plataforma exige cuenta (DESIGN.md §3.7). Cada prueba arranca con la sesión de la cuenta ficticia del mock
 * recordada en la pestaña, como si ya hubiera ingresado (src/lib/casos/mock.ts, CLAVE_SESION_DEMO e
 * ID_CUENTA_DEMO). Las pruebas del acceso la apagan con `test.use({ conSesion: false })`.
 */
export const test = base.extend<{ conSesion: boolean }>({
  conSesion: [true, { option: true }],
  page: async ({ page, conSesion }, usar) => {
    if (conSesion) {
      await page.addInitScript(() => {
        try {
          window.sessionStorage.setItem('iusia-sesion-demo', 'usr-01')
        } catch {
          // Sin almacenamiento la prueba falla en el acceso, que es lo que corresponde.
        }
      })
    }
    await usar(page)
  },
})

export { expect }
export type { Page } from '@playwright/test'
