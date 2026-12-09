"""Ingreso con Google (T-88, #259) en un servidor sin el cliente de Google configurado."""

from tests.contrato import ejemplo, errores_contra


def test_sin_google_configurado_lo_dice_y_no_redirige(cliente):
    metodos = cliente.get("/v1/cuentas/metodos")

    assert metodos.status_code == 200
    assert errores_contra("MetodosIngreso", metodos.json()) == []
    assert metodos.json() == {"contrasena": True, "google": False}
    for ruta in ("/v1/cuentas/google?volver=/casos", "/v1/cuentas/google/retorno?code=x&state=y"):
        respuesta = cliente.get(ruta, follow_redirects=False)
        assert respuesta.status_code == 404
        assert respuesta.json() == ejemplo("error-google-no-disponible.json")
