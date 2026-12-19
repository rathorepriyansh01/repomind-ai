"""Run from backend to make one live completion with a fixed, public test prompt."""
import asyncio
from app.services.llm import LLMProvider


async def main():
    provider = LLMProvider()
    if not provider.settings.llm_configured:
        raise SystemExit("Set GROQ_API_KEY in backend/.env first.")
    response = await provider.complete([{"role": "user", "content": "Reply with OK."}])
    if not response:
        raise SystemExit("No completion. Check provider access, key, quota, model and network.")
    print("AI provider returned a completion.")


if __name__ == "__main__":
    asyncio.run(main())
