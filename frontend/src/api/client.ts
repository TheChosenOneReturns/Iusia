import createClient from 'openapi-fetch'
import type { paths } from './schema'
import { getApiEnvironment } from '../lib/env'

export const apiEnv = getApiEnvironment()

export const apiClient = createClient<paths>({
  baseUrl: apiEnv.baseUrl,
  headers: {
    Accept: 'application/json',
  },
})
