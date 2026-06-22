from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Cyber AI Analytics Service")


class AnalysisRequest(BaseModel):
    text: str


@app.get('/health')
def health():
    return {'status': 'ok', 'service': 'ai-service'}


@app.post('/api/ai/summarize')
def summarize(request: AnalysisRequest):
    text = request.text.strip()
    return {
        'summary': f'AI summary: {text[:180]}{"..." if len(text) > 180 else ""}',
        'confidence': 0.88,
        'risk': 'medium'
    }


@app.post('/api/ai/risk-score')
def risk_score(request: AnalysisRequest):
    risk = min(99, max(10, len(request.text) % 50 * 2))
    return {
        'risk_score': risk,
        'trend': 'stable' if risk < 50 else 'elevated'
    }


@app.get('/api/ai/report')
def report():
    return {
        'executive_summary': 'Threat activity is elevated but limited to a small set of high-risk assets.',
        'recommended_actions': [
            'Prioritize certificate renewal',
            'Review exposed web headers',
            'Confirm patch status for known vulnerabilities'
        ]
    }
