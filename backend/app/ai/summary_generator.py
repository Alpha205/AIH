from app.ai.ai_client import AIClient


class AppraisalSummaryGenerator:
    """AI-powered appraisal summary generation using OpenAI or Gemini."""

    def __init__(self):
        self.client = AIClient()

    async def generate_summary(
        self, employee_name: str, contributions: list[dict], certifications: list[dict]
    ) -> dict:
        """Generate an AI-powered appraisal summary from contributions."""
        contributions_text = "\n".join(
            [
                f"- [{c['category']}] {c['title']}: {c.get('description', 'N/A')} "
                f"(Impact: {c.get('impact_score', 'N/A')}, Date: {c.get('contribution_date', 'N/A')})"
                for c in contributions
            ]
        )

        certifications_text = "\n".join(
            [
                f"- {c['name']} by {c['issuing_organization']} ({c.get('issue_date', 'N/A')})"
                for c in certifications
            ]
        )

        system_prompt = "You are a professional HR assistant specializing in employee performance evaluation. Provide balanced, evidence-based assessments. Always return valid JSON."

        user_prompt = f"""Generate a structured appraisal summary for employee: {employee_name}

Contributions during the appraisal period:
{contributions_text or "No contributions recorded."}

Certifications earned:
{certifications_text or "No new certifications."}

Generate a structured appraisal summary with:
1. Overall Performance Summary (2-3 paragraphs)
2. Key Strengths (3-5 with evidence)
3. Areas for Improvement (2-3 suggestions)
4. Skill Recommendations (3-5 skills to pursue)

Return as JSON with keys: summary, strengths (array of strings), areas_of_improvement (array of strings), skill_recommendations (array of strings)"""

        result = await self.client.generate_json(system_prompt, user_prompt, temperature=0.7)
        return result

    async def categorize_contribution(self, title: str, description: str) -> str:
        """Use AI to categorize a contribution."""
        system_prompt = "You are a work categorization assistant. Return only the category name."
        user_prompt = f"""Categorize this work contribution into one of these categories:
project_delivery, bug_fix, code_review, mentoring, innovation, process_improvement, documentation, leadership, client_engagement, other

Title: {title}
Description: {description}

Return JSON with key: category"""

        result = await self.client.generate_json(system_prompt, user_prompt, temperature=0.3)
        category = result.get("category", "other").lower()
        valid = [
            "project_delivery", "bug_fix", "code_review", "mentoring",
            "innovation", "process_improvement", "documentation",
            "leadership", "client_engagement", "other",
        ]
        return category if category in valid else "other"

    async def analyze_sentiment(self, text: str) -> dict:
        """Analyze sentiment from appreciation emails/feedback."""
        system_prompt = "You are a sentiment analysis assistant. Return JSON."
        user_prompt = f"""Analyze the sentiment of this feedback text.
Return JSON with keys: sentiment (positive/neutral/negative), score (0-1), key_themes (array of strings).

Text: {text}"""

        return await self.client.generate_json(system_prompt, user_prompt, temperature=0.3)
