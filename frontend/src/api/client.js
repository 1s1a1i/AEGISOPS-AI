import axios from 'axios'

const STORAGE_KEY = 'aegisops_api_base_url'
export const DEFAULT_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

export function getApiBaseUrl() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return saved && saved.trim() ? saved.trim().replace(/\/+$/, '') : DEFAULT_API_BASE_URL
  } catch {
    return DEFAULT_API_BASE_URL
  }
}

export function setApiBaseUrl(url) {
  const normalized = (url || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '')
  try {
    window.localStorage.setItem(STORAGE_KEY, normalized)
  } catch {
    // ignore storage errors
  }
  return normalized
}

function createClient() {
  return axios.create({
    baseURL: getApiBaseUrl(),
    timeout: 90000,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

export function extractApiError(error) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string' && detail.trim()) {
      return detail
    }
    if (Array.isArray(detail) && detail.length > 0) {
      return detail.map((item) => item.msg || JSON.stringify(item)).join('; ')
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out while waiting for the backend.'
    }
    if (!error.response) {
      return `Unable to reach AEGISOPS backend at ${getApiBaseUrl()}. Verify FastAPI is running on port 8000.`
    }
    return `Backend returned HTTP ${error.response.status}.`
  }
  return error?.message || 'Unexpected application error.'
}

export const aegisApi = {
  async getHealth() {
    const { data } = await createClient().get('/health')
    return data
  },

  async getHistory(params = {}) {
    const { data } = await createClient().get('/incidents/history', { params })
    return data
  },

  async analyzeIncident(payload) {
    const { data } = await createClient().post('/incidents/analyze', payload)
    return data
  },

  async retainIncident(payload) {
    const { data } = await createClient().post('/incidents/retain', payload)
    return data
  },

  async recallMemory(payload) {
    const { data } = await createClient().post('/memory/recall', payload)
    return data
  },

  async reflectMemory(payload) {
    const { data } = await createClient().post('/memory/reflect', payload)
    return data
  },

  async submitFeedback(payload) {
    const { data } = await createClient().post('/incidents/feedback', payload)
    return data
  },
}
