from tests.contrato import contrato, ejemplo, errores_contra


def test_salud_responde_ok(cliente):
    respuesta = cliente.get("/v1/salud")

    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "ok"


def test_salud_cumple_el_contrato(cliente):
    cuerpo = cliente.get("/v1/salud").json()

    assert errores_contra("Salud", cuerpo) == []


def test_salud_informa_la_version_del_contrato(cliente):
    cuerpo = cliente.get("/v1/salud").json()

    assert cuerpo["version_api"] == contrato()["info"]["version"]


def test_salud_informa_la_version_de_datos_del_ultimo_periodo_de_la_tabla(cliente, config):
    cuerpo = cliente.get("/v1/salud").json()

    assert cuerpo["version_datos"] == config.version_datos


def test_salud_coincide_con_el_ejemplo_del_contrato(cliente):
    assert cliente.get("/v1/salud").json() == ejemplo("salud.json")
