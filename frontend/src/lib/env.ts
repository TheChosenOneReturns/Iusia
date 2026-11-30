const DEFAULT_MOCK_API_URL = 'http://localhost:4010'

export type ApiTargetMode = 'mock' | 'backend'

export interface ApiEnvironmentInfo {
  baseUrl: string
  mode: ApiTargetMode
}

export function getApiEnvironment(rawUrl?: string): ApiEnvironmentInfo {
  const configured = (
    rawUrl ??
    import.meta.env.IUSIA_API_URL ??
    DEFAULT_MOCK_API_URL
  ).trim()

  const baseUrl = (configured || DEFAULT_MOCK_API_URL).replace(/\/+$/, '')
  const mode: ApiTargetMode = baseUrl.includes(':4010') ? 'mock' : 'backend'

  return { baseUrl, mode }
}
