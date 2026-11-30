/**
 * Esqueleto inicial de tipos OpenAPI (contrato v1).
 *
 * En la tarea T-11 este archivo se regenera automáticamente mediante:
 *   npm run generate:api
 * a partir de `../contracts/openapi.yaml` (redactado por claude en T-01).
 */

export interface TraceStepPreview {
  paso: string
  valor: string
  formula: string
  norma: string
  fuente?: string
}

export interface SaludResponse {
  estado: string
  version_datos?: string
}

export interface paths {
  '/v1/salud': {
    get: {
      responses: {
        200: {
          content: {
            'application/json': SaludResponse
          }
        }
      }
    }
  }
  '/v1/montos/{periodo}': {
    get: {
      parameters: {
        path: {
          periodo: string
        }
      }
      responses: {
        200: {
          content: {
            'application/json': Record<string, unknown>
          }
        }
      }
    }
  }
  '/v1/indices/{serie}': {
    get: {
      parameters: {
        path: {
          serie: string
        }
      }
      responses: {
        200: {
          content: {
            'application/json': Record<string, unknown>
          }
        }
      }
    }
  }
  '/v1/haber-inicial': {
    post: {
      requestBody: {
        content: {
          'application/json': Record<string, unknown>
        }
      }
      responses: {
        200: {
          content: {
            'application/json': Record<string, unknown>
          }
        }
      }
    }
  }
  '/v1/movilidad': {
    post: {
      requestBody: {
        content: {
          'application/json': Record<string, unknown>
        }
      }
      responses: {
        200: {
          content: {
            'application/json': Record<string, unknown>
          }
        }
      }
    }
  }
  '/v1/liquidacion': {
    post: {
      requestBody: {
        content: {
          'application/json': Record<string, unknown>
        }
      }
      responses: {
        200: {
          content: {
            'application/json': Record<string, unknown>
          }
        }
      }
    }
  }
}
