import { useState } from 'react'
import api from '@/services/api'
import type { AppraisalSummary } from '@/types'
import toast from 'react-hot-toast'
import { Brain, Sparkles, Calendar } from 'lucide-react'

const APPRAISAL_PERIODS = [
  { value: '2025-2026', label: 'FY 2025-2026', from: 'Apr 2025', to: 'Mar 2026' },
  { value: '2024-2025', label: 'FY 2024-2025', from: 'Apr 2024', to: 'Mar 2025' },
  { value: '2023-2024', label: 'FY 2023-2024', from: 'Apr 2023', to: 'Mar 2024' },
]

function AppraisalSummaryPage() {
  const [period, setPeriod] = useState('2025-2026')
  const [summary, setSummary] = useState<AppraisalSummary | null>(null)
  const [generating, setGenerating] = useState(false)

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const res = await api.post<AppraisalSummary>('/appraisals/generate', {
        appraisal_period: period,
      })
      setSummary(res.data)
      toast.success('AI summary generated successfully')
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to generate summary. Ensure you have approved contributions.'
      toast.error(msg)
    } finally {
      setGenerating(false)
    }
  }

  const handleLoad = async () => {
    try {
      const res = await api.get<AppraisalSummary>(`/appraisals/${period}`)
      setSummary(res.data)
    } catch {
      toast.error('No summary found for this period')
    }
  }

  const parseJson = (jsonStr: string | undefined): string[] => {
    if (!jsonStr) return []
    try {
      return JSON.parse(jsonStr)
    } catch {
      return []
    }
  }

  const selectedPeriod = APPRAISAL_PERIODS.find((p) => p.value === period)

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">AI Appraisal Summary</h1>
        <p className="text-gray-600 mt-1">
          Generate an AI-powered performance summary from your approved contributions
        </p>
      </div>

      {/* Timeline Period Selector */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
          <Calendar size={16} className="text-primary-600" />
          Select Appraisal Period
        </label>

        {/* Timeline ruler */}
        <div className="flex items-center gap-2 mb-4">
          {APPRAISAL_PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`flex-1 relative p-3 rounded-lg border-2 transition text-left ${
                period === p.value
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 bg-gray-50 hover:border-gray-300'
              }`}
            >
              <p className={`text-sm font-semibold ${period === p.value ? 'text-primary-700' : 'text-gray-700'}`}>
                {p.label}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">{p.from} → {p.to}</p>
              {period === p.value && (
                <div className="absolute top-1 right-2 w-2 h-2 rounded-full bg-primary-500" />
              )}
            </button>
          ))}
        </div>

        {/* Timeline visual bar */}
        <div className="relative h-2 bg-gray-200 rounded-full mb-4">
          <div
            className="absolute h-2 bg-primary-500 rounded-full transition-all"
            style={{
              width: `${100 / APPRAISAL_PERIODS.length}%`,
              left: `${(APPRAISAL_PERIODS.findIndex((p) => p.value === period) / APPRAISAL_PERIODS.length) * 100}%`,
            }}
          />
          {APPRAISAL_PERIODS.map((_, i) => (
            <div
              key={i}
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white bg-gray-400"
              style={{ left: `${(i / APPRAISAL_PERIODS.length) * 100 + 100 / APPRAISAL_PERIODS.length / 2}%` }}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition font-medium"
          >
            <Sparkles size={16} className={generating ? 'animate-pulse' : ''} />
            {generating ? 'Generating...' : 'Generate AI Summary'}
          </button>
          <button
            onClick={handleLoad}
            className="px-4 py-2.5 border border-gray-300 rounded-lg hover:bg-gray-50 transition text-sm"
          >
            Load Existing
          </button>
          {selectedPeriod && (
            <span className="text-sm text-gray-500 ml-auto">
              Period: <span className="font-medium text-gray-700">{selectedPeriod.from} — {selectedPeriod.to}</span>
            </span>
          )}
        </div>
      </div>

      {/* Summary Display */}
      {summary && (
        <div className="space-y-6">
          {/* AI Generated Summary */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Brain size={20} className="text-primary-600" />
              <h3 className="text-lg font-semibold text-gray-900">
                Performance Summary
              </h3>
              <span className="px-2 py-0.5 text-xs font-medium bg-primary-100 text-primary-700 rounded-full">
                AI Generated
              </span>
            </div>
            <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap">
              {summary.ai_generated_summary || 'No summary available.'}
            </div>
          </div>

          {/* Strengths */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Key Strengths</h3>
            <ul className="space-y-2">
              {parseJson(summary.strengths).map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-green-500 mt-0.5">✓</span>
                  {s}
                </li>
              ))}
            </ul>
          </div>

          {/* Areas of Improvement */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Areas for Growth</h3>
            <ul className="space-y-2">
              {parseJson(summary.areas_of_improvement).map((a, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-yellow-500 mt-0.5">→</span>
                  {a}
                </li>
              ))}
            </ul>
          </div>

          {/* Skill Recommendations */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Recommended Skills & Certifications</h3>
            <ul className="space-y-2">
              {parseJson(summary.skill_recommendations).map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-blue-500 mt-0.5">📘</span>
                  {r}
                </li>
              ))}
            </ul>
          </div>

          {/* Status & Rating */}
          <div className="bg-gray-50 rounded-xl border border-gray-200 p-4 flex items-center justify-between text-sm text-gray-600">
            <div>
              Status: <span className="font-medium capitalize">{summary.status.replace(/_/g, ' ')}</span>
              {summary.generated_at && (
                <> · Generated: {new Date(summary.generated_at).toLocaleString()}</>
              )}
            </div>
            {summary.overall_rating && (
              <div className="flex items-center gap-1">
                <span className="text-gray-500">Rating:</span>
                <span className="font-bold text-primary-700">{summary.overall_rating}/5</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default AppraisalSummaryPage
