---
name: blueprint-create
tools: "@render/create_blueprint,@render/approve_blueprint,@render/get_blueprint,@render/list_services,@render/get_service"
outward: true
---
Do only what is listed. Create nothing else.
1. Create a Render Blueprint named "nearshelf" from the repository https://github.com/aagneye/shopper-agent, branch main, file render.yaml, in the workspace "Aagneye's workspace". Turn auto sync off.
2. Approve it if Render asks for approval.
3. Call list_services and report, for each of the seven new services, its name, type, plan, region, public URL and deploy status.
Never print a key or secret.
