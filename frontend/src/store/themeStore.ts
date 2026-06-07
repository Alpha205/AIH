import { create } from 'zustand'

export type ThemeMode = 'light' | 'dark'
export type AccentColor = 'indigo' | 'blue' | 'emerald' | 'rose' | 'amber' | 'violet' | 'cyan' | 'orange'

const ACCENT_PALETTES: Record<AccentColor, Record<string, string>> = {
  indigo: {
    '--color-primary-50': '238 242 255',
    '--color-primary-100': '224 231 255',
    '--color-primary-200': '199 210 254',
    '--color-primary-300': '165 180 252',
    '--color-primary-400': '129 140 248',
    '--color-primary-500': '99 102 241',
    '--color-primary-600': '79 70 229',
    '--color-primary-700': '67 56 202',
    '--color-primary-800': '55 48 163',
    '--color-primary-900': '49 46 129',
  },
  blue: {
    '--color-primary-50': '239 246 255',
    '--color-primary-100': '219 234 254',
    '--color-primary-200': '191 219 254',
    '--color-primary-300': '147 197 253',
    '--color-primary-400': '96 165 250',
    '--color-primary-500': '59 130 246',
    '--color-primary-600': '37 99 235',
    '--color-primary-700': '29 78 216',
    '--color-primary-800': '30 64 175',
    '--color-primary-900': '30 58 138',
  },
  emerald: {
    '--color-primary-50': '236 253 245',
    '--color-primary-100': '209 250 229',
    '--color-primary-200': '167 243 208',
    '--color-primary-300': '110 231 183',
    '--color-primary-400': '52 211 153',
    '--color-primary-500': '16 185 129',
    '--color-primary-600': '5 150 105',
    '--color-primary-700': '4 120 87',
    '--color-primary-800': '6 95 70',
    '--color-primary-900': '6 78 59',
  },
  rose: {
    '--color-primary-50': '255 241 242',
    '--color-primary-100': '255 228 230',
    '--color-primary-200': '254 205 211',
    '--color-primary-300': '253 164 175',
    '--color-primary-400': '251 113 133',
    '--color-primary-500': '244 63 94',
    '--color-primary-600': '225 29 72',
    '--color-primary-700': '190 18 60',
    '--color-primary-800': '159 18 57',
    '--color-primary-900': '136 19 55',
  },
  amber: {
    '--color-primary-50': '255 251 235',
    '--color-primary-100': '254 243 199',
    '--color-primary-200': '253 230 138',
    '--color-primary-300': '252 211 77',
    '--color-primary-400': '251 191 36',
    '--color-primary-500': '245 158 11',
    '--color-primary-600': '217 119 6',
    '--color-primary-700': '180 83 9',
    '--color-primary-800': '146 64 14',
    '--color-primary-900': '120 53 15',
  },
  violet: {
    '--color-primary-50': '245 243 255',
    '--color-primary-100': '237 233 254',
    '--color-primary-200': '221 214 254',
    '--color-primary-300': '196 181 253',
    '--color-primary-400': '167 139 250',
    '--color-primary-500': '139 92 246',
    '--color-primary-600': '124 58 237',
    '--color-primary-700': '109 40 217',
    '--color-primary-800': '91 33 182',
    '--color-primary-900': '76 29 149',
  },
  cyan: {
    '--color-primary-50': '236 254 255',
    '--color-primary-100': '207 250 254',
    '--color-primary-200': '165 243 252',
    '--color-primary-300': '103 232 249',
    '--color-primary-400': '34 211 238',
    '--color-primary-500': '6 182 212',
    '--color-primary-600': '8 145 178',
    '--color-primary-700': '14 116 144',
    '--color-primary-800': '21 94 117',
    '--color-primary-900': '22 78 99',
  },
  orange: {
    '--color-primary-50': '255 247 237',
    '--color-primary-100': '255 237 213',
    '--color-primary-200': '254 215 170',
    '--color-primary-300': '253 186 116',
    '--color-primary-400': '251 146 60',
    '--color-primary-500': '249 115 22',
    '--color-primary-600': '234 88 12',
    '--color-primary-700': '194 65 12',
    '--color-primary-800': '154 52 18',
    '--color-primary-900': '124 45 18',
  },
}

interface ThemeState {
  mode: ThemeMode
  accent: AccentColor
  setMode: (mode: ThemeMode) => void
  setAccent: (accent: AccentColor) => void
  initialize: () => void
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'light',
  accent: 'indigo',

  setMode: (mode) => {
    document.body.classList.toggle('dark', mode === 'dark')
    localStorage.setItem('praval_theme_mode', mode)
    set({ mode })
  },

  setAccent: (accent) => {
    const palette = ACCENT_PALETTES[accent]
    if (palette) {
      Object.entries(palette).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, value)
      })
    }
    localStorage.setItem('praval_theme_accent', accent)
    set({ accent })
  },

  initialize: () => {
    const savedMode = (localStorage.getItem('praval_theme_mode') || 'light') as ThemeMode
    const savedAccent = (localStorage.getItem('praval_theme_accent') || 'indigo') as AccentColor

    document.body.classList.toggle('dark', savedMode === 'dark')

    const palette = ACCENT_PALETTES[savedAccent]
    if (palette) {
      Object.entries(palette).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, value)
      })
    }

    set({ mode: savedMode, accent: savedAccent })
  },
}))

export const ACCENT_OPTIONS: { value: AccentColor; label: string; color: string }[] = [
  { value: 'indigo', label: 'Indigo', color: '#6366f1' },
  { value: 'blue', label: 'Blue', color: '#3b82f6' },
  { value: 'emerald', label: 'Emerald', color: '#10b981' },
  { value: 'rose', label: 'Rose', color: '#f43e5e' },
  { value: 'amber', label: 'Amber', color: '#f59e0b' },
  { value: 'violet', label: 'Violet', color: '#8b5cf6' },
  { value: 'cyan', label: 'Cyan', color: '#06b6d4' },
  { value: 'orange', label: 'Orange', color: '#f97316' },
]
