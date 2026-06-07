"""AI engine for worklog parsing, categorization, summarization, and insights."""
import json
from typing import Optional

from app.ai.ai_client import AIClient


class WorklogIntelligenceEngine:
    """AI engine for worklog parsing, categorization, summarization, and insights."""

    def __init__(self):
        self.client = AIClient()

    async def parse_natural_input(self, raw_text: str) -> list[dict]:
        """Parse natural language worklog input into structured entries."""
        system_prompt = "You are a work activity parser. Extract structured worklog entries from natural language. Be precise with categorization. Always return valid JSON."

        user_prompt = f"""Parse the following work activity text into structured worklog entries.
Each activity should be extracted as a separate entry.

Input: "{raw_text}"

Return a JSON object with key "entries" containing an array where each item has:
- title: short description of the activity (max 100 chars)
- category: one of [development, bug_fixing, support, production_issue, research, architecture, documentation, testing, deployment, devops, database, integration, security, performance_optimization, code_review, meeting, planning, mentoring, other]
- activity_type: one of [task_completed, task_in_progress, meeting, decision, risk, blocker, action_item, follow_up, review, research, production_support, documentation, deployment, communication]
- hours_spent: estimated hours (float, null if unknown)
- tags: array of relevant tags (technologies, projects, teams)"""

        result = await self.client.generate_json(system_prompt, user_prompt, temperature=0.3)
        if isinstance(result, list):
            return result
        return result.get("entries", result.get("activities", []))

    async def generate_daily_summary(self, entries: list[dict], employee_name: str) -> dict:
        """Generate an AI daily summary from worklog entries."""
        entries_text = "\n".join(
            [f"- [{e.get('category', 'other')}] {e.get('title', '')} ({e.get('hours_spent', '?')}h)" for e in entries]
        )

        system_prompt = "You are a productivity analyst. Generate concise, professional summaries. Always return valid JSON."

        user_prompt = f"""Generate a professional daily work summary for {employee_name}.

Activities today:
{entries_text}

Return JSON with:
- summary: 2-3 sentence executive summary of the day
- tasks_completed: count of completed tasks (integer)
- meetings_attended: count of meetings (integer)
- hours_logged: total hours (float)
- reviews_done: count of code reviews (integer)
- blockers: array of blocker strings (empty array if none)
- decisions: array of decisions made (empty array if none)
- follow_ups: array of follow-up items (empty array if none)
- accomplishments: array of notable achievements (empty array if none)
- productivity_score: score 0-100 based on output and completion rate (integer)
- key_skills: array of skills demonstrated today"""

        return await self.client.generate_json(system_prompt, user_prompt, temperature=0.5)

    async def generate_weekly_summary(self, daily_summaries: list[dict], employee_name: str) -> dict:
        """Generate weekly summary from daily summaries."""
        days_text = "\n".join(
            [f"- {d.get('date', '?')}: {d.get('summary', 'No summary')}" for d in daily_summaries]
        )

        system_prompt = "You are a productivity analyst generating weekly team reports. Always return valid JSON."

        user_prompt = f"""Generate a professional weekly work summary for {employee_name}.

Daily summaries this week:
{days_text}

Return JSON with:
- summary: 3-4 sentence executive weekly summary
- total_tasks: total tasks completed this week (integer)
- total_meetings: total meetings (integer)
- total_hours: total hours worked (float)
- focus_hours: estimated deep focus hours (float)
- meeting_hours: total meeting hours (float)
- delivery_rate: percentage of tasks completed vs started 0-100 (float)
- key_accomplishments: array of top 3-5 achievements this week
- skills_demonstrated: array of skills shown
- productivity_score: overall week score 0-100 (integer)
- areas_of_focus: what the employee mainly worked on (string)
- recommendations: 1-2 suggestions for next week (array of strings)"""

        return await self.client.generate_json(system_prompt, user_prompt, temperature=0.5)

    async def detect_accomplishments(self, entries: list[dict]) -> list[dict]:
        """Detect notable accomplishments from worklog entries."""
        entries_text = "\n".join(
            [f"- {e.get('title', '')} [{e.get('category', '')}]" for e in entries]
        )

        system_prompt = "You are an HR analyst identifying employee accomplishments from work data. Always return valid JSON."

        user_prompt = f"""Analyze these work activities and identify notable accomplishments suitable for performance reviews.

Activities:
{entries_text}

Return JSON with:
- accomplishments: array of objects with:
  - statement: professional appraisal-ready statement (1-2 sentences)
  - category: technical/business/customer/innovation
  - impact: high/medium/low
  - skills: array of skills demonstrated"""

        result = await self.client.generate_json(system_prompt, user_prompt, temperature=0.5)
        return result.get("accomplishments", [])

    async def calculate_productivity_score(self, metrics: dict) -> float:
        """Calculate AI-driven productivity score from various metrics."""
        tasks = metrics.get("tasks_completed", 0)
        meetings = metrics.get("meetings", 0)
        reviews = metrics.get("reviews", 0)
        hours = metrics.get("hours_logged", 0)
        follow_ups = metrics.get("follow_ups_resolved", 0)
        consistency = metrics.get("days_active", 0) / max(metrics.get("days_in_period", 1), 1)

        score = min(100, (
            (tasks * 8) +
            (meetings * 3) +
            (reviews * 5) +
            (follow_ups * 4) +
            (consistency * 20) +
            min(hours * 2, 20)
        ))
        return round(min(score, 100), 1)

    async def search_worklogs(self, query: str, entries: list[dict]) -> list[dict]:
        """Semantic search across worklog entries using AI."""
        entries_text = "\n".join(
            [f"[{i}] {e.get('title', '')} - {e.get('description', '')} [{e.get('category', '')}]"
             for i, e in enumerate(entries)]
        )

        system_prompt = "You are a search assistant. Find relevant work activities matching a query. Return valid JSON."

        user_prompt = f"""Given these work activities, find the ones most relevant to the query.

Query: "{query}"

Activities:
{entries_text}

Return JSON with:
- results: array of indices (numbers) of matching activities, ordered by relevance
- explanation: brief explanation of why these match"""

        result = await self.client.generate_json(system_prompt, user_prompt, temperature=0.3)
        indices = result.get("results", [])
        return [entries[i] for i in indices if isinstance(i, int) and i < len(entries)]

    async def generate_timesheet(self, entries: list[dict]) -> dict:
        """Generate timesheet from worklog entries."""
        category_hours: dict[str, float] = {}
        for e in entries:
            cat = e.get("category", "other")
            hours = e.get("hours_spent", 0) or 0
            category_hours[cat] = category_hours.get(cat, 0) + hours

        return {
            "breakdown": [
                {"category": cat.replace("_", " ").title(), "hours": round(h, 1)}
                for cat, h in sorted(category_hours.items(), key=lambda x: -x[1])
            ],
            "total_hours": round(sum(category_hours.values()), 1),
        }
