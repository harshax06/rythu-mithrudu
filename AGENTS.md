
# Rythu Mithrudu - Development Rules

## Project identity
Project: Rythu Mithrudu (రైతు మిత్రుడు)
Region: Guntur, Andhra Pradesh
Crops: Paddy, Chilli, Tomato
Primary language: Telugu
Budget: ₹0
Target: Hackathon MVP

## Source of truth
Before making any changes, read:
- REQUIREMENTS.md
- ARCHITECTURE.md
- DATABASE_SCHEMA.md
- API_CONTRACT.md
- HANDOFF.md

These documents define the agreed project requirements and architecture.

## Development rules
1. Continue the existing Lovable-generated application.
2. Do not rebuild the frontend from scratch.
3. Do not create another repository.
4. Preserve working components and existing navigation.
5. Follow the approved database schema and API contract.
6. Do not independently invent database tables, fields or API endpoints.
7. If an architecture change is necessary, explain the reason and request approval before implementing it.
8. Keep the application mobile-first and Telugu-friendly.
9. Never present demo prices or weather as live data.
10. Never fabricate mandi prices, forecasts or agricultural advice.
11. Keep secrets in environment variables.
12. Never commit API keys, database passwords or service-role keys.
13. Prefer simple, free-tier-compatible solutions.
14. Test changes before committing.

## Working method
- Inspect before editing.
- Explain the existing project structure.
- Identify incomplete features.
- Propose an implementation plan.
- Implement one stage at a time.
- Report changed files and tests after each stage.
- Update HANDOFF.md when completing a stage.
