---
name: blueprint-approve
tools: "@render/list_blueprints,@render/get_blueprint,@render/approve_blueprint,@render/list_services,@render/get_service"
outward: true
---
Do only what is listed. Create nothing else.
1. Call list_blueprints and find the Blueprint named nearshelf for https://github.com/aagneye/shopper-agent.
2. Approve its pending plan with approve_blueprint.
3. Call list_services and report, for each of the seven new services, its name, type, plan, region, public URL and deploy status.
Never print a key or secret.
